#!/usr/bin/env python3
"""Make the user manual from manual/manual*.md and manual/pictures/. tools/make_site.py calls it; alone it makes build/manual/, to look at.

    tools/make_manual.py

The texts are a small part of Markdown, and
    [[bar.run]]      is what a button is called in the view for experienced users, [[bar.run:b]] in the one for beginners. It comes from
                     web/lang/ of the release that the manual is for, so that the manual never says another word than the page
    ![text](name)    is pictures/<name>.<language>.webp, made by tools/manual/shoot.py
It stops when a text or a picture is for another release than the one wanted, when a button is no longer there, or when the
languages do not have the same parts. notes/MANUAL.md
"""
import html
import json
import re
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parent.parent
source = root / 'manual'
PAGE = 'https://teddokano.github.io/mcx-web-ide/'
LANGUAGES = {'en': ('manual.md', 'index.html', 'English'), 'ja': ('manual.ja.md', 'index.ja.html', '日本語')}
SAY = {'en': ('For version {} of the page', 'Contents', 'Open mcx-web-ide'), 'ja': ('バージョン{}用', '目次', 'mcx-web-ideを開く')}


class Wrong(Exception):
    pass


def size(data):
    """Width and height of a .webp"""
    if data[12:16] == b'VP8 ':
        return tuple(int.from_bytes(data[i:i + 2], 'little') & 0x3fff for i in (26, 28))
    if data[12:16] == b'VP8X':
        return tuple(int.from_bytes(data[i:i + 3], 'little') + 1 for i in (24, 27))
    raise Wrong('a picture of an unknown kind')


def read(language, number, words):
    name = LANGUAGES[language][0]
    head, _, text = (source / name).read_text().partition('\n\n')
    head = dict(line.split(': ', 1) for line in head.splitlines())
    if head['release'] != number:
        raise Wrong(f'manual/{name} is for {head["release"]}, not {number}: bring it up to date, and then change its first line')
    seen = (source / f'pictures/release.{language}.txt').read_text().strip()
    if seen != number:
        raise Wrong(f'the pictures of the manual ({language}) are of {seen}, not {number}: run tools/manual/shoot.py --page with that release')
    pictures = {}

    def word(m):
        value = words
        for part in m[1].split('.'):
            value = value.get(part) if isinstance(value, dict) else None
        if isinstance(value, list):
            value = value[0 if m[2] else 1]
        if not isinstance(value, str) or not value or '{' in value:
            raise Wrong(f'manual/{name}: the page {number} has no words for {m[0]}')
        return f'<b class="ui">{html.escape(value)}</b>'

    def inline(text):
        kept = []

        def keep(m):
            kept.append(f'<code>{html.escape(m[1])}</code>')
            return f'\0{len(kept) - 1}\0'
        text = html.escape(re.sub(r'`([^`]+)`', keep, text), quote=False)
        text = re.sub(r'\[\[([\w.]+)(:b)?\]\]', word, text)
        text = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', text)
        text = re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', r'<a href="\2">\1</a>', text)
        return re.sub(r'\0(\d+)\0', lambda m: kept[int(m[1])], text)

    parts, out = [], []
    for block in re.split(r'\n{2,}', text.strip()):
        lines = block.split('\n')
        if m := re.fullmatch(r'## (.+) \{#(\w+)\}', block):
            parts.append((m[2], m[1]))
            out.append(f'<h2 id="{m[2]}">{inline(m[1])}</h2>')
        elif block.startswith('### '):
            out.append(f'<h3>{inline(block[4:])}</h3>')
        elif m := re.fullmatch(r'!\[(.+)\]\((\w+)\)', block):
            file = f'{m[2]}.{language}.webp'
            pictures[file] = (source / 'pictures' / file).read_bytes()
            w, h = size(pictures[file])
            out.append(f'<figure><img src="./pictures/{file}" width="{round(w / 1.5)}" height="{round(h / 1.5)}" alt="{html.escape(m[1])}" loading="lazy"><figcaption>{html.escape(m[1])}</figcaption></figure>')
        elif block.startswith('```\n') and block.endswith('\n```'):
            out.append(f'<pre>{html.escape(block[4:-4])}</pre>')
        elif block.startswith('> '):
            out.append(f'<p class="care">{inline(" ".join(line[2:] for line in lines))}</p>')
        elif block.startswith('|'):
            rows = [[inline(c.strip()) for c in line.strip('|').split(' | ')] for line in lines if not re.fullmatch(r'[|-]+', line)]
            if len({len(r) for r in rows}) != 1:
                raise Wrong(f'manual/{name}: a table with rows of different lengths: {lines[0]}')
            out.append('<div class="table"><table>' + ''.join('<tr>' + ''.join(f'<{t}>{c}</{t}>' for c in r) + '</tr>\n' for t, r in zip(['th'] + ['td'] * len(rows), rows)) + '</table></div>')
        elif all(line.startswith('- ') for line in lines):
            out.append('<ul>' + ''.join(f'<li>{inline(line[2:])}</li>\n' for line in lines) + '</ul>')
        elif all(re.match(r'\d+\. ', line) for line in lines):
            first = lines[0].split('.')[0]
            out.append(f'<ol start="{first}">' + ''.join(f'<li>{inline(line.split(". ", 1)[1])}</li>\n' for line in lines) + '</ol>')
        elif re.match(r'[-|>#!`]|\d+\. ', block) and not block.startswith('`'):
            raise Wrong(f'manual/{name}: what is this? {block[:60]}')
        else:
            out.append(f'<p>{inline(block)}</p>')
    whole = '\n'.join(out)
    if left := re.search(r'\[\[|\]\]|\{#|\*\*|```', re.sub(r'<(pre|code)>.*?</\1>', '', whole, flags=re.S)):
        raise Wrong(f'manual/{name}: left as it was: {whole[max(0, left.start() - 40):left.end() + 20]}')
    for to in re.findall(r'href="#(\w+)"', whole):
        if to not in dict(parts):
            raise Wrong(f'manual/{name}: there is no part #{to}')
    return head, parts, whole, pictures


