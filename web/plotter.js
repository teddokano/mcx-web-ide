// The serial plotter: draws the numbers that a sketch prints, one line of text for each point in
// time, in the form that Arduino's plotter takes: "23.5,40" or "temperature:23.5,humidity:40",
// separated by commas, tabs or spaces.
import { amount, say } from './lang.js';

export const SERIES = 8; // so many colours has each theme in style.css, in an order for the colour-blind
const LIMIT = 5000; // points kept
const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

/** @returns {[string | null, number][] | null} name and value of each, null when the line is something else */
export function parseLine(line) {
  const text = line.trim().replace(/:\s+/g, ':');
  if (!text) return null;
  const fields = text.split(/[,\t]/.test(text) ? /\s*[,\t]\s*/ : /\s+/).filter(Boolean);
  const values = fields.map((field) => {
    const at = field.lastIndexOf(':');
    const value = field.slice(at + 1).trim();
    return NUMBER.test(value) ? [at > 0 ? field.slice(0, at).trim() : null, Number(value)] : null;
  });
  return values.length && values.every(Boolean) ? values : null;
}

/** Round numbers for the axis, about as many as asked for, which is two or more. There are always two at least */
export function ticks(low, high, count) {
  const rough = (high - low) / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const steps = [1, 2, 5, 10].map((m) => m * power);
  const enough = steps.findIndex((s) => s >= rough);
  const marks = (step) => {
    const digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
    // Tiny ones as 1.5e-9, no wider than they say something
    const written = (v) => (digits <= 6 ? v.toFixed(digits) : Math.abs(v) < step / 2 ? '0' : v.toExponential(Math.min(20, Math.max(0, Math.floor(Math.log10(Math.abs(v)) + 1e-9) + digits))));
    const list = [];
    for (let i = Math.ceil(low / step - 1e-9); i * step <= high + step * 1e-9; i++) list.push([i * step, written(i * step)]);
    return list;
  };
  const list = marks(steps[enough]);
  return list.length < 2 && enough > 0 ? marks(steps[enough - 1]) : list; // in a low graph, the step can be wider than all of it
}

/** Those of the page as it is now; classic.html has none */
export function colours() {
  const page = getComputedStyle(document.documentElement);
  const of = (name, other) => page.getPropertyValue(`--${name}`).trim() || other;
  return { series: of('series', '#257de0 #f47230 #00b894 #f2a600 #ee7fac #008a17 #6a4ce2 #ec4647').split(' '), words: of('quiet', '#666'), lines: of('line', '#e7e7e7'), pointer: of('edge', '#999'), paper: of('paper', '#fff') };
}

export class Plotter {
  #canvas;
  #legend;
  #tip;
  #shown = 200; // points across
  #names = []; // of the series, in the order they came
  #points = []; // each: the values, by series
  #count = 0; // points received in all
  #rest = null; // the start of a line; null until a line has ended, as the first may lack its start
  #paused = null; // the points and their count, as they were then
  #left = false; // whether some values had no colour left
  #waiting = false;
  #pointer = null;
  #colours = colours();

