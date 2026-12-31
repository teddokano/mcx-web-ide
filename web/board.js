// The board, drawn, with what the program uses on it pointed out. The places are in millimetres,
// from the figures of mcx-arduino-core (fritzing/, MIT), measured there from a photo to about 1 mm.
// The sensors, and the LED of the C444, N236 and N947, are from its photos (img/), to about 2 mm.
// The USB connectors are at the top.

import { BOARDS, USUAL_BOARD } from './boards.js';
import { isCode } from './kinds.js';
import { language, list, say } from './lang.js';

const SVG = 'http://www.w3.org/2000/svg';
const WIDTH = 53.34;

/**
 * height; pins: how far down D19 is, by which all four Arduino sockets are; usb: left side and width of the two connectors,
 * the right one being the MCU-Link's; chip, link: centre and size of the processor and of the MCU-Link's; mikrobus: the two
 * columns and the first row; led, sensor: their centres; bus: what the sensor is on, address: only when the program names it;
 * wires: where those of the buses come out; more: other sockets; screen: left, top, width and height of its display
 */
const LAYOUTS = {
  frdm_mcxa153: { height: 88.9, pins: 26.3, usb: [[16, 8.4], [30, 8.4]], chip: [26.8, 60, 10], link: [25.7, 26.7, 7.4], mikrobus: [15.3, 38.5, 52.3],
    buttons: { RESET: [48.9, 9.2], SW2: [4.1, 78], SW3: [48.9, 78] }, led: [17.4, 85.4], sensor: [21.5, 75.1], bus: 'Wire1', name: 40.5 },
  // SW2 and SW3 are the other way round from here on
  frdm_mcxa156: { height: 92.5, pins: 15.5, usb: [[18.1, 8.3], [33, 8.3]], chip: [26.9, 58, 11], link: [31.7, 24.7, 7.2], mikrobus: [15.3, 38.5, 49.7],
    buttons: { RESET: [49, 7.3], SW2: [48.9, 80.5], SW3: [2.9, 80.5] }, led: [42.6, 80.4], sensor: [44, 71.5], bus: 'Wire', address: '0x48', name: 37.5,
    wires: { Wire1: ['MB_SCL', 'MB_SDA'] }, more: [[9, 87, 36.2, 5.5]] },
  frdm_mcxc444: { height: 87.3, pins: 25.3, usb: [[19.3, 7.6], [33.6, 8.5]], chip: [26.3, 58, 9], link: [28.1, 26.6, 7.2], mikrobus: [15.3, 38, 50.6],
    buttons: { RESET: [48.6, 8.7], SW2: [48.5, 77], SW3: [2.9, 77] }, led: [20.6, 43.2], sensor: [11.3, 53], bus: 'Wire1', name: 36.5,
    screen: [8.3, 79, 19.8, 7.6], more: [[30.5, 80.6, 15, 5]] },
  frdm_mcxn236: { height: 112.7, pins: 12.1, usb: [[16.2, 8.5], [31, 8.5]], chip: [28.2, 60.9, 9.2], link: [27.2, 23.4, 7], mikrobus: [15.3, 38, 76.4],
    buttons: { RESET: [49, 7.9], SW2: [48, 101.5], SW3: [3.6, 101.5] }, led: [8.9, 93.2], sensor: [30.2, 83.5], bus: 'Wire1', address: '0x18', name: 45,
    wires: { Wire1: ['MB_SCL', 'MB_SDA'] }, more: [[47, 59.8, 5.3, 41 - 3.6], [8.7, 106.7, 36.2, 5.2]] },
  frdm_mcxn947: { height: 112.1, pins: 13.2, usb: [[5.9, 8.6], [36.7, 8.5]], network: [17.7, 15.9], chip: [27.4, 67.7, 9], link: [35.6, 28, 7], mikrobus: [17.3, 40, 81.1],
    buttons: { RESET: [48.7, 4.4], SW2: [46.8, 102.5], SW3: [3.3, 102.5] }, led: [42.8, 68.2], sensor: [22.3, 97.6], bus: 'Wire1', name: 50,
    wires: { Wire2: ['MB_SCL', 'MB_SDA'] }, more: [[47.2, 61, 5.3, 37.6], [9, 106.6, 35.6, 5]] },
};

