// When a program has stopped for good: the core then says why, as "error: ..." on a line of its own, again and again
// every 2.4 seconds, and blinks the red LED (panic() in its mcu.cpp). What that means, and the address in the program
// where it has happened. builder.js finds the line for that. notes/BEGINNER_UI.md

const HARD = /^error: HardFault(?:: (.+?))?(?: to 0x[0-9A-F]{8})?(?: at PC (0x[0-9A-F]{8}))?(?: in an interrupt)?(?: \((?:CFSR [^)]*|the core locked up and reset)\))?$/;
const KINDS = [
  [/^stack overflow/, 'stack'],
  [/^bad memory|^unaligned/, 'memory'],
  [/^jump to|^call through|^undefined instruction|^stack corruption|^bad exception return|^vector table/, 'jump'],
  [/^division by zero/, 'zero'],
];
const OTHERS = [
  [/^error @ new\b/, 'heap'],
  [/no such pin|unsupported (?:analog|PWM) pin|pin has no PWM|not supported on this port/, 'pin'],
];
const kindOf = (kinds, text, other) => kinds.find(([pattern]) => pattern.test(text))?.[1] ?? other;

/** A sketch may send such a line itself. The core does it at this pace, in milliseconds, and sends nothing in between */
const PACE = [1500, 3600];

export class Stops {
  #rest = '';
  #last = null;
  /** @type {{ message: string, kind: string, address: number | null, about: boolean } | null} about: it has happened a little before that address */
  found = null;

  clear() { this.#rest = ''; this.#last = null; this.found = null; }

  /** @returns {boolean} whether this has said that the program has stopped, which was not known before */
  feed(text, now = performance.now()) {
    if (this.found) return false;
    const lines = (this.#rest + text).split(/\r?\n/);
    this.#rest = lines.pop().slice(-1000);
    for (const line of lines) if (line && (this.found = this.#read(line, now))) return true;
    return false;
  }

  #read(line, at) {
    const hard = HARD.exec(line);
    if (hard) {
      const [, reason = '', address] = hard;
      // After a jump the address is where it has led, which says nothing of where it came from
      const led = /^jump to|^call through/.test(reason);
      return { message: line.slice(7), kind: kindOf(KINDS, reason, 'unknown'), address: address && !led ? Number(address) : null, about: reason.includes('somewhat after') };
    }
    const before = this.#last;
    this.#last = line.startsWith('error: ') ? { line, at } : null;
    if (!this.#last || before?.line !== line || at - before.at < PACE[0] || at - before.at > PACE[1]) return null;
    const message = line.slice(7);
    return { message, kind: kindOf(OTHERS, message, 'core'), address: null, about: false };
  }
}
