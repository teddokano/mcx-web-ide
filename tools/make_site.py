#!/usr/bin/env python3
"""Make build/site/mcx-web-ide/: all that a static web host needs to serve the page. It publishes nothing.

Everything but index.html is in a folder named after its contents, so that a browser never mixes
the files of two versions of the site. The compiler goes there compressed: hosts differ in what
they compress. The browser keeps it, and the packs, by their hashes (web/assets.js).

    tools/make_site.py [--library-list]
    tools/serve.py 8154 build/site        to try it at http://localhost:8154/mcx-web-ide/

--library-list: let the page search and fetch from Arduino's download server. Off, since its terms
of service may ask for a permission: see notes/PUBLISHING.md.
"""
import argparse
import gzip
import hashlib
import json
import shutil
from pathlib import Path

root = Path(__file__).resolve().parent.parent
web = root / 'web'
site = root / 'build/site/mcx-web-ide'  # below the top, as on GitHub Pages
ap = argparse.ArgumentParser()
ap.add_argument('--library-list', action='store_true')
opt = ap.parse_args()

LEAVE = {'toolchain/llvm-resources.tar', 'config.js', 'index.html',  # the first: for another CPU, and 35 MB
         'classic.html', 'classic.css', 'classic.js', 'classic-layout.js'}  # the page as it was: notes/BEGINNER_UI.md
files = {}
for p in sorted(web.rglob('*')):
    name = p.relative_to(web).as_posix()
    if p.is_file() and name not in LEAVE and not p.name.startswith('.'):
        files[name] = p.read_bytes()
versions = json.loads(files['sdk/frdm_mcxa153/versions.json'])
missing = [n for n in ('toolchain/llvm.core.wasm', 'probe/wasm/index.js', 'format/clang-format.wasm', 'sdk/licenses/COPYING3.txt', 'probe-licenses.txt',
                       *(f'sdk/frdm_mcxa153/{v}.pack.gz' for v in versions)) if n not in files]
if missing:
    raise SystemExit(f'not there yet: {missing}. See notes/BROWSER_BUILD.md')

# Next to index.html, as an installed page is known by the address of its manifest
beside = {name: files.pop(name) for name in ('manifest.webmanifest', 'icon.svg')}

assets = {}
for name in list(files):
    file = name
    if name.startswith(('toolchain/', 'format/')) and name.endswith('.wasm'):
        file += '.gz'
        files[file] = gzip.compress(files.pop(name), 9, mtime=0)
    elif not name.endswith('.pack.gz'):
        continue
    assets[name] = {'file': file, 'hash': hashlib.sha256(files[file]).hexdigest()[:32], 'size': len(files[file])}
files['config.js'] = (f'// Made by tools/make_site.py\nexport const LIBRARY_LIST = {str(opt.library_list).lower()};\n'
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
for name, data in files.items():
    out = site / 'v' / version / name
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)
page = files['licenses.html'].decode().replace('href="./"', 'href="../../"')
(site / 'v' / version / 'licenses.html').write_text(page)
for name, data in beside.items():
    if index.count(f'href="./{name}"') != 1:
        raise SystemExit(f'index.html does not name {name} as expected')
    index = index.replace(f'href="./{name}"', f'href="../../{name}"')
    (site / name).write_bytes(data)
(site / 'index.html').write_text(index.replace(head, f'{head}<base href="./v/{version}/">\n'))
(site / '.nojekyll').write_text('')  # for GitHub Pages: serve the files as they are

sizes = {p: p.stat().st_size for p in site.rglob('*') if p.is_file()}
first = sum(a['size'] for n, a in assets.items() if n.startswith('toolchain/') or n.endswith(f'/{versions[-1]}.pack.gz'))
print(f'{site.relative_to(root)}: version {version}, {len(sizes)} files, {sum(sizes.values()) / 1e6:.1f} MB, '
      f'the largest {max(sizes.values()) / 1e6:.1f} MB; library list {"on" if opt.library_list else "off"}')
print(f'the first build downloads {first / 1e6:.1f} MB')
