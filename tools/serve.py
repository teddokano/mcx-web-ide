#!/usr/bin/env python3
"""Serve web/ on this computer only, for development.

Sends the large files compressed (brotli if tools/serve.py has made it, else gzip), as a static
host would, so that the browser reports realistic transfer sizes. PUT /out/<name> saves a build
result to build/out/, for tools/compare.py. /signin is for signing in to GitHub: tools/signin.py.

    tools/serve.py [port] [folder]        another folder (build/site) is sent as it is
"""
import gzip
import json
import re
import shutil
import subprocess
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import signin

root = Path(__file__).resolve().parent.parent
cache = root / 'build/compressed'
saved = root / 'build/out'
TYPES = {'.wasm': 'application/wasm', '.js': 'text/javascript', '.html': 'text/html; charset=utf-8',
         '.css': 'text/css', '.json': 'application/json'}


def compressed(path):
    """The brotli or gzip copy of a file, made on first use."""
    brotli = shutil.which('brotli')
    out = cache / ('_'.join(path.relative_to(root / 'web').parts) + ('.br' if brotli else '.gz'))
    if not out.exists() or out.stat().st_mtime < path.stat().st_mtime:
        cache.mkdir(parents=True, exist_ok=True)
        part = out.with_name(f'{out.name}.{threading.get_ident()}')  # another request must not get half of it
        if brotli:
            # -n: it would give its output the file's own time, less the fraction, and never look fresh
            subprocess.run([brotli, '-n', '-f', '-q', '9', '-o', part, path], check=True)
        else:
            part.write_bytes(gzip.compress(path.read_bytes(), 9))
        part.replace(out)
    return out, 'br' if brotli else 'gzip'


class Handler(SimpleHTTPRequestHandler):
    def answer(self, status, what):
        body = json.dumps(what).encode()
        self.send_response(status)
        self.send_header('Content-Type', TYPES['.json'])
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        size = int(self.headers.get('Content-Length', 0))
        # Only for the page itself, and not for others that are open in the browser
        if self.path != '/signin' or self.headers.get('Origin') != origin or not 0 < size < 2000:
            return self.send_error(403)
        try:
            asked = json.loads(self.rfile.read(size))
            code, verifier = asked['code'], asked['verifier']
        except (ValueError, KeyError, TypeError):
            return self.send_error(400)
        self.answer(*signin.exchange(origin, code, verifier))

    def log_request(self, code='-', size='-'):
        self.log_message('"%s %s" %s', self.command, self.path.split('?')[0], code)  # without the code of signing in

    def do_GET(self):
        if self.path == '/signin':
            found = signin.start(origin)
            return self.answer(200 if found else 404, found or {})
        path = Path(self.translate_path(self.path))
        if folder != root / 'web' or path.suffix not in ('.wasm', '.js') or not path.is_file():
            return super().do_GET()
        out, encoding = compressed(path)
        body = out.read_bytes()
        self.send_response(200)
        self.send_header('Content-Type', TYPES[path.suffix])
        self.send_header('Content-Encoding', encoding)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_PUT(self):
        name = re.fullmatch(r'/out/([\w.-]+\.(?:elf|bin|o|cpp|json))', self.path)
        size = int(self.headers.get('Content-Length', 0))
        if not name or not 0 < size < 32 << 20:
            return self.send_error(403)
        saved.mkdir(parents=True, exist_ok=True)
        (saved / name[1]).write_bytes(self.rfile.read(size))
        self.send_response(204)
        self.end_headers()

    def end_headers(self):
        # The toolchain never changes under its name; the page's own files do
        self.send_header('Cache-Control', 'max-age=31536000' if '/toolchain/' in self.path else 'no-cache')
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8153
origin = f'http://localhost:{port}'
folder = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else root / 'web'
print(f'http://localhost:{port}/', flush=True)
ThreadingHTTPServer(('127.0.0.1', port), partial(Handler, directory=folder)).serve_forever()
