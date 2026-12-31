#!/usr/bin/env python3
"""Check what the page says: web/lang/<language>.json against each other, and against the code.

Every language has the same keys, with the same {names} in them; every key that the code asks for is there,
and none is left that nobody asks for; and no text is in the code itself. make_site.py runs it first.
notes/LANGUAGES.md says how to write there.

    tools/check_lang.py
"""
import json
import re
import sys
from pathlib import Path

web = Path(__file__).resolve().parent.parent / 'web'
OLD = {'classic.js', 'classic-layout.js'}  # the page as it was, in Japanese only
JAPANESE = re.compile(r'[\u3040-\u30ff\u4e00-\u9fff]')
KANA = re.compile(r'[\u3040-\u30fa\u30fd-\u30ff]')  # what tells it from Chinese
wrong = []


def flat(entries, before=''):
    for key, value in entries.items():
        if isinstance(value, dict) and 'other' not in value:
            yield from flat(value, f'{before}{key}.')
        else:
            yield before + key, value


def texts(entry):
    """All that an entry can say"""
    if isinstance(entry, str):
        return [entry]
    return [t for part in (entry if isinstance(entry, list) else entry.values()) for t in texts(part)]


catalogs = {}
for path in sorted((web / 'lang').glob('*.json')):
    catalog = json.loads(path.read_text(), object_pairs_hook=lambda pairs: dict(pairs) if len(dict(pairs)) == len(pairs) else sys.exit(f'{path.name}: a key is there twice: {[k for k, _ in pairs]}'))
    if not isinstance(catalog.pop('usual', None), dict):
        wrong.append(f'{path.name}: no "usual"')
    catalogs[path.stem] = dict(flat(catalog))
    for key, entry in catalogs[path.stem].items():
        if isinstance(entry, list) and len(entry) != 2:
            wrong.append(f'{path.name}: {key} has {len(entry)} parts, not 2')
        for text in texts(entry):
            if path.stem != 'ja' and (KANA if path.stem == 'zh' else JAPANESE).search(text):
                wrong.append(f'{path.name}: {key} has Japanese in it')
            if set(re.findall(r'</?[^>]+>', text)) - {'<code>', '</code>'}:
                wrong.append(f'{path.name}: {key} has more than <code> in it')

listed = re.search(r'LANGUAGES = \{(.*?)\}', (web / 'lang.js').read_text())[1]
if set(re.findall(r'(\w+):', listed)) != set(catalogs):
    wrong.append(f'LANGUAGES of lang.js has other languages than web/lang/: {sorted(catalogs)}')

names = lambda entry: set(re.findall(r'\{(\w+)\}', ' '.join(texts(entry))))  # {n} may be left out where it is one
first, *others = catalogs
for other in others:
    for key in catalogs[first].keys() ^ catalogs[other].keys():
        wrong.append(f'{key} is not in both {first}.json and {other}.json')
    for key in catalogs[first].keys() & catalogs[other].keys():
        if names(catalogs[first][key]) != names(catalogs[other][key]):
            wrong.append(f'{key}: {first} has {names(catalogs[first][key])}, {other} has {names(catalogs[other][key])}')

# The keys in the code: whole ones, and those that are put together there, as `lessons.${name}.title`
keys = set(catalogs[first])
groups = '|'.join(sorted({k.split('.')[0] for k in keys}))
used = set()
for path in [web / 'index.html', *sorted(web.glob('*.js'))]:
    if path.name in OLD:
        continue
    text = path.read_text()
    code = re.sub(r'(?m)^\s*(//|\*|/\*).*$|(?<=[\s;,{])// .*$', '', text) if path.suffix == '.js' else text
    asked = set(re.findall(rf'''["']((?:{groups})\.[\w.-]+)["']''', code)) | set(re.findall(r'''say\(\s*'([\w.-]+)'[,)]''', code))
    if path.name == 'words.js':  # it has shorter ways to ask
        asked |= {f'words.{how}.{key}' for how, key in re.findall(r"\b(call|line)\('(\w+)'", code)}
    asked |= set(re.findall(r'data-say(?:-[\w-]+)?="([^"]+)"', code))
    for key in asked:
        if key in keys:
            used.add(key)
        elif not re.fullmatch(r'.*\.(js|json|css|html|md|ino|wasm|yaml|gz|properties)', key):
            wrong.append(f'{path.name} asks for {key}, which is not there')
    for template in re.findall(rf'`((?:{groups})\.[^`\s]*\$\{{(?:[^`]|`[^`]*`)*?)`(?=[,);\]\s:])', code):
        pattern = re.compile(re.sub(r'\\\$\\\{.*?\\\}', r'[\\w-]+', re.escape(template)))
        found = {k for k in keys if pattern.fullmatch(k)}
        if not found:
            wrong.append(f'{path.name} asks for {template}, and nothing is like that')
        used |= found
    if path.suffix == '.js':
        for number, line in enumerate(code.split('\n'), 1):
            if JAPANESE.search(line) and not re.search(r'const (LANGUAGES|HALF|HEADING|LEFT_OUT) =', line):
                wrong.append(f'{path.name}: a text in the code: {line.strip()[:100]}')
for key in keys - used:
    # lessons.<name>.<try>: main.js has the keys as they come from lessons.js
    if not re.fullmatch(r'lessons\.\w+\.\w+', key) and key not in ('list', 'between'):
        wrong.append(f'nobody asks for {key}')

for release in json.loads((web / 'releases.json').read_text()):
    if release['what'].keys() != catalogs.keys():
        wrong.append(f"releases.json: {release['number']} is not told in every language")

# The lessons, line by line: web/lessons.js puts one in the place of the other
for path in sorted((web / f'examples/{first}').rglob('*.ino')):
    for other in others:
        twin = web / f'examples/{other}' / path.relative_to(web / f'examples/{first}')
        if not twin.exists():
            wrong.append(f'{twin.relative_to(web)} is not there')
        elif len(path.read_text().split('\n')) != len(twin.read_text().split('\n')):
            wrong.append(f'{twin.relative_to(web)} has not as many lines as in {first}')
for path in web.glob('examples/*/**/*.ino'):
    of = path.relative_to(web / 'examples').parts[0]
    if of != 'ja' and (KANA if of == 'zh' else JAPANESE).search(path.read_text()):
        wrong.append(f'{path.relative_to(web)} has Japanese in it')

for text in sorted(set(wrong)):
    print(text)
print(f'{len(keys)} texts in {len(catalogs)} languages ({", ".join(sorted(catalogs))}): {len(set(wrong))} to look at')
sys.exit(bool(wrong))
