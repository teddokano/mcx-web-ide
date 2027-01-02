#!/usr/bin/env python3
"""Lets mcx-web-ide on ANOTHER computer of the same network work with one sketch's folder on this one.

    python3 desk.py FOLDER            FOLDER/NAME.ino has to be there, NAME being the folder's own

A page cannot be called from outside, so it comes here: on the computer with the board, open mcx-web-ide, then
its dialog for an AI > "The AI is on another computer", and type the address and the code that are shown here. From then on
the commands work in the folder as if the page were on this computer: sh .mcx-web-ide/ide help
The code is needed only the first time: this computer keeps it (~/.config/mcx-web-ide/desk.json), and the page a key
made from it. --new-code makes another one, and no page that has been connected before can come in any more.

What the page may do: read and write the files of this one folder, and nothing that begins with a dot except
.mcx-web-ide. Each message is signed with a key made from the code.
It is NOT encrypted: somebody in the same network could read the sketch on its way, but not change it.
Ctrl+C ends it. Python 3.9 or later, nothing to install. notes/REMOTE.md
"""
import argparse
import base64
import collections
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
import unicodedata
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = 8160
ROUNDS = 300_000  # of PBKDF2: each guess at the code costs that much. As in desk.js
LETTERS = '23456789ABCDEFGHJKMNPQRSTVWXYZ'  # none that looks like another
PLACE = '.mcx-web-ide'
# Only within one's own network, never on the internet. As in desk.js
OWN = re.compile(r'127(\.\d{1,3}){3}|10(\.\d{1,3}){3}|192\.168(\.\d{1,3}){2}|169\.254(\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2}')
# The commands that are run on this computer: name -> text. Only these may be written by the page. It puts them in here
# when this file is downloaded from it (agent.js), so they are of the same release
SCRIPTS = {}
ORIGINS = re.compile(r'https://teddokano\.github\.io|http://(localhost|127\.0\.0\.1)(:\d+)?')
MOST = 12_000_000  # letters of a message
HOLD = 20  # s that a question for changes may stay open
STEP = 0.1  # s between two looks at the folder
NEW = '.mcx-new-'


class Refused(Exception):
    """name: as the browser calls it for a folder of its own"""
    def __init__(self, name, message=''):
        super().__init__(message or name)
        self.name = name


