// What the board has sent, line by line with the time at which each has come, to be saved as a file: as a table of the
// numbers for a spreadsheet, or as it came. The monitor and the plotter keep less: what is shown there has to be fast
import { say } from './lang.js';
import { parseLine } from './plotter.js';

const MOST = 20_000_000; // characters kept: some days of two numbers each second
const COLUMNS = 100;

const two = (n, digits = 2) => String(n).padStart(digits, '0');
const clock = (d) => `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${two(d.getMilliseconds(), 3)}`;
const day = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const cell = (text) => (/[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);

export class Record {
  #lines = []; // { at, text, part: its start may be missing }
  #open = null; // the one that has not ended yet
  #part = true;
  #size = 0;
  /** Whether the oldest are gone */
  cut = false;

  /** Before the text of a new connection, or of a program that begins anew: what was there ends here */
  begin() { this.#end(); this.#part = true; }

  clear() {
    this.#lines = [];
    this.#open = null;
    this.#part = true;
    this.#size = 0;
    this.cut = false;
  }

  #end() {
    if (this.#open) this.#lines.push(this.#open);
    this.#open = null;
  }

  feed(text, at = Date.now()) {
    text.replaceAll('\r\n', '\n').replaceAll('\r', '').split('\n').forEach((piece, i) => {
      if (i) {
        this.#open ??= { at, text: '', part: this.#part };
        this.#end();
        this.#part = false;
      }
      if (piece) (this.#open ??= { at, text: '', part: this.#part }).text += piece;
    });
    this.#size += text.length;
    if (this.#size <= MOST * 1.1) return;
    let gone = 0;
    while (this.#size > MOST && gone < this.#lines.length) this.#size -= this.#lines[gone++].text.length + 1;
    this.#lines.splice(0, gone);
    this.cut = true;
  }

  get #all() { return this.#open ? [...this.#lines, this.#open] : this.#lines; }
  get count() { return this.#lines.length + (this.#open ? 1 : 0); }

  /** As the plotter takes them: a line whose start or end may be missing would give a wrong number */
  #numbers() { return this.#lines.flatMap(({ at, text, part }) => { const values = part ? null : parseLine(text); return values ? [{ at, values }] : []; }); }
  get rows() { return this.#numbers().length; }

  text({ times = false } = {}) { return this.#all.map(({ at, text }) => `${times ? `${clock(new Date(at))}  ` : ''}${text}\n`).join(''); }

  /** When, the seconds since the first row, and a column for each name. With the mark by which Excel knows UTF-8 */
  table() {
    const rows = this.#numbers();
    const names = new Map();
    const placed = rows.map(({ at, values }) => {
      const row = [];
      values.forEach(([name, value], i) => {
        const called = name ?? say('plot.value', { n: i + 1 });
        if (!names.has(called) && names.size < COLUMNS) names.set(called, names.size);
        if (names.has(called)) row[names.get(called)] = value;
      });
      return { at, row };
    });
    const line = (cells) => `${cells.join(',')}\r\n`;
    return `\ufeff${line([say('record.time'), say('record.seconds'), ...names.keys()].map(cell))}${placed.map(({ at, row }) => {
      const d = new Date(at);
      return line([`${day(d)} ${clock(d)}`, ((at - placed[0].at) / 1000).toFixed(3), ...Array.from({ length: names.size }, (_, i) => row[i] ?? '')]);
    }).join('')}`;
  }

  /** For the name of a file: when the first of it has come */
  get since() {
    const first = this.#all[0];
    const d = new Date(first?.at ?? Date.now());
    return `${day(d)}-${clock(d).slice(0, 8)}`.replaceAll(/[-:]/g, (c, i) => (i === 10 ? '-' : ''));
  }
}

/** Gives it to the browser to save, as a download @param {string | Blob} text */
export function download(name, text, type) {
  const address = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement('a'), { href: address, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(address), 60_000);
}
