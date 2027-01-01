// The serial monitor, over WebSerial
import { USUAL_BOARD } from './boards.js';
import { pause } from './clock.js';
import { say } from './lang.js';

const NXP = 0x1fc9;

// "board" is here any name for one that is plugged in: main.js has its serial number in it too.
// A port does not tell which board it is of. So what the user has chosen for each board is kept; the browser
// gives the ports it has been allowed after a reload too, and then only the board of the last one is known,
// until one has been written to: see Search
const LAST = 'mcx-web-ide.port';
const chosen = new Map();
const doubted = new Set();

const allowed = async () => (await navigator.serial?.getPorts() ?? []).filter((p) => p.getInfo().usbVendorId === NXP);

/** Whether there is one that may be that of a board which has none yet */
export const someLeft = async () => (await allowed()).some((p) => ![...chosen.values()].includes(p));

/** How many there are, of boards that are plugged in */
export const portsHere = async () => (await allowed()).length;

/** The port that can be opened for this board without asking, or null */
export async function portFor(board) {
  const ports = await allowed();
  if (board === undefined) return ports.length === 1 ? ports[0] : null; // web/classic.html
  if (doubted.has(board)) return null;
  if (ports.includes(chosen.get(board))) return chosen.get(board);
  return ports.length === 1 && (localStorage.getItem(LAST) ?? USUAL_BOARD) === board && ![...chosen.values()].includes(ports[0]) ? ports[0] : null;
}

export function keepPort(board, port) {
  for (const [other, its] of chosen) if (its === port) chosen.delete(other);
  chosen.set(board, port);
  doubted.delete(board);
  try { localStorage.setItem(LAST, board); } catch { /* only for the next time */ }
}

/** It is that board's after all, as it has been before allow() */
export function givePortBack({ port, of }) { if (of !== null && !chosen.has(of)) chosen.set(of, port); }

/** It was not that of the board, it seems */
export function forgetPort(board) {
  chosen.delete(board);
  doubted.add(board);
}

/** One port, open: what it says goes to onText until it is closed or gone */
class Line {
  #port;
  #reader = null;
  #open = true;
  #finished;

  constructor(port, onText, onEnd) {
    this.#port = port;
    this.onText = onText;
    this.onEnd = onEnd;
    this.#finished = this.#read();
  }

  static async open(port, baudRate, onText, onEnd) {
    await port.open({ baudRate });
    return new Line(port, onText, onEnd);
  }

  get port() { return this.#port; }

  async #read() {
    const port = this.#port;
    const decoder = new TextDecoder();
    let error = null;
    // A framing error or an overrun ends the stream but not the port: go on with the next one
    let last = null;
    while (port.readable && port.readable !== last && this.#open) {
      last = port.readable;
      this.#reader = last.getReader();
      try {
        for (;;) {
          const { value, done } = await this.#reader.read();
          if (done) break;
          this.onText(decoder.decode(value, { stream: true }));
        }
      } catch (e) {
        error = e;
      } finally {
        this.#reader.releaseLock();
      }
    }
    const lost = this.#open; // not closed by close()
    this.#open = false;
    await port.close().catch(() => {});
    this.onEnd?.(lost ? error : null);
  }

  async send(text) {
    const writer = this.#port.writable.getWriter();
    try {
      await writer.write(new TextEncoder().encode(text));
    } finally {
      writer.releaseLock();
    }
  }

  async close() {
    this.#open = false;
    await this.#reader?.cancel().catch(() => {});
    await this.#finished;
  }
}

/**
 * Finds out which port is that of the board that is being written to: while that goes on it is silent, and
 * once the program has started it is not. It listens on those that are allowed and not known to be another board's
 */
class Search {
  #lines = new Map(); // -> what each has said: [when, text]
  #quiet = null; // from when on the board cannot say anything
  #start = null; // when it was about to start
  busy = false; // whether some other program has one of them

