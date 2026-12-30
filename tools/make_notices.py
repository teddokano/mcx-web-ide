#!/usr/bin/env python3
"""Makes web/probe-licenses.txt: the notices of the Rust libraries in probe-web's wasm, which its npm package leaves out.

    python3 tools/make_notices.py

Downloads the libraries of tools/probe_crates.json from crates.io (about 23 MB), checks their hashes,
and takes only the licence files out of them; nothing is run or left behind. The list is made by hand
for a version of probe-web: see notes/RUST_CRATES.md.
"""
import concurrent.futures
import hashlib
import io
import json
import pathlib
import re
import tarfile
import tomllib
import urllib.parse
import urllib.request

root = pathlib.Path(__file__).resolve().parent.parent
RAW = 'https://raw.githubusercontent.com'
OTHERS = [  # not on crates.io
    ('probe-web 0.7.0 (probe-web-core, probe-web-local)', 'https://github.com/beriberikix/probe-web', 'MIT OR Apache-2.0',
     [f'{RAW}/beriberikix/probe-web/v0.7.0/LICENSE-MIT']),
    ('probe-rs, probe-rs-debug, probe-rs-target 0.28.0, probe-rs-rpc, probe-rs-rpc-client 0.1.0 (modified)',
     'https://github.com/beriberikix/probe-rs (1e3cfeb, b33b226)', 'MIT OR Apache-2.0',
     [f'{RAW}/beriberikix/probe-rs/1e3cfeb129a3ad6a79232dec3cd61331a030d6d3/LICENSE-MIT']),
    ("Rust's standard library 1.98.1", 'https://github.com/rust-lang/rust', 'MIT OR Apache-2.0',
     [f'{RAW}/rust-lang/rust/1.98.1/{f}' for f in ('COPYRIGHT', 'LICENSE-MIT', 'library/compiler-builtins/LICENSE.txt')]),
]
FILE = re.compile(r'(^|/)(un)?(licen[sc]e|copying|copyright|notice)[^/]*$', re.I)
NOT_TEXT = re.compile(r'\.(rs|toml|py|sh)$')


def get(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'license-notices/1.0'})
    with urllib.request.urlopen(request, timeout=60) as r:
        return r.read()


def texts_of(crate):
    """The licence texts of a library, and its authors for one that has none"""
    full = f"{crate['name']}-{crate['version']}"
    data = get(f"https://static.crates.io/crates/{crate['name']}/{urllib.parse.quote(full)}.crate")
    if hashlib.sha256(data).hexdigest() != crate['sha256']:
        raise SystemExit(f'{full}: not the expected file')
    found = {}
    with tarfile.open(fileobj=io.BytesIO(data)) as t:
        for m in t:
            name = m.name.split('/', 1)[-1]
            if m.isfile() and FILE.search(name) and not NOT_TEXT.search(name):
                found[name] = t.extractfile(m).read().decode()
        package = tomllib.loads(t.extractfile(f'{full}/Cargo.toml').read().decode())['package']
    if any('MIT' in n.upper() for n in found) and re.search(r'(OR|/) ?MIT|MIT ?(OR|/)', crate['license']):
        found = {n: s for n, s in found.items() if 'APACHE' not in n.upper()}  # MIT is the one taken of the two
    if not found and 'text' in crate:
        found['LICENSE-MIT'] = get(crate['text']).decode()
    authors = [re.sub(r'\s*<.*?>', '', a) for a in package.get('authors', [])]
    return list(found.values()), authors


crates = json.loads((root / 'tools/probe_crates.json').read_text())
with concurrent.futures.ThreadPoolExecutor(8) as pool:
    results = list(pool.map(texts_of, crates))
    others = list(pool.map(lambda o: [get(u).decode() for u in o[3]], OTHERS))

texts = {}  # by its words: the text, and who has it
def keep(text, who):
    text = '\n'.join(line.rstrip() for line in text.replace('\r\n', '\n').strip('\n').split('\n'))
    texts.setdefault(' '.join(text.split()), (text, []))[1].append(who)

table = []
for (name, source, licence, _), found in zip(OTHERS, others):
    table.append(f'{name}\n    {licence}\n    {source}')
    for text in found:
        keep(text, name)
bare = []
for crate, (found, authors) in zip(crates, results):
    full = f"{crate['name']} {crate['version']}"
    table.append(f"{full}\n    {crate['license']}\n    https://crates.io/crates/{crate['name']}/{crate['version']}")
    for text in found:
        keep(text, full)
    if not found:
        table[-1] += f"\n    by {', '.join(authors) or 'the authors named at its source'}; it comes without a licence file"
        bare.append(full)

rule = '=' * 80
out = [f'''The Rust libraries in the part of mcx-web-ide that writes to the board (probe-web 0.7.0)

This lists somewhat more than is really in it. Each has the licence and the source named here.
Where there is a choice that includes MIT, MIT is the one taken. The texts follow the list.
''', '\n'.join(table)]
for text, who in texts.values():
    out.append(f"{rule}\n{', '.join(who)}\n{rule}\n\n{text}")
(root / 'web/probe-licenses.txt').write_text('\n\n'.join(out) + '\n')
print(f'{len(table)} entries, {len(texts)} texts; without a licence file: {", ".join(bare)}')