class Folder:
    def __init__(self, root):
        self.root = Path(root).resolve(strict=True)
        self.changes = collections.deque(maxlen=2000)
        self.number = 0
        self.news = threading.Condition()
        self.asked = 0.0
        self.looking = False

    def at(self, parts):
        """The path, when it is one in this folder that the page may see"""
        if not isinstance(parts, list) or len(parts) > 20:
            raise Refused('TypeError')
        for i, part in enumerate(parts):
            if not isinstance(part, str) or part in ('', '.', '..') or len(part) > 255 or re.search(r'[/\\\0]', part):
                raise Refused('TypeError', 'not a name')
            if re.search(r'[:*?"<>|]|~\d|[. ]$', part) or any(unicodedata.category(c) in ('Cc', 'Cf', 'Cs') for c in part):
                raise Refused('TypeError', 'not a name')  # a disk may take it for another one, as GIT~1 for .git on Windows
            if parts[0] == PLACE and not re.fullmatch(r'[\w.-]+', part, re.ASCII):
                raise Refused('TypeError', 'not a name there')  # a disk may take another letter for the same one
            if part.startswith('.') and not (part == PLACE and i == 0 or part == '.gitignore' and i == 1 and parts[0] == PLACE):
                raise Refused('NotFoundError', 'hidden')
        path = self.root.joinpath(*parts)
        real = Path(os.path.realpath(path))
        if real != self.root and self.root not in real.parents:
            raise Refused('NotFoundError', 'it leads out of the folder')
        return path

    def shown(self, parts, name):
        try:
            self.at([*parts, name])
            return True
        except Refused:
            return False

    @staticmethod
    def runs(path):
        return path[:1] == [PLACE] and path[-1].lower().startswith('ide')

    def list(self, path, **_):
        try:
            with os.scandir(self.at(path)) as all_:
                return {'entries': [[e.name, 'directory' if e.is_dir() else 'file'] for e in all_ if self.shown(path, e.name)]}
        except FileNotFoundError:
            raise Refused('NotFoundError') from None
        except NotADirectoryError:
            raise Refused('TypeMismatchError') from None

    def have(self, path, kind, create=False, **_):
        there = self.at(path)
        if not there.exists():
            if not create:
                raise Refused('NotFoundError')
            if not there.parent.is_dir():
                raise Refused('NotFoundError')
            if kind == 'directory':
                there.mkdir(exist_ok=True)
            elif self.runs(path):
                pass  # it comes with what is in it, or not at all
            else:
                there.touch()
        elif there.is_dir() != (kind == 'directory'):
            raise Refused('TypeMismatchError')
        return {}

    def read(self, path, **_):
        there = self.at(path)
        try:
            data, about = there.read_bytes(), there.stat()
        except FileNotFoundError:
            raise Refused('NotFoundError') from None
        except IsADirectoryError:
            raise Refused('TypeMismatchError') from None
        if len(data) * 4 / 3 > MOST:
            raise Refused('NotReadableError', 'too large')
        return {'data': base64.b64encode(data).decode(), 'at': about.st_mtime * 1000}

    def write(self, path, data, **_):
        there = self.at(path)
        data = base64.b64decode(data, validate=True)
        if self.runs(path) and (len(path) != 2 or data != SCRIPTS.get(path[1], '').encode() or not data):
            raise Refused('NoModificationAllowedError', f'this desk.py is not of the same release as the page: {path[-1]} is not written')
        if there.is_dir():
            raise Refused('TypeMismatchError')
        new = there.parent / f'{NEW}{secrets.token_hex(6)}'  # whoever reads it has all of it or the old one
        try:
            new.write_bytes(data)
            if there.exists():
                shutil.copymode(there, new)
            os.replace(new, there)
        except FileNotFoundError:
            raise Refused('NotFoundError') from None
        finally:
            new.unlink(missing_ok=True)
        return {}

    def remove(self, path, recursive=False, **_):
        if not path:
            raise Refused('InvalidModificationError')
        there = self.at(path)
        try:
            if there.is_dir() and not there.is_symlink():
                shutil.rmtree(there) if recursive else there.rmdir()
            else:
                there.unlink()
        except FileNotFoundError:
            raise Refused('NotFoundError') from None
        except OSError:
            raise Refused('InvalidModificationError', 'not empty') from None
        return {}

    def snapshot(self):
        found = {}
        folders = [()]
        while folders and len(found) < 20_000:
            inside = folders.pop()
            try:
                with os.scandir(self.root.joinpath(*inside)) as all_:
                    for e in all_:
                        parts = (*inside, e.name)
                        if e.name.startswith('.') and parts != (PLACE,):
                            continue
                        about = e.stat(follow_symlinks=False)
                        if e.is_dir(follow_symlinks=False):
                            folders.append(parts)
                            found[parts] = None
                        else:
                            found[parts] = (about.st_mtime_ns, about.st_size)
            except OSError:
                pass  # taken away meanwhile
        return found

    def look(self):
        """Goes on while somebody asks"""
        old = self.snapshot()
        with self.news:
            self.ready = True
            self.news.notify_all()
        while time.monotonic() - self.asked < HOLD * 2:
            time.sleep(STEP)
            now = self.snapshot()
            changed = [p for p in old.keys() | now.keys() if old.get(p, 0) != now.get(p, 0)]
            old = now
            if changed:
                with self.news:
                    for parts in changed:
                        self.number += 1
                        self.changes.append((self.number, parts))
                    self.news.notify_all()
        with self.news:
            self.looking = False
            self.number += 1  # what changes from now on is not seen: whoever asks next is to look at all of it
            self.changes.clear()

    def watch(self, since=None, **_):
        """What has changed since then. paths: null when that is not known"""
        with self.news:
            self.asked = time.monotonic()
            if not self.looking:
                self.looking, self.ready = True, False
                threading.Thread(target=self.look, daemon=True).start()
                self.news.wait_for(lambda: self.ready, 10)
                since = None
            if since is None or since > self.number or since < self.number and (not self.changes or self.changes[0][0] > since + 1):
                return {'number': self.number, 'paths': None}
            self.news.wait_for(lambda: self.number > since, HOLD)
            self.asked = time.monotonic()
            return {'number': self.number, 'paths': [list(p) for n, p in self.changes if n > since]}