  static async begin(baudRate) {
    const search = new Search();
    await Promise.all((await allowed()).filter((p) => ![...chosen.values()].includes(p)).map(async (port) => {
      const said = [];
      const line = await Line.open(port, baudRate, (text) => { if (text) said.push([performance.now(), text]); }, () => search.#lines.delete(line)).catch(() => null);
      if (line) search.#lines.set(line, said);
      else search.busy = true;
    }));
    return search;
  }

  /** The board has been stopped: what is still on its way from before comes within a moment */
  stopped() { this.#quiet ??= performance.now() + 200; }
  /** It is still stopped; the last time before it starts counts */
  still() { this.#start = performance.now(); }
  /** It is written once more, from the beginning */
  again() { this.#quiet = null; this.#start = null; }

  get any() { return this.#lines.size > 0; }

  /** @returns {Promise<{ line: Line, text: string } | null>} the one, still open, and what it has said since the start; the others are closed */
  async result(patience) {
    const until = performance.now() + patience;
    const isIt = (said) => said.length > 0 && said.at(-1)[0] > this.#start && !said.some(([when]) => when > this.#quiet && when <= this.#start);
    let found = [];
    while (this.#quiet !== null && this.#start > this.#quiet && this.#lines.size && performance.now() < until) {
      const before = found.length;
      found = [...this.#lines].filter(([, said]) => isIt(said));
      if (before) break; // one more look, for another that has begun as well
      await pause(150);
    }
    const [line, said] = found.length === 1 ? found[0] : [null, []];
    if (line) this.#lines.delete(line);
    await this.stop();
    return line && { line, text: said.filter(([when]) => when > this.#start).map(([, text]) => text).join('') };
  }

  /** The one that the characters of nudge() in flash.js have come from, as in result() */
  async nudged() {
    const zeros = ([, said]) => said.reduce((n, [, text]) => n + text.split('\0').length - 1, 0) > 1;
    let found = [];
    for (let i = 0; i < 6; i++) {
      const before = found.length;
      await pause(100);
      found = [...this.#lines].filter(zeros);
      if (before) break;
    }
    const [line, said] = found.length === 1 ? found[0] : [null, []];
    if (line) this.#lines.delete(line);
    await this.stop();
    return line && { line, text: said.map(([, text]) => text).join('').replaceAll('\0', '') };
  }

  async stop() {
    const lines = [...this.#lines.keys()];
    this.#lines.clear();
    await Promise.all(lines.map((line) => line.close()));
  }
}

export class SerialMonitor {
  #line = null;
  #onText;
  #onClose;

  constructor({ onText, onClose }) {
    this.#onText = onText;
    this.#onClose = onClose;
  }

  get connected() { return this.#line !== null; }

  /**
   * Call it from a click: the browser may show its list of ports
   * @param {{ ask?: boolean, board?: string }} [of] ask: in any case; board: a name for it
   */
  async open(baudRate, { ask = false, board } = {}) {
    if (!('serial' in navigator)) throw new Error(say('talk.noSerial'));
    const port = (ask ? null : await portFor(board)) ?? await navigator.serial.requestPort({ filters: [{ usbVendorId: NXP }] });
    if (board !== undefined) keepPort(board, port);
    this.#use(await Line.open(port, baudRate, this.#onText));
  }

  #use(line) {
    this.#line = line;
    line.onText = this.#onText;
    line.onEnd = (error) => {
      if (this.#line === line) this.#line = null;
      this.#onClose(error);
    };
  }

  /** @returns {Promise<Search | null>} null: there is no port to listen on */
  async search(baudRate) {
    const search = await Search.begin(baudRate);
    return search.any ? search : null;
  }

  /**
   * Finds the port of a board that is not being written to
   * @param {(listen: (rate: number) => Promise<boolean>) => Promise<boolean>} nudge as in flash.js
   * @returns {Promise<{ found: { line: Line, text: string } | null, rate: number, sent: boolean, busy: boolean }>}
   */
  async find(nudge) {
    let search = null;
    let rate = 0;
    try {
      const sent = await nudge(async (r) => { rate = r; search = await Search.begin(r); return search.any; });
      return { found: sent ? await search.nudged() : null, rate, sent, busy: search?.busy ?? false };
    } finally {
      await search?.stop();
    }
  }

  /** The browser shows its list of ports: call it from a click. @returns {{ port, of }} the one that has been chosen, and the board it has been taken for up to now */
  async allow() {
    const port = await navigator.serial.requestPort({ filters: [{ usbVendorId: NXP }] });
    const of = [...chosen].find(([, its]) => its === port)?.[0] ?? null;
    chosen.delete(of); // it is asked anew
    return { port, of };
  }

  /** Goes on with what a search has found, for this board */
  take({ line, text }, board) {
    keepPort(board, line.port);
    this.#use(line);
    this.#onText(text);
  }

  send(text) { return this.#line.send(text); }

  async close() {
    const line = this.#line;
    this.#line = null;
    await line?.close();
  }
}