def words_of(tag=None):
    """What the page says, as it is here or as it was released"""
    def text(language):
        name = f'web/lang/{language}.json'
        return (root / name).read_text() if tag is None else subprocess.run(['git', 'show', f'{tag}:{name}'], cwd=root, check=True, capture_output=True, text=True).stdout
    return {language: json.loads(text(language)) for language in LANGUAGES}


def manual(number, words):
    """{name: bytes} of the manual for a release, for the folder manual/ of the site"""
    files = {'style.css': (source / 'style.css').read_bytes()}
    there = None
    for language, (_, page, _) in LANGUAGES.items():
        head, parts, whole, pictures = read(language, number, words[language])
        shape = ([i for i, _ in parts], [n.split('.')[0] for n in pictures], re.findall(r'<(h3|table|ul|ol|pre|li|tr|p class)', whole))
        if there is not None and shape != there:
            raise Wrong(f'the manual in {language} does not have the same parts as the one in English')
        there = shape
        files.update({f'pictures/{n}': data for n, data in pictures.items()})
        for_release, contents, go = SAY[language]
        title = html.escape(head['title'])
        others = ' · '.join(f'<a href="./{p}" lang="{l}" hreflang="{l}">{n}</a>' if l != language else f'<b>{n}</b>' for l, (_, p, n) in LANGUAGES.items())
        alternates = ''.join(f'<link rel="alternate" hreflang="{l}" href="{PAGE}manual/{p if l != "en" else ""}">\n' for l, (_, p, _) in LANGUAGES.items())
        files[page] = f'''<!DOCTYPE html>
<html lang="{language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>{title}</title>
<meta name="description" content="{html.escape(head['about'])}">
<meta name="color-scheme" content="light dark">
{alternates}<link rel="stylesheet" href="./style.css">
</head>
<body>
<header><p class="languages">{others}</p>
<h1>{title}</h1>
<p>{html.escape(head['about'])}</p>
<p class="release">{for_release.format(number)}<a class="go" href="../">{go}</a></p></header>
<nav aria-label="{contents}"><h2>{contents}</h2><ol>
{''.join(f'<li><a href="#{i}">{html.escape(t)}</a></li>{chr(10)}' for i, t in parts)}</ol></nav>
<main>
{whole}
</main>
</body>
</html>
'''.encode()
    return files


if __name__ == '__main__':
    number = (source / 'pictures/release.en.txt').read_text().strip()
    for name, data in (files := manual(number, words_of())).items():
        to = root / 'build/manual/manual' / name
        to.parent.mkdir(parents=True, exist_ok=True)
        to.write_bytes(data)
    print(f'build/manual/manual/: {len(files)} files, {sum(map(len, files.values())) / 1e6:.1f} MB, for {number}')
