// The board, drawn, with what the program uses on it pointed out. The places are in millimetres,
// from the figures of mcx-arduino-core (fritzing/, MIT), measured there from a photo to about 1 mm.
// The USB connectors are at the top.

import { isCode } from './kinds.js';
import { language, list, say } from './lang.js';

const SVG = 'http://www.w3.org/2000/svg';
export const WIDTH = 53.34;
export const HEIGHT = 88.9;

const column = (x, y, names) => names.map((name, i) => [name, [x, y + 2.54 * i]]);
const PINS = Object.fromEntries([
  ...column(50.8, 26.3, ['D19', 'D18', 'AREF', 'GND', 'D13', 'D12', 'D11', 'D10', 'D9', 'D8']),
  ...column(50.8, 53.2, ['D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0']),
  ...column(2.54, 58.3, ['A0', 'A1', 'A2', 'A3', 'A4', 'A5']),
  ...column(5.08, 40.88, ['PWM0', 'PWM1', 'PWM2', 'PWM3', 'PWM4', 'PWM5']),
  ...column(15.3, 52.3, ['MB_AN', 'MB_RST', 'MB_CS', 'MB_SCK', 'MB_MISO', 'MB_MOSI']),
  ...column(38.5, 52.3, ['MB_PWM', 'MB_INT', 'MB_RX', 'MB_TX', 'MB_SCL', 'MB_SDA']),
]);

const LED = [17.4, 85.4];
const LEDS = { LED_BUILTIN: ['green', '#2fd06a'], LEDG: ['green', '#2fd06a'], LEDR: ['red', '#ff5a4f'], LEDB: ['blue', '#4f8cff'] };
const BUTTONS = { SW2: [4.1, 78], SW3: [48.9, 78] };

/** What a name in the code is called within a sentence: 'the green LED', 'button SW2', 'pin D3', or null */
export function plainName(name) {
  if (name in LEDS) return say(`board.part.${LEDS[name][0]}`);
  if (name in BUTTONS) return say('board.part.button', { name });
  if (name in PINS) return say('board.part.pin', { name });
  return /^\d+$/.test(name) && `D${Number(name)}` in PINS ? say('board.part.pin', { name: `D${Number(name)}` }) : null;
}

/** The code with its comments and strings blanked out, every character in its place */
export const bare = (code) => code.replace(/\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/g, (m) => m.replace(/[^\n]/g, ' '));

