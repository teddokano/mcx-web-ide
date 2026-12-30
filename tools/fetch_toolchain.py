#!/usr/bin/env python3
"""Fetch the compiler (clang, lld and binutils as WebAssembly) into web/toolchain/. Not kept in Git."""
from pathlib import Path

import npm

FILES = ['LICENSES', 'LICENSE.txt', 'gen/bundle.js', 'gen/llvm.core.wasm', 'gen/llvm.core2.wasm',
         'gen/llvm.core3.wasm', 'gen/llvm.core4.wasm', 'gen/llvm-resources.tar']

root = Path(__file__).resolve().parent.parent
out = root / 'web/toolchain'
out.mkdir(parents=True, exist_ok=True)
with npm.fetch('microbit-clang-wasm', '21.11.0-alpha.1',
               '7T7Yh24xpH2p9iq1s+9m9ep+Igo5r/qtuwLWWSpFtdBG+4QiamxK+hRTPJSUYI4km9Y46j5lllqOMpahKbYjsQ==') as tar:
    for name in FILES:
        target = out / Path(name).name
        target.write_bytes(tar.extractfile('package/' + name).read())
        print(f'{target.stat().st_size:>10}  {target.relative_to(root)}')
