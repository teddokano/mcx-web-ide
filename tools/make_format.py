#!/usr/bin/env python3
"""Make web/format/: LLVM's clang-format as WebAssembly, which puts the code in order. Not kept in Git.

The package's JavaScript is in several modules, with one from another package; esbuild makes one of them.
"""
import shutil
import subprocess
import tempfile
from pathlib import Path

import npm

root = Path(__file__).resolve().parent.parent
out = root / 'web/format'

work = Path(tempfile.mkdtemp(prefix='mcx-format-'))
try:
    with npm.fetch('@wasm-fmt/clang-format', '23.1.8',
                   'nG44RyzvpoxjHvoZmBzw2Fi82FN81saKcPXLmAABU7bjo2//lpW/w7caYQ50tgSyMjkUZ9Si0APP2wOGeIDKwQ==') as tar:
        tar.extractall(work, filter='data')
    package = work / 'package'
    runtime = package / 'node_modules/@wasm-fmt/runtime'
    with npm.fetch('@wasm-fmt/runtime', '0.2.2',
                   'fzFLIYRIxi87T5TaS1ExJ+nC9zceJCXt5ref5+B3jtRlq8ccwjv/pp5p2TLEtie+sUzo6KGDrmDgtNSot1AsRQ==') as tar:
        tar.extractall(work / 'runtime', filter='data')
    runtime.parent.mkdir(parents=True)
    shutil.move(work / 'runtime/package', runtime)
    out.mkdir(exist_ok=True)
    subprocess.run([npm.esbuild(), 'clang-format-factory.js', '--bundle', '--format=esm', '--target=es2022',
                    f'--outfile={out / "clang-format.js"}'], check=True, cwd=package)
    shutil.copy(package / 'clang-format.wasm', out)
    texts = [(f, package / f) for f in ('LICENSE', 'LICENSE-LLVM.txt', 'LICENSE-WASI.txt')]
    texts.append(('LICENSE-MIT of @wasm-fmt/runtime 0.2.2', runtime / 'LICENSE-MIT'))
    rule = '=' * 80
    (out / 'LICENSES.txt').write_text('clang-format 23.1.8 for WebAssembly: https://github.com/wasm-fmt/clang-format\n\n'
                                      + '\n\n'.join(f'{rule}\n{name}\n{rule}\n\n{path.read_text().strip()}' for name, path in texts) + '\n')
finally:
    shutil.rmtree(work, ignore_errors=True)
for p in sorted(out.iterdir()):
    print(f'{p.stat().st_size:>10}  {p.relative_to(root)}')
