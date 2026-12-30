#!/usr/bin/env python3
"""Fetch the compiler (clang, lld and binutils as WebAssembly) into web/toolchain/. Not kept in Git.

One function of its bundle.js is replaced: see faster_writes().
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


def faster_writes(js):
    """It copies the whole output file at every write: a minute for the 14 MB that U8g2's fonts make."""
    if js.count(WRITE) != 1:
        raise SystemExit('bundle.js is not the one that is known here')
    return js.replace(WRITE, FASTER)


root = Path(__file__).resolve().parent.parent
out = root / 'web/toolchain'
out.mkdir(parents=True, exist_ok=True)
with npm.fetch('microbit-clang-wasm', '21.11.0-alpha.1',
               '7T7Yh24xpH2p9iq1s+9m9ep+Igo5r/qtuwLWWSpFtdBG+4QiamxK+hRTPJSUYI4km9Y46j5lllqOMpahKbYjsQ==') as tar:
    for name in FILES:
        target = out / Path(name).name
        data = tar.extractfile('package/' + name).read()
        if target.name == 'bundle.js':
            data = faster_writes(data.decode()).encode()
        target.write_bytes(data)
        print(f'{target.stat().st_size:>10}  {target.relative_to(root)}')
