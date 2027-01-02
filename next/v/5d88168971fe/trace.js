// The graph of variables, as they are read while the sketch runs: over time, the newest at the right edge.
// Unlike the plotter of the serial monitor, whose points are lines of text. notes/WATCH.md
import { say } from './lang.js';
import { SERIES, colours, ticks } from './plotter.js';

const STRIP = 42; // dots: no strip is lower; beyond that the graph is scrolled
const KEPT = 300e3; // ms: as much as can be chosen to be shown
const GAP = 600; // ms: after as long a silence, as while it is written to the board, the line begins anew

/** The first at or after that time */
function from(times, time) {
  let [low, high] = [0, times.length];
  while (low < high) { const middle = (low + high) >> 1; if (times[middle] < time) low = middle + 1; else high = middle; }
  return low;
}

export class Trace {
  #canvas;
  #tip;
  #all = new Map(); // by name: { times, values }
  #lines = []; // those to draw: { name, label, slot, binary }
  #span = 10e3;
  #apart = false;
  #paused = null; // { all, now } as it was then
  #on = false;
  #timer = null;
  #pointer = null;
  #colours = colours();

  constructor({ canvas, tip }) {
    this.#canvas = canvas;
    this.#tip = tip;
    new ResizeObserver(() => this.#soon(0)).observe(canvas);
    canvas.parentElement.onscroll = () => this.#soon(0);
    canvas.onpointermove = (e) => { this.#pointer = e.offsetX; this.#soon(0); };
    canvas.onpointerleave = () => { this.#pointer = null; this.#soon(0); };
  }

  /** Each colour twice: the second time the line is hollow, which stays as it is while the line moves, unlike dashes */
  static most = SERIES * 2;
  /** What stands for the line, next to its name */
  key(slot) {
    const key = document.createElement('i');
    key.style.color = this.#colours.series[slot % SERIES];
    key.classList.toggle('hollow', slot >= SERIES);
    return key;
  }
  repaint() { this.#colours = colours(); this.#soon(0); }

  /** Whether it can be seen: it is only drawn then */
  set on(on) { this.#on = on; clearTimeout(this.#timer); this.#timer = null; if (on) this.#soon(0); }
  set span(seconds) { this.#span = seconds * 1000; this.#soon(0); }
  /** Whether each has a scale and a strip of its own */
  set apart(on) { this.#apart = on; this.#soon(0); }
  set lines(lines) { this.#lines = lines; this.#soon(0); }

  get paused() { return this.#paused !== null; }
  set paused(on) {
    this.#paused = on ? { now: performance.now(), all: new Map([...this.#all].map(([name, { times, values }]) => [name, { times: [...times], values: [...values] }])) } : null;
    this.#soon(0);
  }

  clear() { this.#all.clear(); this.#paused = null; this.#soon(0); }

  push(name, time, value) {
    let its = this.#all.get(name);
    if (!its) this.#all.set(name, its = { times: [], values: [] });
    its.times.push(time);
    its.values.push(value);
    if (its.times[0] < time - KEPT * 1.1) { const old = from(its.times, time - KEPT); its.times.splice(0, old); its.values.splice(0, old); }
  }

  #soon(ms) {
    if (!this.#on || (this.#timer !== null && ms > 0)) return;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => requestAnimationFrame(() => {
      this.#timer = null;
      if (!this.#on) return;
      this.#draw();
      // No more often than it moves by a dot
      if (!this.paused) this.#soon(Math.max(50, this.#span / (this.#canvas.clientWidth || 500)));
    }), ms);
  }

  #draw() {
    const most = this.#apart ? this.#lines.length * STRIP + 26 : 0;
    this.#canvas.style.height = most > this.#canvas.parentElement.clientHeight ? `${most}px` : '';
    const { clientWidth: width, clientHeight: height } = this.#canvas;
    if (!width || !height) return;
    const scale = devicePixelRatio;
    this.#canvas.width = width * scale;
    this.#canvas.height = height * scale;
    const g = this.#canvas.getContext('2d');
    g.scale(scale, scale);
    g.font = '12px system-ui, sans-serif';
    this.#tip.hidden = true;
    const { all, now } = this.#paused ?? { all: this.#all, now: performance.now() };
    const start = now - this.#span;
    const lines = this.#lines.map((line) => {
      const { times = [], values = [] } = all.get(line.name) ?? {};
      const first = Math.max(0, from(times, start) - 1); // one before, for the line to come from the edge
      let [low, high] = [Infinity, -Infinity];
      for (let i = first; i < times.length; i++) if (Number.isFinite(values[i]) && times[i] <= now) { low = Math.min(low, values[i]); high = Math.max(high, values[i]); }
      return { ...line, times, values, first, low, high };
    }).filter((l) => l.low <= l.high);
    if (!lines.length) {
      g.fillStyle = this.#colours.words;
      g.textAlign = 'center';
      g.fillText(say(this.#lines.length ? 'watch.wait' : 'watch.choose'), width / 2, height / 2);
      return;
    }

    const bottom = height - 20;
    const groups = this.#apart && lines.length > 1 ? lines.map((l) => [l]) : [lines];
    const tall = (bottom - 6) / groups.length;
    const strips = groups.map((its, n) => {
      let low = Math.min(...its.map((l) => l.low));
      let high = Math.max(...its.map((l) => l.high));
      if (its.every((l) => l.binary)) [low, high] = [0, 1];
      if (low === high) { const room = Math.abs(low) * 0.1 || 1; low -= room; high += room; }
      const room = (high - low) * 0.06;
      low -= room; high += room;
      const top = 6 + n * tall;
      const under = top + tall - (groups.length > 1 ? 12 : 0);
      return { its, low, high, top, under, marks: its.every((l) => l.binary) ? [[0, '0'], [1, '1']] : ticks(low, high, Math.max(2, (under - top) / 45)), y: (v) => under - (under - top) * (v - low) / (high - low) };
    });
    const left = Math.ceil(Math.max(...strips.flatMap((s) => s.marks.map(([, text]) => g.measureText(text).width)))) + 14;
    const right = width - 12;
    const x = (time) => left + (right - left) * (time - start) / this.#span;

    g.lineWidth = 1;
    g.strokeStyle = this.#colours.lines;
    g.fillStyle = this.#colours.words;
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    // Each strip in a frame, with a little of the colour of its line
    const many = strips.length > 1;
    const ground = ({ its: [{ slot }] }) => (many ? `color-mix(in srgb, ${this.#colours.series[slot % SERIES]} 9%, ${this.#colours.paper})` : this.#colours.paper);
    if (many) for (const strip of strips) {
      const { its: [{ slot }], top, under } = strip;
      const colour = this.#colours.series[slot % SERIES];
      g.beginPath();
      g.roundRect(left - 0.5, Math.round(top) - 3.5, right - left + 4, Math.round(under - top) + 7, 4);
      g.fillStyle = ground(strip);
      g.fill();
      g.strokeStyle = `color-mix(in srgb, ${colour} 45%, ${this.#colours.paper})`;
      g.stroke();
    }
    g.strokeStyle = this.#colours.lines;
    g.fillStyle = this.#colours.words;
    const said = []; // where there is a number already
    for (const { marks, y } of strips) for (const [value, text] of marks) {
      const at = Math.round(y(value)) + 0.5;
      g.beginPath(); g.moveTo(left, at); g.lineTo(right, at); g.stroke();
      if (said.some((other) => Math.abs(other - at) < 12)) continue;
      said.push(at);
      g.fillText(text, left - 6, at);
    }
    g.save();
    g.beginPath(); g.rect(left, 0, right - left + 2, bottom + 2); g.clip();
    g.lineWidth = 2;
    g.lineJoin = g.lineCap = 'round';
    for (const strip of strips) for (const { times, values, first, slot } of strip.its) {
      const { y } = strip;
      const hollow = slot >= SERIES;
      g.lineWidth = hollow ? 4 : 2;
      g.strokeStyle = this.#colours.series[slot % SERIES];
      g.beginPath();
      // Of those that share a column of dots, the first, the least, the most and the last: a peak is not lost
      let [column, least, most, last, before] = [null, 0, 0, 0, -Infinity];
      const end = () => { if (column !== null) { g.lineTo(column, y(least)); g.lineTo(column, y(most)); g.lineTo(column, y(last)); } };
      for (let i = first; i < times.length && times[i] <= now; i++) {
        const value = values[i];
        if (!Number.isFinite(value)) { end(); column = null; before = -Infinity; continue; }
        const at = Math.round(x(times[i]) * 2) / 2;
        if (times[i] - before > GAP) { end(); g.moveTo(at, y(value)); column = at; least = most = value; } else if (at !== column) { end(); g.lineTo(at, y(value)); column = at; least = most = value; } else { least = Math.min(least, value); most = Math.max(most, value); }
        last = value;
        before = times[i];
      }
      end();
      g.stroke();
      if (hollow) { g.lineWidth = 1.6; g.strokeStyle = ground(strip); g.stroke(); }
    }
    g.restore();
    if (many) { // whose strip it is
      g.textAlign = 'left';
      g.textBaseline = 'top';
      g.lineWidth = 4;
      g.fillStyle = this.#colours.words;
      for (const strip of strips) { const { its: [{ label }], top } = strip; g.strokeStyle = ground(strip); g.strokeText(label, left + 4, top + 1); g.fillText(label, left + 4, top + 1); }
    }

    // The times stay in sight at the bottom, over strips that are scrolled
    const area = this.#canvas.parentElement;
    const foot = Math.min(bottom, area.scrollTop + area.clientHeight - 20);
    if (foot < bottom) { g.fillStyle = this.#colours.paper; g.fillRect(0, foot, width, height - foot); }
    g.fillStyle = this.#colours.words;
    g.textBaseline = 'top';
    for (const [value, text] of ticks(-this.#span / 1000, 0, Math.max(2, (right - left) / 90))) {
      const at = x(now + value * 1000);
      g.textAlign = at > right - 20 ? 'right' : at < left + 20 ? 'left' : 'center';
      g.fillText(Math.abs(value) < 1e-9 ? say('watch.now') : say('watch.seconds', { n: text }), at, foot + 4);
    }

    if (this.#pointer === null) return;
    const time = start + this.#span * (Math.min(right, Math.max(left, this.#pointer)) - left) / (right - left);
    const points = strips.flatMap(({ its, y }) => its.flatMap((l) => {
      const after = from(l.times, time);
      const i = after > 0 && (after === l.times.length || time - l.times[after - 1] < l.times[after] - time) ? after - 1 : after;
      return i < l.times.length && Math.abs(l.times[i] - time) < GAP && Number.isFinite(l.values[i]) ? [{ ...l, time: l.times[i], value: l.values[i], y: y(l.values[i]) }] : [];
    }));
    if (!points.length) return;
    g.lineWidth = 1;
    g.strokeStyle = this.#colours.pointer;
    g.beginPath(); g.moveTo(x(time), 4); g.lineTo(x(time), foot); g.stroke();
    for (const p of points) {
      if (p.y > foot) continue;
      g.beginPath(); g.arc(x(p.time), p.y, 4, 0, 7);
      g.fillStyle = this.#colours.series[p.slot % SERIES]; g.fill();
      g.lineWidth = 2; g.strokeStyle = this.#colours.paper; g.stroke();
    }
    this.#tip.replaceChildren(say('watch.seconds', { n: ((time - now) / 1000).toFixed(this.#span > 30e3 ? 0 : 2) }), ...points.map((p) => {
      const item = document.createElement('span');
      item.append(this.key(p.slot), `${p.label} `, Object.assign(document.createElement('b'), { textContent: p.text?.(p.value) ?? p.value }));
      return item;
    }));
    this.#tip.classList.toggle('many', points.length > SERIES);
    this.#tip.hidden = false;
    // Above everything, as the panel may be lower than it
    const { left: from0 } = this.#canvas.getBoundingClientRect();
    const { offsetWidth: wide, offsetHeight: high } = this.#tip;
    const at = from0 + x(time) + 12;
    this.#tip.style.left = `${Math.max(4, at + wide > from0 + width ? at - 24 - wide : at)}px`;
    this.#tip.style.top = `${Math.max(4, Math.min(area.getBoundingClientRect().top + 6, innerHeight - high - 6))}px`;
  }
}