/** The names that the program gives to numbers and pins: const int LED = 13; #define LED 13 */
export function givenNames(code) {
  const given = {};
  for (const [, name, value] of code.matchAll(/^[ \t]*(?:(?:static\s+)?(?:const|constexpr)\s+)?(?:int|byte|uint8_t|long|unsigned long)\s+(\w+)\s*=\s*(\w+)\s*;/gm)) given[name] = value;
  for (const [, name, value] of code.matchAll(/^[ \t]*#[ \t]*define[ \t]+(\w+)[ \t]+(\w+)[ \t]*$/gm)) given[name] = value;
  return given;
}

/** Whether a name says that its number is a pin's, as DHTPIN does, which goes to a library */
export const forPin = (name) => /pin(?:_?\d+)?$/i.test(name);

/**
 * The parts of the board that a program names, each once.
 * @returns {{ id: string, at: [number, number], label: string, names: string[], colours?: string[] }[]} names: as they are in the code
 */
export function partsIn(files) {
  const code = Object.keys(files).filter(isCode).map((f) => bare(files[f])).join('\n');
  const given = givenNames(code);
  const words = new Set(code.replace(/^[ \t]*#[ \t]*include.*$/gm, '').match(/[A-Za-z_]\w*/g)); // <Wire.h> uses no pins
  const parts = [];
  const leds = Object.keys(LEDS).filter((n) => words.has(n));
  if (leds.length) {
    const colours = [...new Set(leds.map((n) => LEDS[n][1]))];
    parts.push({ id: 'led', at: LED, label: say(`board.label.${colours.length > 1 ? 'leds' : LEDS[leds[0]][0]}`), names: leds, colours });
  }
  for (const n of Object.keys(BUTTONS)) if (words.has(n)) parts.push({ id: n, at: BUTTONS[n], label: say('board.label.button'), names: [n] });
  if (words.has('Wire1')) parts.push({ id: 'sensor', at: [21.5, 75.1], label: say('board.label.sensor'), names: ['Wire1'] });
  const pins = new Map(); // of the board -> in the code
  const use = (pin, name) => { if (pin in PINS && !/^(AREF|GND)$/.test(pin)) pins.set(pin, [...(pins.get(pin) ?? []), name]); };
  for (const n of Object.keys(PINS)) if (words.has(n)) use(n, n);
  // A number is a pin only where one is asked for
  for (const [, name] of code.matchAll(/\b(?:pinMode|digitalWrite|digitalRead|analogWrite|tone|attach)\s*\(\s*(\w+)/g)) {
    const value = given[name] ?? name;
    if (/^\d+$/.test(value)) use(`D${Number(value)}`, name);
  }
  for (const [name, value] of Object.entries(given)) if (forPin(name) && /^\d+$/.test(value)) use(`D${Number(value)}`, name);
  if (words.has('Wire')) for (const n of ['D18', 'D19']) use(n, 'Wire');
  for (const [pin, names] of pins) parts.push({ id: pin, at: PINS[pin], label: say('board.label.pin', { name: pin }), names: [...new Set(names)] });
  // The program's own names for them too
  for (const [name, value] of Object.entries(given)) parts.find((p) => p.names.includes(value) && !p.names.includes(name))?.names.push(name);
  return parts;
}

function element(tag, attributes, ...children) {
  const e = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) e.setAttribute(name, value);
  e.append(...children);
  return e;
}

const box = (x, y, width, height, fill, more = {}) => element('rect', { x, y, width, height, fill, ...more });
const dot = ([cx, cy], r, fill, more = {}) => element('circle', { cx, cy, r, fill, ...more });

function drawing(detailed) {
  const socket = '#0b0c0e';
  const metal = '#c3c8d0';
  const out = [
    box(0, 0, WIDTH, HEIGHT, '#24262b', { rx: 1.8, class: 'pcb' }),
    ...[16, 30].map((x) => box(x, -1.2, 8.4, 7.7, metal, { rx: 0.8 })),
    ...[[46.86, 24.9, 25.7], [46.86, 51.8, 20.6], [1.14, 34.4, 20.6], [1.14, 56.9, 15.5]].map(([x, y, h]) => box(x, y, 5.34, h, socket, { rx: 0.4 })),
    ...[13.9, 37.1].map((x) => box(x, 50.9, 2.8, 20.6, socket, { rx: 0.4 })),
    box(21.8, 55, 10, 10, '#3b3e45', { rx: 0.6 }),
    box(22, 23, 7.4, 7.4, '#3b3e45', { rx: 0.5 }),
    box(20.2, 73.8, 2.6, 2.6, '#3b3e45', { rx: 0.3 }),
    ...[[48.9, 9.2], [4.1, 78], [48.9, 78]].flatMap((p) => [box(p[0] - 2.4, p[1] - 2.4, 4.8, 4.8, metal, { rx: 0.6 }), dot(p, 1.4, '#33363c')]),
    box(LED[0] - 1.3, LED[1] - 1.3, 2.6, 2.6, '#f4f5f7', { rx: 0.4 }),
  ];
  if (detailed) {
    for (const [x, , rows] of [[50.8, 0, 10], [48.26, 0, 10]]) for (let i = 0; i < rows; i++) out.push(box(x - 0.45, 25.85 + 2.54 * i, 0.9, 0.9, '#4a4e57'));
    for (const x of [50.8, 48.26]) for (let i = 0; i < 8; i++) out.push(box(x - 0.45, 52.75 + 2.54 * i, 0.9, 0.9, '#4a4e57'));
    for (const x of [2.54, 5.08]) {
      for (let i = 0; i < 8; i++) out.push(box(x - 0.45, 35.35 + 2.54 * i, 0.9, 0.9, '#4a4e57'));
      for (let i = 0; i < 6; i++) out.push(box(x - 0.45, 57.85 + 2.54 * i, 0.9, 0.9, '#4a4e57'));
    }
    for (const x of [15.3, 38.5]) for (let i = 0; i < 8; i++) out.push(box(x - 0.4, 51.85 + 2.54 * i, 0.8, 0.8, '#4a4e57'));
    const text = (x, y, size, words, more = {}) => element('text', { x, y, 'font-size': size, fill: '#aeb4bf', 'text-anchor': 'middle', ...more }, words);
    out.push(text(48.9, 14.6, 2.1, 'RESET'), text(4.1, 83.2, 2.1, 'SW2'), text(48.9, 83.2, 2.1, 'SW3'),
      text(26.8, 40.5, 3.1, 'FRDM-MCXA153', { 'font-weight': 600, fill: '#e3e6ec' }));
  }
  return out;
}

/** A small one, with the parts lit: a picture of what a program is about */
export function smallBoard(files) {
  const lit = partsIn(files).slice(0, 8).map((p) => dot(p.at, 6, p.colours?.length === 1 ? p.colours[0] : '#ffc93c', { stroke: '#fff', 'stroke-width': 1.5 }));
  return element('svg', { viewBox: `-3 -4 ${WIDTH + 6} ${HEIGHT + 8}`, class: 'small-board', 'aria-hidden': 'true' }, ...drawing(false), ...lit);
}

/** The board in the page, with a label for each part that is in use, and where the cable goes */
export class BoardView {
  #box;
  #onPart;
  #cable = element('g', { class: 'cable' });
  #lit = element('g', {});
  #svg;
  #lines = element('svg', { class: 'lines', 'aria-hidden': 'true' });
  #labels = Object.assign(document.createElement('div'), { className: 'labels' });
  #state = { files: {}, plug: null, parts: [] };
  #chosen = null;

  /** @param {HTMLElement} box @param {(part: { names: string[] }) => void} onPart when a label is pressed */
  constructor(box, onPart) {
    this.#box = box;
    this.#onPart = onPart;
    // The cable comes from above, into the right one of the two connectors
    this.#cable.append(element('rect', { x: 31.4, y: -13, width: 5.6, height: 14.4, rx: 1.2, class: 'plug' }), element('path', { d: 'M34.2 -13 V-40', class: 'wire' }));
    this.#svg = element('svg', { viewBox: `-2 -17 ${WIDTH + 4} ${HEIGHT + 19}`, class: 'board', role: 'img' }, this.#cable, ...drawing(true), this.#lit);
    box.replaceChildren(this.#svg, this.#lines, this.#labels);
    new ResizeObserver(() => this.#place()).observe(box);
  }

  /**
   * @param {object} state
   * @param {Record<string, string>} state.files of the program
   * @param {string | null} state.plug what to say of the connector for the cable; null: a cable is in it
   * @param {boolean} state.first nothing but the cable matters yet
   */
  show(state) {
    const parts = partsIn(state.files);
    const next = { ...state, parts, language: language() };
    const drawn = ({ parts, plug, first, language }) => JSON.stringify([parts, plug, first, language]);
    const same = drawn(next) === drawn(this.#state);
    this.#state = next;
    if (!same) this.#draw();
  }

  /** Points out the part that the first of these names is, as the cursor is there */
  choose(names) {
    const part = names.map((n) => this.#state.parts.find((p) => p.names.includes(n))?.id).find(Boolean) ?? null;
    if (part === this.#chosen) return;
    this.#chosen = part;
    for (const e of this.#box.querySelectorAll('[data-part]')) e.classList.toggle('chosen', e.dataset.part === part);
  }

  #draw() {
    const { parts, plug, first } = this.#state;
    this.#svg.setAttribute('aria-label', say('board.picture'));
    this.#cable.classList.toggle('in', plug === null);
    const shown = first ? [] : parts; // without the cable too: that is when wires are put in
    this.#lit.replaceChildren(
      ...(plug === null ? [] : [box(29.2, -2, 10, 9.3, 'none', { rx: 1.4, class: 'here' })]),
      ...shown.map((p) => {
        const colours = p.colours ?? ['#ffc93c'];
        const g = element('g', { 'data-part': p.id, class: 'part' });
        const r = p.id in PINS ? 1.3 : 3.4;
        g.append(dot(p.at, r + 1, 'none', { class: 'ring' }));
        if (p.id in PINS) g.append(dot(p.at, r, colours[0]));
        else if (p.id === 'led') colours.forEach((c, i) => g.append(dot([p.at[0] + (i - (colours.length - 1) / 2) * 1.6, p.at[1]], 1.3, c)));
        return g;
      }));
    const room = plug === null ? 6 : 4;
    const seen = shown.slice(0, shown.length > room ? room - 1 : room);
    this.#labels.replaceChildren(
      ...(plug === null ? [] : [this.#label({ at: [38.4, 2.6], id: 'usb', label: plug, note: say('board.plugNote') })]),
      ...seen.map((p) => this.#label({ ...p, note: list(p.names.filter((n) => n !== p.id || p.id in BUTTONS)) })));
    if (seen.length < shown.length) this.#labels.append(Object.assign(document.createElement('p'), { className: 'quiet', textContent: say('board.more', { n: shown.length - seen.length }) }));
    this.#place();
    if (this.#chosen) { const id = this.#chosen; this.#chosen = null; for (const e of this.#box.querySelectorAll('[data-part]')) if (e.dataset.part === id) e.classList.add('chosen'); this.#chosen = id; }
  }

  #label(part) {
    const { id, label, note, names } = part;
    const e = document.createElement(names ? 'button' : 'p');
    e.className = 'label';
    e.dataset.part = id;
    e.part_ = part;
    e.append(Object.assign(document.createElement('strong'), { textContent: label }), Object.assign(document.createElement(names ? 'code' : 'span'), { textContent: note }));
    if (names) { e.title = say('board.toCode'); e.onclick = () => this.#onPart(part); }
    return e;
  }

  /** Each label beside its part, or as near as the others let it, and a line between the two */
  #place() {
    const all = this.#box.getBoundingClientRect();
    if (!all.width) return;
    const matrix = this.#svg.getScreenCTM();
    const labels = [...this.#labels.children].filter((e) => e.part_)
      .map((e) => ({ e, height: e.offsetHeight, at: new DOMPoint(...e.part_.at).matrixTransform(matrix) }))
      .sort((a, b) => a.at.y - b.at.y || b.at.x - a.at.x);
    const rest = this.#labels.querySelector('p.quiet')?.offsetHeight ?? 0;
    let y = 0;
    for (const l of labels) { l.y = Math.max(y, l.at.y - all.top - l.height / 2); y = l.y + l.height + 2; }
    let bottom = all.height - rest;
    for (const l of labels.toReversed()) { l.y = Math.min(l.y, bottom - l.height); bottom = l.y - 2; }
    const left = this.#labels.getBoundingClientRect().left - all.left;
    const edge = new DOMPoint(WIDTH + 1.5, 0).matrixTransform(matrix).x - all.left;
    this.#lines.replaceChildren(...labels.map(({ e, height, at, y: top }) => {
      e.style.top = `${top}px`;
      const [x0, y0, y1] = [at.x - all.left, at.y - all.top, top + height / 2];
      return element('path', { d: `M${x0} ${y0} H${Math.max(edge, x0)} L${left - 2} ${y1}`, 'data-part': e.dataset.part, class: e.classList.contains('chosen') ? 'chosen' : '' });
    }));
    const more = this.#labels.querySelector('p.quiet');
    if (more) more.style.top = `${all.height - rest}px`;
  }
}