  constructor({ canvas, legend, tip }) {
    this.#canvas = canvas;
    this.#legend = legend;
    this.#tip = tip;
    new ResizeObserver(() => this.#redraw()).observe(canvas);
    canvas.onpointermove = (e) => { this.#pointer = e.offsetX; this.#redraw(); };
    canvas.onpointerleave = () => { this.#pointer = null; this.#redraw(); };
  }

  /** The same once more: in other colours, or in another language */
  repaint() { this.#colours = colours(); this.#redraw(); }

  set shown(points) { this.#shown = points; this.#redraw(); }

  get paused() { return this.#paused !== null; }
  set paused(on) {
    this.#paused = on ? { points: [...this.#points], count: this.#count } : null;
    this.#redraw();
  }

  /** Before the text of a new connection */
  begin() { this.#rest = null; }

  clear() {
    this.#names = [];
    this.#points = [];
    this.#count = 0;
    this.#left = false;
    if (this.paused) this.paused = true;
    this.#redraw();
  }

  feed(text) {
    const lines = text.split(/\r?\n|\r/);
    if (this.#rest === null && lines.length === 1) return;
    if (this.#rest === null) lines.shift();
    else lines[0] = this.#rest + lines[0];
    this.#rest = lines.pop().slice(-1000);
    for (const line of lines) {
      const values = parseLine(line);
      if (!values) continue;
      const point = [];
      values.forEach(([name, value], i) => {
        const key = name ?? say('plot.value', { n: i + 1 });
        let at = this.#names.indexOf(key);
        if (at < 0) {
          if (this.#names.length === SERIES) { this.#left = true; return; }
          at = this.#names.push(key) - 1;
        }
        point[at] = value;
      });
      this.#points.push(point);
      this.#count++;
    }
    if (this.#points.length > LIMIT * 1.2) this.#points.splice(0, this.#points.length - LIMIT);
    this.#redraw();
  }

  #redraw() {
    if (this.#waiting) return;
    this.#waiting = true;
    requestAnimationFrame(() => { this.#waiting = false; this.#draw(); });
  }

  #draw() {
    const { clientWidth: width, clientHeight: height } = this.#canvas;
    if (!width) return; // the text is shown instead
    const scale = devicePixelRatio;
    this.#canvas.width = width * scale;
    this.#canvas.height = height * scale;
    const g = this.#canvas.getContext('2d');
    g.scale(scale, scale);
    g.font = '12px system-ui, sans-serif';
    const { points: all, count } = this.#paused ?? { points: this.#points, count: this.#count };
    const points = all.slice(-this.#shown);
    this.#drawLegend(points);
    this.#tip.hidden = true;
    if (!points.length) {
      g.fillStyle = this.#colours.words;
      g.textAlign = 'center';
      g.fillText(say('plot.empty'), width / 2, height / 2);
      return;
    }

    let low = Infinity;
    let high = -Infinity;
    for (const point of points) for (const v of point) if (v !== undefined) { low = Math.min(low, v); high = Math.max(high, v); }
    if (low === high) { const room = Math.abs(low) * 0.1 || 1; low -= room; high += room; }
    const room = (high - low) * 0.05;
    low -= room;
    high += room;
    const marks = ticks(low, high, Math.max(2, height / 50));
    const left = Math.ceil(Math.max(...marks.map(([, text]) => g.measureText(text).width))) + 14;
    const [right, top, bottom] = [width - 12, 8, height - 24];
    const across = Math.max(1, this.#shown - 1);
    const x = (i) => left + (right - left) * (i + this.#shown - points.length) / across; // the newest at the right edge
    const y = (v) => bottom - (bottom - top) * (v - low) / (high - low);

    g.lineWidth = 1;
    g.strokeStyle = this.#colours.lines;
    g.fillStyle = this.#colours.words;
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    for (const [value, text] of marks) {
      const at = Math.round(y(value)) + 0.5;
      g.beginPath(); g.moveTo(left, at); g.lineTo(right, at); g.stroke();
      g.fillText(text, left - 6, at);
    }
    g.textBaseline = 'top';
    const first = count - points.length; // the number of the first point shown
    g.textAlign = 'left';
    g.fillText(say('plot.line', { line: amount(first + 1) }), Math.min(x(0), right - 160), bottom + 6);
    g.textAlign = 'right';
    g.fillText(say('plot.line', { line: amount(count) }), right, bottom + 6);

    g.lineWidth = 2;
    g.lineJoin = g.lineCap = 'round';
    this.#names.forEach((_, s) => {
      g.strokeStyle = this.#colours.series[s];
      g.beginPath();
      let drawing = false;
      points.forEach((point, i) => {
        if (point[s] === undefined) return; // not in this line: joined over it
        if (drawing) g.lineTo(x(i), y(point[s])); else { g.moveTo(x(i), y(point[s])); g.lineTo(x(i), y(point[s])); }
        drawing = true;
      });
      g.stroke();
    });

    if (this.#pointer === null) return;
    const i = Math.max(0, Math.min(points.length - 1, Math.round((this.#pointer - left) / (right - left) * across - this.#shown + points.length)));
    g.lineWidth = 1;
    g.strokeStyle = this.#colours.pointer;
    g.beginPath(); g.moveTo(x(i), top); g.lineTo(x(i), bottom); g.stroke();
    points[i].forEach((v, s) => {
      g.beginPath(); g.arc(x(i), y(v), 4, 0, 7);
      g.fillStyle = this.#colours.series[s]; g.fill();
      g.lineWidth = 2; g.strokeStyle = this.#colours.paper; g.stroke();
    });
    this.#tip.replaceChildren(say('plot.line', { line: amount(first + i + 1) }), ...this.#items(points[i]));
    this.#tip.hidden = false;
    const over = x(i) + 12 + this.#tip.offsetWidth > width;
    this.#tip.style.left = `${over ? x(i) - 12 - this.#tip.offsetWidth : x(i) + 12}px`;
  }

  #items(point) {
    return this.#names.flatMap((name, s) => {
      if (point[s] === undefined) return [];
      const item = document.createElement('span');
      const key = document.createElement('i');
      key.style.background = this.#colours.series[s];
      item.append(key, `${name} `, Object.assign(document.createElement('b'), { textContent: point[s] }));
      return [item];
    });
  }

  /** The names, with the last value of each */
  #drawLegend(points) {
    const last = [];
    for (const point of points.slice(-50)) point.forEach((v, s) => { last[s] = v; });
    this.#legend.replaceChildren(...this.#items(last), ...(this.#left ? [say('plot.most', { count: SERIES })] : []));
  }
}
