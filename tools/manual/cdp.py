"""A headless Chrome, driven over its debugging pipe. Standard library only"""
import base64, fcntl, json, os, select, subprocess, time
from pathlib import Path

# While Chrome itself runs without a window, macOS opens no window of it for the person: a copy of it under another name does not
# get into the way. CHROME names it
OWN = Path(__file__).resolve().parents[2] / 'build/video/browser/FilmBrowser.app/Contents/MacOS/Google Chrome'
CHROME = os.environ.get('CHROME') or str(OWN if OWN.exists() else '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')


class Chrome:
    def __init__(self, profile, lang='ja'):
        r1, w1 = os.pipe()  # to Chrome
        r2, w2 = os.pipe()  # from Chrome
        r1h, w2h = fcntl.fcntl(r1, fcntl.F_DUPFD, 100), fcntl.fcntl(w2, fcntl.F_DUPFD, 100)
        w1h, r2h = fcntl.fcntl(w1, fcntl.F_DUPFD, 100), fcntl.fcntl(r2, fcntl.F_DUPFD, 100)
        for fd in (r1, w1, r2, w2):
            os.close(fd)
        os.dup2(r1h, 3)
        os.dup2(w2h, 4)
        self.proc = subprocess.Popen(
            [CHROME, '--headless=new', '--remote-debugging-pipe', f'--user-data-dir={profile}', '--no-first-run', '--use-mock-keychain',
             '--hide-scrollbars', '--force-color-profile=srgb', f'--lang={lang}', *os.environ.get('CHROME_MORE', '').split(), 'about:blank'],
            pass_fds=(3, 4), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for fd in (3, 4, r1h, w2h):
            os.close(fd)
        self.out, self.inp = w1h, r2h
        self.buf, self.id, self.events, self.session = b'', 0, [], None
        self.handlers = {}
        t = self.send('Target.createTarget', {'url': 'about:blank'})['targetId']
        self.session = self.send('Target.attachToTarget', {'targetId': t, 'flatten': True})['sessionId']
        self.send('Page.enable')
        self.send('Runtime.enable')

    def _read(self, timeout):
        while b'\0' not in self.buf:
            if not select.select([self.inp], [], [], timeout)[0]:
                raise TimeoutError('Chrome does not answer')
            data = os.read(self.inp, 1 << 20)
            if not data:
                raise RuntimeError('Chrome has gone')
            self.buf += data
        msg, self.buf = self.buf.split(b'\0', 1)
        return json.loads(msg)

    def send(self, method, params=None, timeout=90):
        self.id += 1
        me = self.id
        m = {'id': me, 'method': method, 'params': params or {}}
        if self.session and not method.startswith('Target.'):
            m['sessionId'] = self.session
        data = json.dumps(m).encode() + b'\0'
        while data:
            data = data[os.write(self.out, data):]
        while True:
            got = self._read(timeout)
            if got.get('id') == me:
                if 'error' in got:
                    raise RuntimeError(f"{method}: {got['error']}")
                return got.get('result', {})
            if got.get('method') == 'Runtime.exceptionThrown':
                self.events.append(got['params']['exceptionDetails'].get('exception', {}).get('description', '?')[:400])

    def js(self, expression, timeout=90):
        r = self.send('Runtime.evaluate', {'expression': expression, 'awaitPromise': True, 'returnByValue': True,
                                           'userGesture': True, 'replMode': True}, timeout)
        if 'exceptionDetails' in r:
            raise RuntimeError(r['exceptionDetails'].get('exception', {}).get('description', r['exceptionDetails']))
        return r['result'].get('value')

    def size(self, width, height, scale):
        self.send('Emulation.setDeviceMetricsOverride', {'width': width, 'height': height, 'deviceScaleFactor': scale, 'mobile': False})

    def go(self, url):
        self.send('Page.navigate', {'url': url})
        for _ in range(100):
            time.sleep(.1)
            try:
                if self.js('document.readyState') == 'complete':
                    return
            except RuntimeError:
                pass
        raise TimeoutError(url)

    def shot(self, path, clip=None):
        p = {'format': 'webp', 'quality': 82}
        if clip:
            p['clip'] = clip
        Path(path).write_bytes(base64.b64decode(self.send('Page.captureScreenshot', p)['data']))

    def close(self):
        try:
            self.send('Browser.close', timeout=5)
        except Exception:
            pass
        try:
            self.proc.wait(5)
        except subprocess.TimeoutExpired:
            self.proc.kill()
