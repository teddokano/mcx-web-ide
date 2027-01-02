#!/usr/bin/env python3
"""Make the pictures of the manual, manual/pictures/<name>.<language>.webp, from the page itself. No board is needed: board.js stands in for one.

    tools/manual/shoot.py [--page URL] [LANGUAGE ...]

The page: the published one, unless another is given. Its release goes into manual/pictures/release.<language>.txt, and
make_site.py compares that with the one that it publishes. It takes about a minute for both languages. macOS, Chrome.
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
from cdp import Chrome  # noqa: E402

out = here.parents[1] / 'manual/pictures'
ap = argparse.ArgumentParser()
ap.add_argument('--page', default='https://teddokano.github.io/mcx-web-ide/')
ap.add_argument('languages', nargs='*', default=['en', 'ja'])
opt = ap.parse_args()

SAY = {
    'en': ['Measures the temperature, and lights the LED while it is warm', 'the temperature sensor', 'how often it has been measured', 'Blink the LED faster while it is warm'],
    'ja': ['温度を測り、暖かい間はLEDをつける', '温度センサー', '測った回数', '暖かい間は、LEDを速く点滅させたい'],
}


def code(language):
    does, sensor, times, _ = SAY[language]
    return f'''// {does}
#include <Wire.h>

const int SENSOR = 0x48;  // {sensor}
float temperature;
float average = 24;
int times = 0;            // {times}
bool warm = false;

void setup() {{
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);
  Wire1.begin();
}}

void loop() {{
  Wire1.beginTransmission(SENSOR);
  Wire1.write(0);
  Wire1.endTransmission(false);
  Wire1.requestFrom(SENSOR, 2);
  int high = Wire1.read();
  int low = Wire1.read();
  temperature = (int16_t)(high << 8 | low) / 256.0f;
  average += (temperature - average) * 0.05f;
  times++;
  warm = average > 26;
  digitalWrite(LED_BUILTIN, warm ? LOW : HIGH);

  Serial.print("temperature:");
  Serial.print(temperature);
  Serial.print(",average:");
  Serial.println(average);
  delay(100);
}}
'''


# What the sensor would give, t seconds after the start
VALUES = '''(() => {
  const begun = performance.now(), f = new Float32Array(1), i = new Uint32Array(f.buffer), bits = (x) => { f[0] = x; return i[0]; };
  const now = () => { const t = (performance.now() - begun) / 1000, up = (d) => 24 + 4 * (1 - Math.cos((t - d) * .9)) / 2;
    return { temperature: up(0) + .12 * Math.sin(t * 23), average: up(.9), times: Math.floor(t * 10), warm: up(.9) > 26 }; };
  __board.line = () => { const v = now(); return `temperature:${v.temperature.toFixed(2)},average:${v.average.toFixed(2)}`; };
  __board.at = null; // where each variable is
  __board.value = (a) => { if (!__board.at) return bits(a - 0x20000000); const v = now(), [name] = Object.entries(__board.at).find(([, at]) => at === a - 0x20000000) ?? [];
    return name === 'times' ? v.times : name === 'warm' ? (v.warm ? 0x01010101 : 0) : name ? bits(v[name]) : 0; };
})(); 1'''

# Numbers on the places that the manual speaks of: [n, selector, where on it (0 to 1, across and down), moved by]
NUMBERS = '''((list) => { document.querySelectorAll('.numbered').forEach((e) => e.remove());
  for (const [n, selector, x, y, dx, dy] of list) {
    const e = [...document.querySelectorAll(selector)].find((e) => e.getClientRects().length); if (!e) throw new Error('not seen: ' + selector);
    const r = e.getBoundingClientRect(), b = document.createElement('b'); b.className = 'numbered'; b.textContent = n;
    b.style.cssText = `position:fixed;z-index:99;left:${r.left + r.width * x + dx - 11}px;top:${r.top + r.height * y + dy - 11}px;width:22px;height:22px;border-radius:50%;background:#c2185b;color:#fff;font:700 13px/22px system-ui;text-align:center;box-shadow:0 0 0 2px #fff`;
    document.body.append(b); } return 1; })'''


def shoot(language):
    profile = Path(tempfile.mkdtemp(prefix='manual-'))
    chrome = Chrome(profile, language)
    js = chrome.js
    try:
        chrome.send('Page.addScriptToEvaluateOnNewDocument', {'source': (here / 'board.js').read_text()})

        def shot(name, numbers=(), around=None):
            js("document.activeElement?.blur(); document.querySelectorAll('[popover]:popover-open').forEach((e) => e.id === 'allow' || e.hidePopover()); 1")
            chrome.send('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': 1, 'y': 1})
            js(f'{NUMBERS}({json.dumps(numbers)})')
            clip = None
            if around:
                clip = js(f"""(() => {{ const all = {json.dumps(around)}.map((s) => document.querySelector(s).getBoundingClientRect());
                  const x = Math.max(0, Math.min(...all.map((r) => r.left)) - 8), y = Math.max(0, Math.min(...all.map((r) => r.top)) - 8);
                  return {{ x, y, width: Math.min(innerWidth, Math.max(...all.map((r) => r.right)) + 8) - x, height: Math.min(innerHeight, Math.max(...all.map((r) => r.bottom)) + 8) - y, scale: 1 }}; }})()""")
            time.sleep(.3)
            chrome.shot(out / f'{name}.{language}.webp', clip)
            js(f'{NUMBERS}([])')

        def until(what, seconds=60):
            end = time.time() + seconds
            while not js(what):
                if time.time() > end:
                    raise SystemExit(f'{language}: not in {seconds} s: {what}')
                time.sleep(.2)

        def begin(mode, allowed):
            chrome.go(opt.page + 'releases.json')
            view = f"localStorage['mcx-web-ide.view'] = JSON.stringify({{ mode: '{mode}' }});" if mode else ''
            js(f"localStorage['mcx-web-ide.language'] = '{language}'; {view} 1")
            chrome.go('about:blank')
            chrome.go(opt.page)
            js(f"Object.assign(__board, {{ allowed: {allowed}, portAllowed: {allowed} }}); await __board.ready(); {'__board.plug();' if allowed == 'true' else ''} 1")
            time.sleep(1.5)

        def pull(grip, to):
            x, y = js(f"(() => {{ const r = [...document.querySelectorAll('{grip}')].map((e) => e.getBoundingClientRect()).find((r) => r.width > r.height && r.height); return [r.left + r.width / 2, r.top + r.height / 2]; }})()")
            for kind, at in (('mousePressed', y), ('mouseMoved', (y + to) / 2), ('mouseMoved', to), ('mouseReleased', to)):
                chrome.send('Input.dispatchMouseEvent', {'type': kind, 'x': x, 'y': at, 'button': 'left', 'buttons': int(kind != 'mouseReleased'), 'clickCount': 1})
            time.sleep(.4)

        press = lambda of: js(f"document.getElementById('{of}').click(); 1")
        close = lambda: js("document.querySelectorAll('dialog[open]').forEach((d) => d.close()); 1")

        chrome.size(1160, 720, 1.5)
        begin('', 'false')
        shot('welcome')
        begin('beginner', 'true')
        shot('beginner', [[1, '#run', 0, .5, 0, 0], [2, '#board', .06, .06, 0, 0], [3, '#editor', .5, .04, 0, 0], [4, '#menu-button', 0, .5, 0, 0], [5, '#now-view', 0, .2, 0, 0]])
        press('run')
        until("document.getElementById('try').getClientRects().length > 0 && __board.runs")
        time.sleep(3)
        shot('running')

        begin('experienced', 'true')
        js(f"await __board.write('Thermometer/Thermometer.ino', {json.dumps(code(language))}); __board.folder = 'Thermometer'; __board.kind = 'own'; __board.every = 100; {VALUES}")
        press('open')
        time.sleep(.5)
        press('open-folder')
        until('__board.asks !== null', 10)
        js('await __board.asks(); 1')
        until("document.querySelector('#code textarea').value.includes('average')", 10)
        close()
        press('run')
        until('__board.runs')
        time.sleep(2)
        shot('experienced', [[1, '#bar-verify', .5, 1, -18, 2], [2, '#run', .5, 1, -18, 2], [3, '#bar-state', .5, 1, 0, 2], [4, '#rail', .5, .62, 0, 0], [5, '#editor', .6, .05, 0, 0], [6, '#log-box', .6, .2, 0, 0],
                             [7, '#talk-title', 1, .5, 20, 0], [8, '#bar-monitor', 0, .5, -8, 0], [9, '#bar-watch', 0, .5, -8, 8], [10, '#cursor', 0, .5, -14, 0]])
        press('graph')
        time.sleep(8)
        shot('plotter', around=['#talk'])
        press('graph')
        press('bar-watch')
        press('bar-monitor')
        pull('#dock-grip, #editor-grip', 300)
        until("document.querySelectorAll('#watch tbody tr').length > 3", 20)
        time.sleep(1.5)
        js("""__board.at = Object.fromEntries([...document.querySelectorAll('#watch tbody tr')].map((r) => [r.querySelector('th').innerText.trim().split(/\\s/)[0], r.cells[1].textContent]).filter(([n]) => ['temperature', 'average'].includes(n)).map(([n, v]) => [n, Number(v)])); 1""")
        at = js('__board.at')
        # times and warm are no floats: the other addresses are tried
        text = lambda: js("Object.fromEntries([...document.querySelectorAll('#watch tbody tr')].map((r) => [r.querySelector('th').innerText.trim().split(/\\s/)[0], r.cells[1].textContent]))")
        js("__board.value0 = __board.value; __board.value = (a) => a - 0x20000000; 1")
        time.sleep(1.5)
        at['times'] = int(text()['times'].replace(',', ''))
        near = [a for a in range(0, 64 * 1024, 4) if a not in at.values()]
        js("__board.asked = new Set(); __board.value = (a) => { __board.asked.add(a - 0x20000000); return 0; }; 1")
        time.sleep(1.5)
        asked = [a for a in js('[...__board.asked]') if a in near]
        for a in asked:
            js(f"__board.value = (a) => a - 0x20000000 === {a} ? 0x01010101 : 0; 1")
            time.sleep(1.5)
            if text()['warm'] == 'true':
                at['warm'] = a
                break
        js(f"{VALUES}; __board.at = {json.dumps(at)}; 1")
        press('watch-clear') if js("document.getElementById('watch-clear').getClientRects().length > 0") else None
        press('watch-more')
        js("document.getElementById('watch-clear').click(); 1")
        time.sleep(4)
        shot('table', around=['#watch'])
        press('watch-more')
        press('watch-graph')
        time.sleep(1)
        js("""document.querySelectorAll('#watch-legend button').forEach((b) => { const on = b.getAttribute('aria-pressed') === 'true', want = ['temperature', 'average', 'warm'].includes(b.innerText.trim().split(/\\s/)[0]); if (on !== want) b.click(); }); 1""")
        js("document.getElementById('watch-apart').getAttribute('aria-pressed') !== 'true' && document.getElementById('watch-apart').click(); 1")
        time.sleep(11)
        shot('graph', around=['#watch'])
        press('bar-watch')
        press('bar-monitor')
        pull('#dock-grip, #editor-grip', 560)

        text = code(language).replace("warm = average > 26;", "warm = average > 26")
        js(f"(() => {{ const c = document.querySelector('#code textarea'); c.focus(); c.setSelectionRange(0, c.value.length); document.execCommand('insertText', false, {json.dumps(text)}); const at = c.value.indexOf('times++'); c.setSelectionRange(at, at); return 1; }})()")
        time.sleep(6)
        js("(() => { const s = [...document.querySelectorAll('#code, #code *')].filter((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)); s.forEach((e) => { e.scrollTop = 1e6; }); return s.length; })()")
        time.sleep(.3)
        shot('mistake', around=['#editor'])
        js(f"(() => {{ const c = document.querySelector('#code textarea'); c.focus(); c.setSelectionRange(0, c.value.length); document.execCommand('insertText', false, {json.dumps(code(language))}); return 1; }})()")
        press('bar-ai')
        js(f"(() => {{ const q = document.getElementById('ai-question'); q.value = {json.dumps(SAY[language][3])}; q.dispatchEvent(new Event('input', {{ bubbles: true }})); return 1; }})()")
        time.sleep(.5)
        shot('ai', around=['#ai'])
        release = js("document.getElementById('release').innerText")
        print(language, release, at, chrome.events)
        return release
    finally:
        chrome.close()
        shutil.rmtree(profile, ignore_errors=True)


out.mkdir(parents=True, exist_ok=True)
if len(opt.languages) > 1:  # each in a process of its own, as cdp.py needs the files 3 and 4
    running = [subprocess.Popen([sys.executable, __file__, '--page', opt.page, language]) for language in opt.languages]
    raise SystemExit(max(p.wait() for p in running))
number = re.findall(r'\d+\.\d+\.\d+', shoot(opt.languages[0]))
(out / f'release.{opt.languages[0]}.txt').write_text(number[0] + '\n')
