// A sketch's folder on another computer of the same network, where desk.py shows it. What is made here looks like the
// folders that the browser itself gives (FileSystemDirectoryHandle), so that all that works with those works with it:
// agent.js, cli.js, files.js. notes/REMOTE.md
import { pause } from './clock.js';
import { say } from './lang.js';
import { browser } from './report.js';

const PORT = 8160;
const ROUNDS = 300_000; // as in desk.py
const PATIENCE = 15_000; // ms for an answer
const HOLD = 40_000; // and for one that comes when something has changed

const bytes = (text) => new TextEncoder().encode(text);
const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (text) => Uint8Array.from(text.match(/../g) ?? [], (b) => parseInt(b, 16));

/** As the browser would throw it. told: the message is for the person */
const trouble = (name, message, told = false) => Object.assign(new DOMException(message, name), { told });

/** Only to computers of one's own network: what is typed here is no address on the internet */
function placeOf(address) {
  const [, host, port] = /^(?:http:\/\/)?([\w.-]+?)(?::(\d{1,5}))?\/?$/.exec(address.trim()) ?? [];
  const own = /^(?:localhost|[\w-]+\.local|127(?:\.\d{1,3}){3}|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|169\.254(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})$/i;
  if (!own.test(host ?? '')) throw trouble('SyntaxError', say('desk.wrongAddress'), true);
  return { url: `http://${host}:${port ?? PORT}/`, address: host + (port && Number(port) !== PORT ? `:${port}` : '') };
}

class Desk {
  #n = 0;
  #page = hex(crypto.getRandomValues(new Uint8Array(12)));
  #late = 0; // ms by which the clock there is behind

  constructor({ url, address, key, name = '', platform = '' }) { Object.assign(this, { url, address, key, name, platform }); }

