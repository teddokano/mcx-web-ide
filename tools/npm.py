"""Get a package from the npm registry, without npm, and check it against a pinned hash."""
import base64
import hashlib
import io
import subprocess
import tarfile


def fetch(name, version, sha512):
    url = f'https://registry.npmjs.org/{name}/-/{name.split("/")[-1]}-{version}.tgz'
    # curl, because Homebrew's and python.org's Python differ in where they find certificates
    data = subprocess.run(['curl', '-fsSL', url], check=True, stdout=subprocess.PIPE).stdout
    digest = base64.b64encode(hashlib.sha512(data).digest()).decode()
    if digest != sha512:
        raise SystemExit(f'{name}: hash mismatch: {digest}')
    print(f'{name} {version}: {len(data)} bytes, hash OK')
    return tarfile.open(fileobj=io.BytesIO(data))
