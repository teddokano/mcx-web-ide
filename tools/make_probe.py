#!/usr/bin/env python3
"""Make web/probe/: probe-web's client, which writes to the board over WebUSB, as plain JavaScript.

The package ships TypeScript; esbuild (one executable, kept in build/) turns it into JavaScript.
The result keeps the package's folders, since the code finds its .wasm and its worker relative
to itself; from wasm/ all of its paths hold. Not kept in Git.
"""
import platform
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import npm

root = Path(__file__).resolve().parent.parent
out = root / 'web/probe'
esbuild = root / 'build/esbuild'

if not esbuild.exists():
    if (sys.platform, platform.machine()) != ('darwin', 'arm64'):
        raise SystemExit('only the esbuild for a Mac with Apple silicon is pinned here')
    esbuild.parent.mkdir(exist_ok=True)
    with npm.fetch('@esbuild/darwin-arm64', '0.28.2',
                   'n4KqkOQrraxHJcgjM1RvwbigfQKIKJVpM7xp+KsxiyUSrRdIXnt73VhrPAx0fV44hgfmIVKjxMN9J1t5jySVkw==') as tar:
        esbuild.write_bytes(tar.extractfile('package/bin/esbuild').read())
    esbuild.chmod(0o755)

work = Path(tempfile.mkdtemp(prefix='mcx-probe-'))
try:
    with npm.fetch('@probe-web/client', '0.7.0',
                   'ZPhtKVmAZs5FZcGygPq0rXDvBXJfGl0MVkK1zkl5S0KvDshxWA/AwExC1o7+iDLPSh54dxjzY6cYVdfdSvi2gA==') as tar:
        tar.extractall(work, filter='data')
    package = work / 'package'
    subprocess.run([esbuild, 'src/index.ts', '--bundle', '--format=esm', '--target=es2022', '--legal-comments=inline',
                    f'--outfile={out / "wasm/index.js"}'], check=True, cwd=package)
    for name in ('wasm/probe_web_core_bg.wasm', 'worker/local-worker.js', 'worker/probe_web_local.js',
                 'worker/probe_web_local_bg.wasm'):
        (out / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(package / name, out / name)
    # The npm package has no license file of its own
    subprocess.run(['curl', '-fsSL', '-o', out / 'LICENSE-MIT',
                    'https://raw.githubusercontent.com/beriberikix/probe-web/v0.7.0/LICENSE-MIT'], check=True)
finally:
    shutil.rmtree(work, ignore_errors=True)
for p in sorted(out.rglob('*')):
    if p.is_file():
        print(f'{p.stat().st_size:>10}  {p.relative_to(root)}')