const column = (x, y, names) => names.map((name, i) => [name, [x, y + 2.54 * i]]);
for (const layout of Object.values(LAYOUTS)) {
  const { pins: y, mikrobus: [left, right, top] } = layout;
  layout.places = Object.fromEntries([
    ...column(50.8, y, ['D19', 'D18', 'AREF', 'GND', 'D13', 'D12', 'D11', 'D10', 'D9', 'D8']),
    ...column(50.8, y + 26.9, ['D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1', 'D0']),
    ...column(2.54, y + 32, ['A0', 'A1', 'A2', 'A3', 'A4', 'A5']),
    ...column(5.08, y + 14.58, ['PWM0', 'PWM1', 'PWM2', 'PWM3', 'PWM4', 'PWM5']),
    ...column(left, top, ['MB_AN', 'MB_RST', 'MB_CS', 'MB_SCK', 'MB_MISO', 'MB_MOSI']),
    ...column(right, top, ['MB_PWM', 'MB_INT', 'MB_RX', 'MB_TX', 'MB_SCL', 'MB_SDA']),
  ]);
}
for (const name of ['A0', 'A1', 'MB_AN']) delete LAYOUTS.frdm_mcxn947.places[name]; // they lead nowhere there
for (let i = 0; i < 6; i++) delete LAYOUTS.frdm_mcxc444.places[`PWM${i}`]; // nor do these

const PINS = LAYOUTS[USUAL_BOARD].places; // the names are the same on all
const LEDS = { LED_BUILTIN: ['green', '#2fd06a'], LEDG: ['green', '#2fd06a'], LEDR: ['red', '#ff5a4f'], LEDB: ['blue', '#4f8cff'] };
const BUTTONS = ['SW2', 'SW3'];

/** Where to look on a board, in words: what lang/ has in {led}, {SW2} and {SW3} */
export function placesOn(board) {
  const { height, led, buttons } = LAYOUTS[board];
  const place = ([x, y]) => say(`board.place.${y > 0.75 * height ? 'lower' : 'middle'}${x < WIDTH / 2 ? 'Left' : 'Right'}`);
  return { led: place(led), SW2: place(buttons.SW2), SW3: place(buttons.SW3) };
}