class Desk(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, address, folder, code, salt):
        self.folder = folder
        self.salt = salt
        self.run = secrets.token_hex(8)  # of this start: what somebody has recorded of an earlier one is not done again
        self.key = hashlib.pbkdf2_hmac('sha256', code.replace('-', '').encode(), self.salt, ROUNDS)
        self.lock = threading.Lock()
        self.page = None  # the one that has come last: there is one at a time
        self.seen = collections.defaultdict(set)
        super().__init__(address, Handler)

    def sign(self, direction, text):
        return hmac.new(self.key, direction + text, hashlib.sha256).hexdigest()

    def answer(self, asked, sender):
        page, n, what = str(asked['page'])[:64], int(asked['n']), asked['op']
        if asked.get('run') != self.run:
            raise Refused('InvalidStateError', 'started again')
        shown = self.sign(b'folder', str(self.folder.root).encode())[:16]
        with self.lock:
            if n in self.seen[page]:
                raise Refused('SecurityError', 'again')  # somebody has recorded it
            self.seen[page].add(n)
            if what == 'open' and asked.get('folder', shown) != shown:  # it wants the folder of an earlier start: whoever is connected now stays so
                return {'name': self.folder.root.name, 'folder': shown}
            if what == 'open':
                if self.page != page:
                    browser = re.sub(r'[^\x20-\x7e]', '', str(asked.get('browser') or ''))[:150]
                    tell(f'connected: {sender}{browser and ", " + browser}')
                self.page = page
                system = {'darwin': 'mac', 'win32': 'windows'}.get(sys.platform, 'linux')
                return {'name': self.folder.root.name, 'folder': shown, 'platform': system, 'now': time.time() * 1000}
            if self.page != page:
                raise Refused('SecurityError', 'taken')
        if what not in ('list', 'have', 'read', 'write', 'remove', 'watch'):
            raise Refused('TypeError', f'not known here: {what}')
        return getattr(self.folder, what)(**{k: v for k, v in asked.items() if k not in ('page', 'n', 'op', 'run')})


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    timeout = 60

    def do_POST(self):
        origin = self.headers.get('Origin', '')
        if not OWN.fullmatch(self.client_address[0]):
            origin = ''  # from outside, as by a router that lets it in
        size = int(self.headers.get('Content-Length') or 0)
        if not ORIGINS.fullmatch(origin) or not 0 < size <= MOST:
            self.close_connection = True
            return self.give(403, b'{}')
        text = self.rfile.read(size)
        desk = self.server
        if text == b'hello':
            return self.give(200, json.dumps({'salt': desk.salt.hex(), 'run': desk.run}).encode(), origin)
        mark, _, text = text.partition(b'\n')
        if not hmac.compare_digest(mark, desk.sign(b'ask', text).encode()):
            tell(f'refused, the code is wrong: {self.client_address[0]}')
            time.sleep(1)
            return self.give(403, b'{}', origin)
        asked = {}
        try:
            asked = json.loads(text)
            given = desk.answer(asked, self.client_address[0])
        except Refused as error:
            given = {'error': [error.name, str(error)]}
        except Exception as error:  # a disk that is full, say
            given = {'error': ['NotReadableError', f'{type(error).__name__}: {error}']}
        answer = json.dumps({**given, 'page': asked.get('page'), 'n': asked.get('n')}).encode()
        self.give(200, desk.sign(b'answer', answer).encode() + b'\n' + answer, origin)

    def give(self, status, body, origin=None):
        self.send_response(status)
        if origin:
            self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Vary', 'Origin')
        self.send_header('Content-Type', 'text/plain; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        try:
            self.wfile.write(body)
        except OSError:
            self.close_connection = True  # the page has gone

    def log_message(self, *_):
        pass


def tell(text):
    print(f'{time.strftime("%H:%M:%S")}  {text}', flush=True)


def own_address():
    """Where this computer is in its network. Nothing is sent for that"""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(('192.0.2.1', 9))
            return s.getsockname()[0]
        except OSError:
            return '127.0.0.1'


def own_addresses():
    """All of them, the one that leads to the internet first: a cable between two computers, say, has another one"""
    first, found = own_address(), []
    for command in (['ipconfig'],) if sys.platform == 'win32' else (['ip', '-4', 'addr'], ['ifconfig']):
        try:
            text = subprocess.run(command, capture_output=True, text=True, errors='replace', timeout=5).stdout
        except (OSError, subprocess.TimeoutExpired):
            continue
        found = re.findall(r'IPv4[^\n]*?: *([\d.]+)' if sys.platform == 'win32' else r'inet ([\d.]+)', text)
        if found:
            break
    return [a for a in dict.fromkeys([first, *found]) if OWN.fullmatch(a) and not a.startswith('127.')]


def own_code(new):
    """The code of this computer and its salt, by which a page knows it again: the same each time"""
    place = Path.home() / '.config/mcx-web-ide/desk.json'
    if not new:
        try:
            kept = json.loads(place.read_text())
            code, salt = kept['code'], bytes.fromhex(kept['salt'])
            if re.fullmatch(f'[{LETTERS}]{{5}}-[{LETTERS}]{{5}}', code) and len(salt) == 16:
                return code, salt
        except (OSError, ValueError, KeyError, TypeError):
            pass
    code, salt = '-'.join(''.join(secrets.choice(LETTERS) for _ in range(5)) for _ in range(2)), secrets.token_bytes(16)
    try:
        place.parent.mkdir(parents=True, exist_ok=True)
        part = place.with_name(f'desk-{secrets.token_hex(4)}')
        with open(os.open(part, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as out:  # for nobody else here
            json.dump({'code': code, 'salt': salt.hex()}, out)
        os.replace(part, place)
    except OSError as error:
        print(f'The code cannot be kept, and is for this time only: {error}')
    return code, salt


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('folder', type=Path)
    ap.add_argument('--address', default=None, help='only at this one of the addresses of this computer')
    ap.add_argument('--port', type=int, default=PORT)
    ap.add_argument('--new-code', action='store_true', help='shut out all pages that have been connected before')
    opt = ap.parse_args()
    if not SCRIPTS:
        raise SystemExit('The commands are not in this file. Download it from the page: its dialog for an AI > "The AI is on another computer"')
    if not (opt.folder.resolve() / f'{opt.folder.resolve().name}.ino').is_file():
        raise SystemExit(f'{opt.folder} is not the folder of a sketch: there is no {opt.folder.resolve().name}.ino in it')
    if opt.address and not OWN.fullmatch(opt.address):
        raise SystemExit(f'{opt.address} is not an address of a local network: this is for use within one only')
    addresses = [opt.address] if opt.address else own_addresses()
    if not addresses:
        raise SystemExit('This computer is in no local network now')
    code, salt = own_code(opt.new_code)
    desk = Desk((opt.address or '', opt.port), Folder(opt.folder), code, salt)
    print(f'Folder:   {desk.folder.root}\nAddress:  {" or ".join(a + ("" if opt.port == PORT else f":{opt.port}") for a in addresses)}\nCode:     {code}   (only the first time with each computer)\n\n'
          f'Type {"the address" if len(addresses) == 1 else "one of the addresses (the one of the network that the other computer is in)"} and the code in mcx-web-ide on the other computer. Leave this open; Ctrl+C ends it.', flush=True)
    try:
        desk.serve_forever()
    except KeyboardInterrupt:
        print()


if __name__ == '__main__':
    main()
