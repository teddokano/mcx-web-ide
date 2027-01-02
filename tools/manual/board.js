// A board that is not there: put in before the page's own scripts. window.__board is for shoot.py
(() => {
  const b = window.__board = { name: 'FRDM-MCXA153', here: true, allowed: false, portAllowed: false, asks: null, kind: 'blink', every: 1000, runs: false, n: 0 };
  let out = null;
  const en = () => document.documentElement.lang.startsWith('en');
  const wave = (n, a, f, p) => a * Math.sin(n * f + p);
  const LINES = {
    own: () => b.line(),
    blink: (n) => (en() ? `Blink number ${n}` : `${n}回 点滅しました`),
    temp: (n) => (24 + (n > 25 ? 6.5 * (1 - Math.exp(-(n - 25) / 18)) : 0) + wave(n, .06, 1.7, 0)).toFixed(2),
    tilt: (n) => `x:${(wave(n, .55, .09, 0) + wave(n, .02, 2.1, 1)).toFixed(2)},y:${(wave(n, .4, .055, 1) + wave(n, .02, 1.3, 2)).toFixed(2)},z:${(.86 + wave(n, .12, .09, 2)).toFixed(2)}`,
    color: (n) => (n === 1 ? (en() ? 'Please send r, g, b or 0' : 'r、g、b、0のどれかを送ってください') : null),
    none: () => null,
  };
  const device = () => ({ vendorId: 0x1fc9, productName: `MCU-LINK ${b.name}`, serialNumber: `SIM-${b.name}`, opened: false });
  const usb = Object.assign(new EventTarget(), {
    getDevices: async () => (b.here && b.allowed ? [device()] : []),
    requestDevice: () => new Promise((yes) => { b.asks = () => { b.allowed = true; b.asks = null; yes(device()); }; }),
  });
  const port = Object.assign(new EventTarget(), {
    getInfo: () => ({ usbVendorId: 0x1fc9, usbProductId: 0x143 }), readable: null, writable: null,
    async open() { this.readable = new ReadableStream({ start(c) { out = c; }, cancel() { out = null; } }); this.writable = new WritableStream(); },
    async close() { this.readable = this.writable = null; out = null; },
    async setSignals() {}, async getSignals() { return {}; },
  });
  const serial = Object.assign(new EventTarget(), {
    getPorts: async () => (b.here && b.portAllowed ? [port] : []),
    requestPort: () => new Promise((yes) => { b.asks = () => { b.portAllowed = true; b.asks = null; yes(port); }; }),
  });
  Object.defineProperty(navigator, 'usb', { configurable: true, value: usb });
  Object.defineProperty(navigator, 'serial', { configurable: true, value: serial });
  const beat = () => { if (b.runs) { const t = LINES[b.kind](++b.n); if (t !== null) out?.enqueue(new TextEncoder().encode(`${t}\r\n`)); } setTimeout(beat, b.every); };
  beat();
  if (navigator.clipboard) navigator.clipboard.writeText = async (t) => { window.__copied = t; };
  // Folders: those of the browser's own storage, in place of the computer's
  b.folder = 'Arduino';
  const dir = async (path) => { let d = await navigator.storage.getDirectory(); for (const p of path.split('/').filter(Boolean)) d = await d.getDirectoryHandle(p, { create: true }); return d; };
  b.dir = dir;
  window.showDirectoryPicker = () => new Promise((yes) => { b.asks = async () => { b.asks = null; yes(await dir(b.folder)); }; });
  b.write = async (path, text) => { const parts = path.split('/'); const f = await (await dir(parts.slice(0, -1).join('/'))).getFileHandle(parts.at(-1), { create: true }); const w = await f.createWritable(); await w.write(text); await w.close(); return 1; };
  b.read = async (path) => { const parts = path.split('/'); return (await (await (await dir(parts.slice(0, -1).join('/'))).getFileHandle(parts.at(-1))).getFile()).text(); };
  b.list = async (path) => { const all = []; for await (const [n, h] of (await dir(path)).entries()) all.push(n + (h.kind === 'directory' ? '/' : '')); return all.sort(); };
  const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const flash = new Uint8Array(0x200000).fill(255);
  b.ready = async () => {
    const base = document.baseURI;
    const source = await (await fetch(new URL('flash.js', base))).text();
    const { Client } = await import(new URL(/import\('([^']+wasm\/index\.js)'\)/.exec(source)[1], base));
    const { BOARDS } = await import(new URL('boards.js', base));
    const board = () => Object.values(BOARDS).find((x) => x.name === b.name);
    const core = {
      async readMemory32(a, k) {
        const { die } = board();
        if (die && a === die.address) return new Uint32Array([die.mask ? die.value << die.shift : die.value << 8]);
        if (a >= 0x20000000 && a < 0x40000000) { // the RAM: value(address) says what is there
          await wait(2);
          return Uint32Array.from({ length: k }, (_, i) => b.value?.(a + i * 4) ?? 0);
        }
        if (a >= 0x40000000) return new Uint32Array([12 << 24 | 8, 0, 1 << 19]);
        await wait(12);
        return new Uint32Array(flash.slice(a, a + k * 4).buffer);
      },
      async resetAndHalt() { b.runs = false; }, async run() { b.n = 0; b.runs = true; },
      async writeMemory32() { out?.enqueue(new Uint8Array(1)); },
    };
    const session = {
      core: () => core, async boot() { b.n = 0; b.runs = true; },
      async flash({ image }, tell) {
        b.runs = false;
        for (const [operation, ms] of [['Erase', 300], ['Program', 1300]]) {
          tell({ AddProgressBar: { operation, total: 10 } });
          for (let i = 0; i < 10; i++) { await wait(ms / 10); tell({ Progress: { operation, size: 1 } }); }
        }
        const v = new DataView(image.buffer, image.byteOffset);
        for (let i = 0; i < v.getUint16(44, true); i++) { const at = v.getUint32(28, true) + i * v.getUint16(42, true); const [t, o, , a, s] = [0, 4, 8, 12, 16].map((k) => v.getUint32(at + k, true)); if (t === 1 && s) flash.set(image.subarray(o, o + s), a); }
        return {};
      },
    };
    Client.connect = async () => ({ listProbes: async () => { await wait(400); return [{ serial_number: `SIM-${b.name}` }]; }, loadChipFamily: async () => {}, attach: async () => session, close() {} });
  };
  b.plug = () => { b.here = true; usb.dispatchEvent(Object.assign(new Event('connect'), { device: device() })); };
  b.pull = () => { b.here = false; b.runs = false; usb.dispatchEvent(Object.assign(new Event('disconnect'), { device: device() })); };
})();
