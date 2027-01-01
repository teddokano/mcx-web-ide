#!/usr/bin/env python3
"""Make build/site/mcx-web-ide/: all that a static web host needs to serve the page. It publishes nothing.

    index.html, releases.json       the newest release, and the list of those that are there
    <number>/index.html             each release, at an address of its own
    v/<hash of its contents>/       its files, so that a browser never mixes those of two releases
    parts/                          what is large and seldom changes, shared by the releases

The compiler goes there compressed: hosts differ in what they compress. The browser keeps it, and the
packs, by their hashes (web/assets.js).

    tools/make_site.py [--library-list] [--onto PUBLISHED]
    tools/serve.py 8154 build/site        to try it at http://localhost:8154/mcx-web-ide/

The release is the first one in web/releases.json. --onto: the folder of the site as it is published now;
its releases stay as they are. notes/RELEASES.md has the steps.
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

root = Path(__file__).resolve().parent.parent
web = root / 'web'
site = root / 'build/site/mcx-web-ide'  # below the top, as on GitHub Pages
ap = argparse.ArgumentParser()
ap.add_argument('--library-list', action='store_true')
ap.add_argument('--onto', type=Path)
opt = ap.parse_args()
releases = json.loads((web / 'releases.json').read_text())
number = releases[0]['number']
if not re.fullmatch(r'\d+\.\d+\.\d+', number):
    raise SystemExit(f'not a number of a release: {number}')
if opt.onto:
    if not (opt.onto / 'releases.json').is_file() or opt.onto.resolve().is_relative_to(site.parent):
        raise SystemExit(f'{opt.onto} is not the published site, or it is where the new one goes')
    if (opt.onto / number).exists():
        raise SystemExit(f'{number} has been published already: put a new number at the top of web/releases.json')
subprocess.run([sys.executable, root / 'tools/check_lang.py'], check=True)  # nothing that a language cannot say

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

TOP = '../../'  # from v/<hash>/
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
    assets[name] = {'file': TOP + part, 'packed': packed, 'hash': of, 'size': len(data)}
# What writes to the board has files that find each other: they stay together
probe = {name: files.pop(name) for name in list(files) if name.startswith('probe/')}
together = hashlib.sha256(b''.join(name.encode() + b'\0' + hashlib.sha256(data).digest() for name, data in probe.items())).hexdigest()[:12]
parts.update({name.replace('probe/', f'parts/{together}-probe/', 1): data for name, data in probe.items()})
for name, times in {'flash.js': 1, 'licenses.ja.html': 1, 'licenses.html': 1}.items():
    if files[name].count(b'./probe/') != times:
        raise SystemExit(f'{name} does not name ./probe/ as expected')
    files[name] = files[name].replace(b'./probe/', f'{TOP}parts/{together}-probe/'.encode())
files['config.js'] = (f'// Made by tools/make_site.py\nexport const LIBRARY_LIST = {str(opt.library_list).lower()};\n'
                      'export const SIGN_IN = null;\n'
                      f"export const RELEASE = '{number}';\nexport const SITE = '{TOP}';\n"
                      f'export const ASSETS = {json.dumps(assets, indent=1)};\n').encode()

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
    if (site / 'v' / version).exists():
        raise SystemExit(f'{version} is there already')
for name, data in parts.items():
    out = site / name
    if out.exists():
        if out.read_bytes() != data:
            raise SystemExit(f'{name} is another file in {opt.onto}')
        continue
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)
for name, data in files.items():
    out = site / 'v' / version / name
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)
for name in ('licenses.ja.html', 'licenses.html', 'how.ja.html', 'how.html', 'how.zh.html'):
    text = files[name].decode()
    if text.count('href="./"') != 1:
        raise SystemExit(f'{name} does not lead back as expected')
    (site / 'v' / version / name).write_text(text.replace('href="./"', f'href="{TOP}"'))
for name, data in beside.items():
    if index.count(f'href="./{name}"') != 1:
        raise SystemExit(f'index.html does not name {name} as expected')
    index = index.replace(f'href="./{name}"', f'href="{TOP}{name}"')
    (site / name).write_bytes(data)
(site / 'index.html').write_text(index.replace(head, f'{head}<base href="./v/{version}/">\n'))
(site / number).mkdir()
(site / number / 'index.html').write_text(index.replace(head, f'{head}<base href="../v/{version}/">\n'))
there = [r for r in releases if (site / r['number'] / 'index.html').is_file()]
(site / 'releases.json').write_text(json.dumps(there, ensure_ascii=False, indent=1) + '\n')
(site / '.nojekyll').write_text('')  # for GitHub Pages: serve the files as they are

sizes = {p: p.stat().st_size for p in site.rglob('*') if p.is_file()}
first = sum(a['size'] for n, a in assets.items() if n.startswith('toolchain/') or n == f'sdk/{boards[0]}/{versions[boards[0]][-1]}.pack.gz')
own = sum(size for p, size in sizes.items() if p.is_relative_to(site / 'v' / version))
print(f"{site.relative_to(root)}: release {number} ({own / 1e6:.1f} MB of its own) of {', '.join(r['number'] for r in there)}; {len(sizes)} files, {sum(sizes.values()) / 1e6:.1f} MB, "
      f'the largest {max(sizes.values()) / 1e6:.1f} MB; library list {"on" if opt.library_list else "off"}')
print(f'the first build downloads {first / 1e6:.1f} MB')
if releases[0]['date'] is None:
    print(f'{number} has no date yet: put one into web/releases.json before publishing it')
