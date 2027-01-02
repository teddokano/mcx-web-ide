#!/usr/bin/env python3
"""Make build/site/mcx-web-ide/: all that a static web host needs to serve the page. It publishes nothing.

    index.html, releases.json       the newest release, and the list of those that are there
    <number>/index.html             each release, at an address of its own
    v/<hash of its contents>/       its files, so that a browser never mixes those of two releases
    parts/                          what is large and seldom changes, shared by the releases

The compiler goes there compressed: hosts differ in what they compress. The browser keeps it, and the
packs, by their hashes (web/assets.js).

    next/                           what comes next, to be tried on other computers: all it has of its own
    manual/                         the user manual, for the newest release: tools/make_manual.py

    tools/make_site.py [--library-list] [--onto PUBLISHED] [--next | --manual]
    tools/serve.py 8154 build/site        to try it at http://localhost:8154/mcx-web-ide/

The release is the first one in web/releases.json. --onto: the folder of the site as it is published now;
its releases stay as they are. notes/RELEASES.md has the steps.
--next: not a release, but the trial in next/, in place of the one before, whose files stay until the next one. A release takes the trial away: its
address then leads to the page. notes/REMOTE.md
--manual: nothing but the manual anew, for the release that is published.
--library-list: let the page search and fetch from Arduino's download server. Off, since its terms
of service may ask for a permission: see notes/PUBLISHING.md.
"""
import argparse
import gzip
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

from make_manual import Wrong, manual, words_of

root = Path(__file__).resolve().parent.parent
web = root / 'web'
site = root / 'build/site/mcx-web-ide'  # below the top, as on GitHub Pages
ap = argparse.ArgumentParser()
ap.add_argument('--library-list', action='store_true')
ap.add_argument('--onto', type=Path)
ap.add_argument('--next', action='store_true')
ap.add_argument('--manual', action='store_true')
opt = ap.parse_args()
releases = json.loads((web / 'releases.json').read_text())


def put_manual(pages):
    shutil.rmtree(site / 'manual', ignore_errors=True)
    for name, data in pages.items():
        (site / 'manual' / name).parent.mkdir(parents=True, exist_ok=True)
        (site / 'manual' / name).write_bytes(data)


if opt.manual:
    if not opt.onto or opt.next or not (opt.onto / 'releases.json').is_file() or opt.onto.resolve().is_relative_to(site.parent):
        raise SystemExit('--manual needs --onto with the published site, and no --next')
    number = json.loads((opt.onto / 'releases.json').read_text())[0]['number']
    try:
        pages = manual(number, words_of(f'v{number}'))
    except Wrong as e:
        raise SystemExit(e)
    shutil.rmtree(site.parent, ignore_errors=True)
    shutil.copytree(opt.onto, site, ignore=shutil.ignore_patterns('.git', '.DS_Store'))
    put_manual(pages)
    print(f'{site.relative_to(root)}/manual: {len(pages)} files, {sum(map(len, pages.values())) / 1e6:.1f} MB, for {number}. All else is as it was')
    raise SystemExit(0)
number = releases[0]['number']
if not re.fullmatch(r'\d+\.\d+\.\d+', number):
    raise SystemExit(f'not a number of a release: {number}')
if opt.next and not opt.onto:
    raise SystemExit('--next needs --onto: the trial is for the published site')
if opt.onto:
    if not (opt.onto / 'releases.json').is_file() or opt.onto.resolve().is_relative_to(site.parent):
        raise SystemExit(f'{opt.onto} is not the published site, or it is where the new one goes')
    if (opt.onto / number).exists():
        raise SystemExit(f'{number} has been published already: put a new number at the top of web/releases.json')
subprocess.run([sys.executable, root / 'tools/check_lang.py'], check=True)  # nothing that a language cannot say

pages = None
if not opt.next:
    try:
        pages = manual(number, words_of())
    except Wrong as e:
        raise SystemExit(f'{e}. Each release has its manual: notes/MANUAL.md')

LEAVE = {'toolchain/llvm-resources.tar', 'config.js', 'index.html', 'releases.json', 'signed-in.html',  # the first: for another CPU, and 35 MB
         'trial.html',  # for trying a new board: notes/BOARDS.md
         'watch.html',  # for trying to read variables while the sketch runs: notes/WATCH.md
         'classic.html', 'classic.css', 'classic.js', 'classic-layout.js'}  # the page as it was: notes/BEGINNER_UI.md