  static async send(url, body, patience, signal) {
    try {
      return await fetch(url, {
        method: 'POST', body, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
        signal: AbortSignal.any([AbortSignal.timeout(patience), ...(signal ? [signal] : [])]),
        ...(/\.local:/.test(url) ? { targetAddressSpace: 'local' } : {}), // of a name the browser does not know beforehand where it leads
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      const may = await navigator.permissions.query({ name: 'local-network' }).then((p) => p.state, () => 'unknown');
      throw trouble('NetworkError', say(may === 'denied' ? 'desk.forbidden' : 'desk.notReached', { address: url.slice(7, -1) }), true);
    }
  }

  static async meet(address, code) {
    const place = placeOf(address);
    const answer = await Desk.send(place.url, 'hello', 60_000); // the browser may ask the person first
    const { salt } = await answer.json().catch(() => ({}));
    if (!salt) throw trouble('NetworkError', say('desk.notReached', { address: place.address }), true);
    const from = await crypto.subtle.importKey('raw', bytes(code.toUpperCase().replace(/[^A-Z0-9]/g, '')), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(salt), iterations: ROUNDS }, from, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign', 'verify']);
    const desk = new Desk({ ...place, key });
    await desk.open();
    return desk;
  }

  /** From now on it is this page that the desk listens to */
  async open() {
    const { name, platform, now } = await this.ask('open', { browser: await browser() });
    this.#late = Date.now() - now;
    Object.assign(this, { name, platform });
  }

  async ask(op, more = {}, { patience = PATIENCE, signal } = {}) {
    const n = ++this.#n;
    const text = JSON.stringify({ ...more, op, n, page: this.#page });
    const mark = hex(await crypto.subtle.sign('HMAC', this.key, bytes(`ask${text}`)));
    const response = await Desk.send(this.url, `${mark}\n${text}`, patience, signal);
    if (response.status === 403) throw trouble('SecurityError', say('desk.refused'), true);
    const given = await response.text();
    const at = given.indexOf('\n');
    const answer = given.slice(at + 1);
    if (!await crypto.subtle.verify('HMAC', this.key, unhex(given.slice(0, Math.max(at, 0))), bytes(`answer${answer}`))) throw trouble('SecurityError', say('desk.refused'), true);
    const { error, ...rest } = JSON.parse(answer);
    if (rest.n !== n || rest.page !== this.#page) throw trouble('SecurityError', say('desk.refused'), true); // an answer to something else
    if (error?.[0] === 'SecurityError') throw trouble(error[0], say('desk.taken'), true);
    if (error) throw trouble(...error);
    return rest;
  }

  here(time) { return time + this.#late; }
}

class Handle {
  constructor(desk, path, kind) { Object.assign(this, { desk, path, kind }); }
  get name() { return this.path.at(-1) ?? this.desk.name; }
}

class RemoteFile extends Handle {
  constructor(desk, path) { super(desk, path, 'file'); }

  async getFile() {
    const { data, at } = await this.desk.ask('read', { path: this.path });
    return new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], this.name, { lastModified: this.desk.here(at) });
  }

  async createWritable() {
    const parts = [];
    return {
      write: async (data) => { parts.push(data); },
      abort: async () => {},
      close: async () => {
        const all = new Uint8Array(await new Blob(parts).arrayBuffer());
        let letters = '';
        for (let i = 0; i < all.length; i += 0x8000) letters += String.fromCharCode(...all.subarray(i, i + 0x8000));
        await this.desk.ask('write', { path: this.path, data: btoa(letters) });
      },
    };
  }
}

class RemoteFolder extends Handle {
  constructor(desk, path = []) { super(desk, path, 'directory'); }

  /** What agent.js asks of a folder that is elsewhere */
  get address() { return this.desk.address; }
  get platform() { return this.desk.platform; }
  get kept() { const { url, address, key, name, platform } = this.desk; return { desk: { url, address, key, name, platform } }; } // it can be stored; the key cannot be read out
  observer(tells) { return new RemoteObserver(tells); }

  /** After a reload: the key is still there, but the desk has to hear that it is this page now */
  async queryPermission() { return this.desk.open().then(() => 'granted', () => 'prompt'); }
  async requestPermission() { await this.desk.open(); return 'granted'; }

  async getDirectoryHandle(name, { create = false } = {}) {
    await this.desk.ask('have', { path: [...this.path, name], kind: 'directory', create });
    return new RemoteFolder(this.desk, [...this.path, name]);
  }
  async getFileHandle(name, { create = false } = {}) {
    await this.desk.ask('have', { path: [...this.path, name], kind: 'file', create });
    return new RemoteFile(this.desk, [...this.path, name]);
  }
  async removeEntry(name, { recursive = false } = {}) { await this.desk.ask('remove', { path: [...this.path, name], recursive }); }

  async * entries() {
    const { entries } = await this.desk.ask('list', { path: this.path });
    for (const [name, kind] of entries) yield [name, new (kind === 'directory' ? RemoteFolder : RemoteFile)(this.desk, [...this.path, name])];
  }
  async * keys() { for await (const [name] of this.entries()) yield name; }
  async * values() { for await (const [, handle] of this.entries()) yield handle; }
  [Symbol.asyncIterator]() { return this.entries(); }
}

/** As FileSystemObserver. When the other computer is away for a while, it goes on by itself once that is back */
class RemoteObserver {
  #tells;
  #over = new AbortController();
  constructor(tells) { this.#tells = tells; }

  async observe(folder) { this.#go(folder.desk); }
  disconnect() { this.#over.abort(); }

  async #go(desk) {
    const { signal } = this.#over;
    const look = () => this.#tells([{ type: 'unknown', relativePathComponents: [] }], this);
    let since = null;
    let away = false;
    while (!signal.aborted) {
      try {
        const { number, paths } = await desk.ask('watch', { since }, { patience: HOLD, signal });
        if (signal.aborted) return;
        if (away || since !== null && paths === null) look();
        else if (paths?.length) this.#tells(paths.map((relativePathComponents) => ({ type: 'modified', relativePathComponents })), this);
        since = number;
        away = false;
      } catch (error) {
        if (signal.aborted) return;
        const over = error.name === 'SecurityError'; // another code, or another page
        if (over || !away) look(); // reading it then fails too, and that is told
        if (over) return;
        away = true;
        since = null;
        await pause(2000);
      }
    }
  }
}

/** @param {string} address as desk.py shows it @returns {Promise<RemoteFolder>} @throws in words */
export const folderAt = async (address, code) => new RemoteFolder(await Desk.meet(address, code));

/** Of what has been stored: a folder of the browser's own, or the way to one elsewhere */
export const folderOf = (kept) => (kept?.desk ? new RemoteFolder(new Desk(kept.desk)) : kept);