/** What a name in the code is called within a sentence: 'the green LED', 'button SW2', 'pin D3', or null */
export function plainName(name) {
  if (name in LEDS) return say(`board.part.${LEDS[name][0]}`);
  if (BUTTONS.includes(name)) return say('board.part.button', { name });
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
 * @param {Record<string, string>} files @param {string} board as in boards.js
 * @returns {{ id: string, at: [number, number], label: string, names: string[], colours?: string[] }[]} names: as they are in the code
 */
export function partsIn(files, board) {
  const { places, led, buttons, sensor, bus, address, wires } = LAYOUTS[board];
  const code = Object.keys(files).filter(isCode).map((f) => bare(files[f])).join('\n');
  const given = givenNames(code);
  const words = new Set(code.replace(/^[ \t]*#[ \t]*include.*$/gm, '').match(/[A-Za-z_]\w*/g)); // <Wire.h> uses no pins
  const parts = [];
  const leds = Object.keys(LEDS).filter((n) => words.has(n));
  if (leds.length) {
    const colours = [...new Set(leds.map((n) => LEDS[n][1]))];
    parts.push({ id: 'led', at: led, label: say(`board.label.${colours.length > 1 ? 'leds' : LEDS[leds[0]][0]}`), names: leds, colours });
  }
  for (const n of BUTTONS) if (words.has(n)) parts.push({ id: n, at: buttons[n], label: say('board.label.button'), names: [n] });
  const sensed = words.has(bus) && (!address || new RegExp(`\\b${address}\\b`, 'i').test(code));
  if (sensed) parts.push({ id: 'sensor', at: sensor, label: say(`board.label.${BOARDS[board].sensor}`), names: [bus] });
  const pins = new Map(); // of the board -> in the code
  const use = (pin, name) => { if (pin in places && !/^(AREF|GND)$/.test(pin)) pins.set(pin, [...(pins.get(pin) ?? []), name]); };
  for (const n of Object.keys(places)) if (words.has(n)) use(n, n);
  // A number is a pin only where one is asked for
  for (const [, name] of code.matchAll(/\b(?:pinMode|digitalWrite|digitalRead|analogWrite|tone|attach)\s*\(\s*(\w+)/g)) {
    const value = given[name] ?? name;
    if (/^\d+$/.test(value)) use(`D${Number(value)}`, name);
  }
  for (const [name, value] of Object.entries(given)) if (forPin(name) && /^\d+$/.test(value)) use(`D${Number(value)}`, name);
  for (const [name, its] of Object.entries({ Wire: ['D18', 'D19'], ...wires })) if (words.has(name) && !(sensed && name === bus)) for (const n of its) use(n, name);
  for (const [pin, names] of pins) parts.push({ id: pin, at: places[pin], label: say('board.label.pin', { name: pin }), names: [...new Set(names)] });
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

function drawing(board, detailed) {
  const { height, pins, usb, network, chip, link, mikrobus: [left, right, top], buttons, led, sensor, more = [], screen } = LAYOUTS[board];
  const socket = '#0b0c0e';
  const metal = '#c3c8d0';
  const black = '#3b3e45';
  const square = ([x, y, size], fill, rx = 0) => box(x - size / 2, y - size / 2, size, size, fill, { rx });
  const out = [
    box(0, 0, WIDTH, height, '#24262b', { rx: 1.8, class: 'pcb' }),
    ...usb.map(([x, width]) => box(x, -1.2, width, 7.7, metal, { rx: 0.8 })),
    ...(network ? [box(network[0], -1.2, network[1], 14.2, metal, { rx: 0.6 })] : []),
    ...[[46.86, pins - 1.4, 25.7], [46.86, pins + 25.5, 20.6], [1.14, pins + 8.1, 20.6], [1.14, pins + 30.6, 15.5]].map(([x, y, h]) => box(x, y, 5.34, h, socket, { rx: 0.4 })),
    ...[left, right].map((x) => box(x - 1.4, top - 1.4, 2.8, 20.6, socket, { rx: 0.4 })),
    ...more.map((place) => box(...place, socket, { rx: 0.4 })),
    ...(screen ? [box(...screen, '#aab4ac', { rx: 0.4 })] : []),
    square(chip, black, 0.6),
    square(link, black, 0.5),
    square([...sensor, 2.6], black, 0.3),
    ...Object.values(buttons).flatMap((p) => [square([...p, 4.8], metal, 0.6), dot(p, 1.4, '#33363c')]),
    square([...led, 2.6], '#f4f5f7', 0.4),
  ];
  if (detailed) {
    const holes = (x, y, rows, size = 0.9) => { for (let i = 0; i < rows; i++) out.push(square([x, y + 2.54 * i, size], '#4a4e57')); };
    for (const x of [50.8, 48.26]) { holes(x, pins, 10); holes(x, pins + 26.9, 8); }
    for (const x of [2.54, 5.08]) { holes(x, pins + 9.5, 8); holes(x, pins + 32, 6); }
    for (const x of [left, right]) holes(x, top, 8, 0.8);
    for (const [x, y, width, h] of more) {
      const columns = Math.round(width / 2.54);
      for (let i = 0; i < columns; i++) holes(x + width / 2 + 2.54 * (i - (columns - 1) / 2), y + h / 2 - 2.54 * (Math.round(h / 2.54) - 1) / 2, Math.round(h / 2.54));
    }
    const text = (x, y, size, words, more = {}) => element('text', { x, y, 'font-size': size, fill: '#aeb4bf', 'text-anchor': 'middle', ...more }, words);
    for (const [label, [x, y]] of Object.entries(buttons)) out.push(text(x, label === 'RESET' && y + 6 > pins - 1.4 ? y - 3.2 : y + 5.3, 2.1, label));
  }
  return out;
}

/** A small one, with the parts lit: a picture of what a program is about */
export function smallBoard(files, board) {
  const lit = partsIn(files, board).slice(0, 8).map((p) => dot(p.at, 6, p.colours?.length === 1 ? p.colours[0] : '#ffc93c', { stroke: '#fff', 'stroke-width': 1.5 }));
  return element('svg', { viewBox: `-3 -4 ${WIDTH + 6} ${LAYOUTS[board].height + 8}`, class: 'small-board', 'aria-hidden': 'true' }, ...drawing(board, false), ...lit);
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
  #name = Object.assign(document.createElement('button'), { type: 'button', className: 'board-name' }); // it is where another board is chosen
  #drawn = null; // the board that the picture is of
  #state = { files: {}, plug: null, parts: [] };
  #chosen = null;

  /** @param {HTMLElement} box @param {(part: { names: string[] }) => void} onPart when a label is pressed
   * @param {(button: HTMLElement) => void} onName when the board's name is */
  constructor(box, onPart, onName) {
    this.#box = box;
    this.#onPart = onPart;
    this.#svg = element('svg', { class: 'board', role: 'img' });
    this.#name.onclick = () => onName(this.#name);
    box.replaceChildren(this.#svg, this.#lines, this.#labels, this.#name);
    new ResizeObserver(() => this.#place()).observe(box);
  }

  /**
   * @param {object} state
   * @param {string} state.board as in boards.js
   * @param {Record<string, string>} state.files of the program
   * @param {string | null} state.plug what to say of the connector for the cable; null: a cable is in it
   * @param {boolean} state.first nothing but the cable matters yet
   */
  show(state) {
    const parts = partsIn(state.files, state.board);
    const next = { ...state, parts, language: language() };
    const drawn = ({ board, parts, plug, first, language }) => JSON.stringify([board, parts, plug, first, language]);
    const same = drawn(next) === drawn(this.#state);
    this.#state = next;
    if (!same) this.#draw();
  }

  #drawBoard() {
    const { board } = this.#state;
    if (board === this.#drawn) return;
    this.#drawn = board;
    // The cable comes from above, into the right one of the two connectors
    const [x, width] = LAYOUTS[board].usb[1];
    const middle = x + width / 2;
    this.#cable.replaceChildren(element('rect', { x: middle - 2.8, y: -13, width: 5.6, height: 14.4, rx: 1.2, class: 'plug' }), element('path', { d: `M${middle} -13 V-40`, class: 'wire' }));
    this.#svg.setAttribute('viewBox', `-2 -17 ${WIDTH + 4} ${LAYOUTS[board].height + 19}`);
    this.#svg.replaceChildren(this.#cable, ...drawing(board, true), this.#lit);
  }

  /** Points out the part that the first of these names is, as the cursor is there */
  choose(names) {
    const part = names.map((n) => this.#state.parts.find((p) => p.names.includes(n))?.id).find(Boolean) ?? null;
    if (part === this.#chosen) return;
    this.#chosen = part;
    for (const e of this.#box.querySelectorAll('[data-part]')) e.classList.toggle('chosen', e.dataset.part === part);
  }

  #draw() {
    const { board, parts, plug, first } = this.#state;
    const [x, width] = LAYOUTS[board].usb[1];
    this.#drawBoard();
    this.#svg.setAttribute('aria-label', say('board.picture'));
    this.#name.textContent = BOARDS[board].name;
    this.#name.title = say('bar.chooseBoard');
    this.#name.ariaLabel = `${BOARDS[board].name}: ${say('bar.chooseBoard')}`;
    this.#cable.classList.toggle('in', plug === null);
    const shown = first ? [] : parts; // without the cable too: that is when wires are put in
    this.#lit.replaceChildren(
      ...(plug === null ? [] : [box(x - 0.8, -2, width + 1.6, 9.3, 'none', { rx: 1.4, class: 'here' })]),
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
      ...(plug === null ? [] : [this.#label({ at: [x + width, 2.6], id: 'usb', label: plug, note: say('board.plugNote') })]),
      ...seen.map((p) => this.#label({ ...p, note: list(p.names.filter((n) => n !== p.id || BUTTONS.includes(p.id))) })));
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
    const name = new DOMPoint(WIDTH / 2, LAYOUTS[this.#state.board]?.name ?? 0).matrixTransform(matrix);
    this.#name.style.left = `${name.x - all.left}px`;
    this.#name.style.top = `${name.y - all.top}px`;
    this.#name.style.fontSize = `${Math.max(10, Math.min(14, 3.6 * matrix.a))}px`;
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
