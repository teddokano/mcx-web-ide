// Reads the variables of the sketch while it runs: the chip is not stopped for it. While this is at it, nothing else
// can use the board's USB (not its serial port, which is another one). notes/WATCH.md
import { awake, pause } from './clock.js';
import { attach, connect, flashParts } from './flash.js';
import { numberOf, pointsTo, show } from './variables.js';

const USUAL = 100; // ms between two readings of a variable
const QUICK = 20; // of one that changes all the time
const NEAR = 64; // bytes between two that are read in one go: that is faster than to ask twice
const MOST = 1024;

async function bytesAt(core, address, size) {
  const from = address & ~3; // it reads whole words
  const words = await core.readMemory32(from, Math.ceil((address - from + size) / 4));
  return new Uint8Array(words.buffer, words.byteOffset, words.byteLength).slice(address - from, address - from + size);
}

/** @returns {{ from: number, size: number, items: object[] }[]} */
function together(variables) {
  const parts = [];
  for (const v of [...variables].sort((a, b) => a.address - b.address)) {
    const last = parts.at(-1);
    const end = v.address + v.size;
    if (last && v.address <= last.from + last.size + NEAR && end - last.from <= MOST) { last.size = Math.max(last.size, end - last.from); last.items.push(v); }
    else parts.push({ from: v.address, size: v.size, items: [v] });
  }
  return parts;
}

export class Watcher {
  #client = null;
  #going = Promise.resolve();
  #on = true;

  /**
   * @param {{ board: object, serial: string, elf: Uint8Array }} job elf: what has to be on the board. Not the .bin: that has zeros where nothing is written
   * @returns {Promise<boolean>} false: something else is on the board
   */
  async open({ board, serial, elf }) {
    return awake(async () => {
      for (let left = board.tries ?? 1; ; left--) {
        try {
          this.#client = await connect();
          this.core = (await attach(this.#client, serial, board)).core(0);
          for (const { address, bytes } of flashParts(elf)) {
            for (let at = 0; at < bytes.length; at += 4096) {
              const want = bytes.subarray(at, at + 4096);
              const got = await bytesAt(this.core, address + at, want.length);
              if (want.some((byte, i) => byte !== got[i])) { await this.close(); return false; }
            }
          }
          return true;
        } catch (error) {
          this.#client?.close();
          this.#client = null;
          if (left <= 1 || !this.#on) throw error;
        }
      }
    });
  }

  /**
   * @param {{ wanted: () => { variables: object[], quick: object[], even: object[] }, places: [number, number][], onValues: (seen: Map<object, Seen>) => void, onRead: (v: object, time: number, bytes: Uint8Array) => void, onEnd: (error: Error) => void }} job
   *   wanted: asked before each round: only those that somebody can see, with an address; quick: as often as it goes; even: often and regularly, for a graph; places: where others may point to
   * @typedef {{ text: string, least: number | null, most: number | null, rate: number, longest: number }} Seen least, most: of all that has been read; rate: times a second; longest: ms between two readings, of the last 2 s
   */
  start({ wanted, places, onValues, onRead, onEnd }) {
    const allowed = (at, size) => places.some(([from, to]) => at >= from && at < to && size <= to - at);
    const known = new Map();
    let told = 0;
    const round = async () => {
      const { variables, quick, even } = wanted();
      const now = performance.now();
      for (const [v, k] of known) if (!variables.includes(v)) { k.next = 0; k.times = []; } // as soon as it is wanted again
      const due = [];
      let next = now + USUAL;
      for (const v of variables) {
        let k = known.get(v);
        if (!k) known.set(v, k = { next: 0, every: USUAL, changing: 0, bytes: null, text: '', least: null, most: null, times: [] });
        if (quick.includes(v) || k.next <= now + 2) due.push(v); else next = Math.min(next, k.next);
      }
      for (const { from, size, items } of together(due)) {
        if (!this.#on) return;
        const all = await bytesAt(this.core, from, size);
        const at = performance.now();
        for (const v of items) {
          const k = known.get(v);
          const bytes = all.slice(v.address - from, v.address - from + v.size);
          const others = new Map();
          for (const [place, n] of pointsTo(v.shape, bytes)) if (allowed(place, n)) others.set(place, await bytesAt(this.core, place, n));
          const changed = k.bytes !== null && (others.size ? null : bytes.some((byte, i) => byte !== k.bytes[i]));
          if (changed !== false || !k.text) k.text = show(v.shape, bytes, (place) => others.get(place) ?? null);
          k.bytes = bytes;
          const number = numberOf(v.shape, bytes);
          if (number !== null) { k.least = k.least === null || number < k.least ? number : k.least; k.most = k.most === null || number > k.most ? number : k.most; }
          // Faster for one that is another at most times, until it is the same at some of them
          k.changing += ((changed ? 1 : 0) - k.changing) * 0.2;
          if (k.changing > 0.5) k.every = Math.max(QUICK, k.every / 2); else if (k.changing < 0.2) k.every = Math.min(USUAL, k.every * 2);
          onRead(v, at, bytes);
          const every = even.includes(v) ? QUICK : k.every;
          k.next = Math.min(Math.max(k.next + every, at), at + every); // not several at once after a wait, and no long wait after many at once
          next = Math.min(next, k.next);
          k.times.push(at);
          while (k.times[0] < at - 2000) k.times.shift();
        }
      }
      const after = performance.now();
      if (after - told >= USUAL - 5) {
        told = after;
        const rate = ({ times }) => (times.length > 1 ? (times.length - 1) * 1000 / (times.at(-1) - times[0]) : 0);
        if (this.#on) onValues(new Map(variables.filter((v) => known.get(v).text).map((v) => { const k = known.get(v); return [v, { text: k.text, least: k.least, most: k.most, rate: rate(k), longest: k.times.reduce((most, time, i) => Math.max(most, i ? time - k.times[i - 1] : 0), 0) }]; })));
      }
      if (!quick.length) await pause(Math.max(1, Math.min(next, told + USUAL) - performance.now()));
    };
    this.forget = () => { for (const k of known.values()) k.least = k.most = null; };
    this.#going = (async () => { while (this.#on) await round(); })()
      .catch((error) => { if (!this.#on) return; this.#on = false; this.#client?.close(); this.#client = null; onEnd(error); });
  }

  /** The board can be used for something else after this. The sketch goes on */
  async close() {
    this.#on = false;
    await this.#going;
    this.#client?.close();
    this.#client = null;
  }
}