files = {}
for p in sorted(web.rglob('*')):
    name = p.relative_to(web).as_posix()
    if p.is_file() and name not in LEAVE and not p.name.startswith('.'):
        files[name] = p.read_bytes()
boards = re.findall(r'^  (frdm_\w+): ', files['boards.js'].decode(), re.M)
versions = {b: json.loads(files.get(f'sdk/{b}/versions.json', b'["-"]')) for b in boards}
missing = [n for n in ('toolchain/llvm.core.wasm', 'probe/wasm/index.js', 'format/clang-format.wasm', 'sdk/licenses/COPYING3.txt', 'probe-licenses.txt',
                       *(f'sdk/{b}/{v}.pack.gz' for b in boards for v in versions[b])) if n not in files]
if missing:
    raise SystemExit(f'not there yet: {missing}. See notes/BROWSER_BUILD.md')

# Next to index.html, as an installed page is known by the address of its manifest
beside = {name: files.pop(name) for name in ('manifest.webmanifest', 'icon.svg')}

place = site / 'next' if opt.next else site  # where index.html goes
UP = '../../'  # to there from v/<hash>/
TOP = '../../../' if opt.next else UP  # and to the page
shared = (lambda name: (opt.onto / name).exists()) if opt.next else (lambda name: True)  # the trial keeps to itself what no release has
trial = None
if opt.next:
    git = lambda *words: subprocess.run(['git', *words], cwd=root, check=True, capture_output=True, text=True).stdout.strip()
    trial = git('rev-parse', '--short=7', 'HEAD') + ('+' if git('status', '--porcelain', '--', 'web') else '')
parts = {}
assets = {}
for name in list(files):
    packed = name.startswith(('toolchain/', 'format/')) and name.endswith('.wasm')
    if not packed and not name.endswith('.pack.gz'):
        continue
    data = gzip.compress(files.pop(name), 9, mtime=0) if packed else files.pop(name)
    of = hashlib.sha256(data).hexdigest()[:32]
    part = f"parts/{of[:12]}-{name.split('/')[-1]}{'.gz' if packed else ''}"
    parts[part] = data
    assets[name] = {'file': (TOP if shared(part) else UP) + part, 'packed': packed, 'hash': of, 'size': len(data)}
# What writes to the board has files that find each other: they stay together
probe = {name: files.pop(name) for name in list(files) if name.startswith('probe/')}
together = hashlib.sha256(b''.join(name.encode() + b'\0' + hashlib.sha256(data).digest() for name, data in probe.items())).hexdigest()[:12]
parts.update({name.replace('probe/', f'parts/{together}-probe/', 1): data for name, data in probe.items()})
for name, times in {'flash.js': 1, 'licenses.ja.html': 1, 'licenses.html': 1}.items():
    if files[name].count(b'./probe/') != times:
        raise SystemExit(f'{name} does not name ./probe/ as expected')
    files[name] = files[name].replace(b'./probe/', f"{TOP if shared(f'parts/{together}-probe') else UP}parts/{together}-probe/".encode())
files['config.js'] = (f'// Made by tools/make_site.py\nexport const LIBRARY_LIST = {str(opt.library_list).lower()};\n'
                      'export const SIGN_IN = null;\n'
                      f"export const RELEASE = '{number}';\nexport const SITE = '{TOP}';\nexport const TRIAL = {json.dumps(trial)};\n"
                      f'export const ASSETS = {json.dumps(assets, indent=1)};\n').encode()

if opt.next:  # no search engine is to lead here
    for name in [n for n in files if n.endswith('.html')]:
        files[name] = files[name].replace(b'<head>\n', b'<head>\n<meta name="robots" content="noindex">\n', 1)
    beside['manifest.webmanifest'] = json.dumps({**json.loads(beside['manifest.webmanifest']), 'name': 'mcx-web-ide next', 'short_name': 'mcx next'}, indent=2).encode()
index = (web / 'index.html').read_text()
total = hashlib.sha256(index.encode())
for name, data in sorted({**files, **beside}.items()):
    total.update(name.encode() + b'\0' + hashlib.sha256(data).digest())
version = total.hexdigest()[:12]
head = '<head>\n<meta charset="utf-8">\n'
if index.count(head) != 1:
    raise SystemExit('index.html does not start as expected')

