"""Get a package from the npm registry, without npm, and check it against a pinned hash."""
import base64
import hashlib
import io
import platform
import subprocess
import sys
import tarfile
from pathlib import Path


def fetch(name, version, sha512):
    url = f'https://registry.npmjs.org/{name}/-/{name.split("/")[-1]}-{version}.tgz'
    # curl, because Homebrew's and python.org's Python differ in where they find certificates
    data = subprocess.run(['curl', '-fsSL', url], check=True, stdout=subprocess.PIPE).stdout
    digest = base64.b64encode(hashlib.sha512(data).digest()).decode()
    if digest != sha512:
        raise SystemExit(f'{name}: hash mismatch: {digest}')
    print(f'{name} {version}: {len(data)} bytes, hash OK')
    return tarfile.open(fileobj=io.BytesIO(data))


def esbuild():
    """One executable, kept in build/"""
    program = Path(__file__).resolve().parent.parent / 'build/esbuild'
    if not program.exists():
        if (sys.platform, platform.machine()) != ('darwin', 'arm64'):
            raise SystemExit('only the esbuild for a Mac with Apple silicon is pinned here')
        program.parent.mkdir(exist_ok=True)
        with fetch('@esbuild/darwin-arm64', '0.28.2',
                   'n4KqkOQrraxHJcgjM1RvwbigfQKIKJVpM7xp+KsxiyUSrRdIXnt73VhrPAx0fV44hgfmIVKjxMN9J1t5jySVkw==') as tar:
            program.write_bytes(tar.extractfile('package/bin/esbuild').read())
        program.chmod(0o755)
    return program
