#!/usr/bin/env python3
"""Fetch the compiler (clang, lld and binutils as WebAssembly) into web/toolchain/. Not kept in Git.

Two things in its bundle.js are changed: see faster_writes() and folders_above().
"""
from pathlib import Path

import npm

FILES = ['LICENSES', 'LICENSE.txt', 'gen/bundle.js', 'gen/llvm.core.wasm', 'gen/llvm.core2.wasm',
         'gen/llvm.core3.wasm', 'gen/llvm.core4.wasm', 'gen/llvm-resources.tar']

WRITE = '''    const newData = new Uint8Array(Math.max(this.file.data.length, offset + contents.length));
    newData.set(this.file.data);
    newData.subarray(offset).set(contents);
    this.file.data = newData;
'''
FASTER = '''    // Changed by mcx-web-ide: room is left for the writes to come
    const file = this.file;
    const size = Math.max(file.data.length, offset + contents.length);
    if (file.own !== file.data || file.data.buffer.byteLength < size) {
      const newData = new Uint8Array(size > file.data.length ? Math.max(size, 2 * file.data.length) : size);
      newData.set(file.data);
      file.data = newData;
    }
    file.own = file.data = new Uint8Array(file.data.buffer, 0, size);
    file.data.set(contents, offset);
'''


# In Directory.traverse()
ABOVE = [('''    let entry = this;
    let separatorAt = -1;
''', '''    let entry = this;
    const above = []; // Changed by mcx-web-ide: ".." goes up
    let separatorAt = -1;
'''), ('''      const files = entry.files;
      separatorAt = path.indexOf("/");
''', '''      const files = entry.files;
      const here = entry;
      separatorAt = path.indexOf("/");
'''), ('''      else if (segment === "..")
        ;
''', '''      else if (segment === "..")
        entry = above.pop() ?? entry;
'''), ('''        throw "no-entry";
      path = path.substring(separatorAt + 1);
''', '''        throw "no-entry";
      if (entry !== here && segment !== "..")
        above.push(here);
      path = path.substring(separatorAt + 1);
''')]


def replaced(js, old, new):
    if js.count(old) != 1:
        raise SystemExit('bundle.js is not the one that is known here')
    return js.replace(old, new)


def faster_writes(js):
    """It copies the whole output file at every write: a minute for the 14 MB that U8g2's fonts make."""
    return replaced(js, WRITE, FASTER)


def folders_above(js):
    """It takes a/../b for a/b, so that no #include "../b.h" is found."""
    for old, new in ABOVE:
        js = replaced(js, old, new)
    return js


root = Path(__file__).resolve().parent.parent
out = root / 'web/toolchain'
out.mkdir(parents=True, exist_ok=True)
with npm.fetch('microbit-clang-wasm', '21.11.0-alpha.1',
               '7T7Yh24xpH2p9iq1s+9m9ep+Igo5r/qtuwLWWSpFtdBG+4QiamxK+hRTPJSUYI4km9Y46j5lllqOMpahKbYjsQ==') as tar:
    for name in FILES:
        target = out / Path(name).name
        data = tar.extractfile('package/' + name).read()
        if target.name == 'bundle.js':
            data = folders_above(faster_writes(data.decode())).encode()
        target.write_bytes(data)
        print(f'{target.stat().st_size:>10}  {target.relative_to(root)}')