shutil.rmtree(site.parent, ignore_errors=True)
if opt.onto:
    shutil.copytree(opt.onto, site, ignore=shutil.ignore_patterns('.git'))
    if (site / 'next').exists():
        shutil.rmtree(site / 'next')
        # A page that is open loads some of its files only when they are needed, those for writing to a board among them
        old = re.search(r'<base href="\./v/(\w+)/">', (opt.onto / 'next/index.html').read_text())
        if opt.next and old and old[1] != version:
            shutil.copytree(opt.onto / 'next/v' / old[1], site / 'next/v' / old[1])
            if (opt.onto / 'next/parts').exists():
                shutil.copytree(opt.onto / 'next/parts', site / 'next/parts')
        if not opt.next:
            (site / 'next').mkdir()
            (site / 'next/index.html').write_text('<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="robots" content="noindex">\n'
                                                  '<meta http-equiv="refresh" content="0; url=../">\n<title>mcx-web-ide</title>\n</head>\n<body><p><a href="../">mcx-web-ide</a></p></body>\n</html>\n')
    if (place / 'v' / version).exists():
        raise SystemExit(f'{version} is there already')
for name, data in parts.items():
    out = (site if (site / name).exists() else place) / name
    if out.exists():
        if out.read_bytes() != data:
            raise SystemExit(f'{name} is another file in {opt.onto}')
        continue
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)
for name, data in files.items():
    out = place / 'v' / version / name
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)
for name in ('licenses.ja.html', 'licenses.html', 'how.ja.html', 'how.html', 'how.zh.html'):
    text = files[name].decode()
    if text.count('href="./"') != 1:
        raise SystemExit(f'{name} does not lead back as expected')
    (place / 'v' / version / name).write_text(text.replace('href="./"', f'href="{UP}"'))
for name, data in beside.items():
    if index.count(f'href="./{name}"') != 1:
        raise SystemExit(f'index.html does not name {name} as expected')
    index = index.replace(f'href="./{name}"', f'href="{UP}{name}"')
    (place / name).write_bytes(data)
robots = '<meta name="robots" content="noindex">\n' if opt.next else ''
(place / 'index.html').write_text(index.replace(head, f'{head}{robots}<base href="./v/{version}/">\n'))
if opt.next:
    # What the trial is, for those who have it open already: the list of the releases does not have it
    (place / 'trial.json').write_text(json.dumps({'commit': trial, **releases[0]}, ensure_ascii=False, indent=1) + '\n')
    own = [p for p in place.rglob('*') if p.is_file()]
    changed = [p for p in site.rglob('*') if p.is_file() and not p.is_relative_to(place)
               and not ((opt.onto / p.relative_to(site)).is_file() and (opt.onto / p.relative_to(site)).read_bytes() == p.read_bytes())]
    if changed:
        raise SystemExit(f'the trial has changed the page itself: {changed[:3]}')
    print(f"{place.relative_to(root)}: {number}, the trial {trial}: {len(own)} files, {sum(p.stat().st_size for p in own) / 1e6:.1f} MB of its own. The page itself is as it was")
    if trial.endswith('+'):
        print('web/ has changes that are in no commit: commit them before the trial goes to others')
    raise SystemExit(0)
(site / number).mkdir()
(site / number / 'index.html').write_text(index.replace(head, f'{head}<base href="../v/{version}/">\n'))
there = [r for r in releases if (site / r['number'] / 'index.html').is_file()]
(site / 'releases.json').write_text(json.dumps(there, ensure_ascii=False, indent=1) + '\n')
put_manual(pages)
(site / '.nojekyll').write_text('')  # for GitHub Pages: serve the files as they are

sizes = {p: p.stat().st_size for p in site.rglob('*') if p.is_file()}
first = sum(a['size'] for n, a in assets.items() if n.startswith('toolchain/') or n == f'sdk/{boards[0]}/{versions[boards[0]][-1]}.pack.gz')
own = sum(size for p, size in sizes.items() if p.is_relative_to(site / 'v' / version))
print(f"{site.relative_to(root)}: release {number} ({own / 1e6:.1f} MB of its own) of {', '.join(r['number'] for r in there)}; {len(sizes)} files, {sum(sizes.values()) / 1e6:.1f} MB, "
      f'the largest {max(sizes.values()) / 1e6:.1f} MB; library list {"on" if opt.library_list else "off"}')
print(f'the first build downloads {first / 1e6:.1f} MB')
if releases[0]['date'] is None:
    print(f'{number} has no date yet: put one into web/releases.json before publishing it')
