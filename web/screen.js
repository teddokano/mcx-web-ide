// What is shown beside the code of a sketch: the serial monitor, the variables and which of them are in the graph.
// Kept for each sketch in the browser, so that a reload changes nothing, and as a file for the command "view". notes/WATCH.md

const KEY = 'mcx-web-ide.screens';
const MANY = 60; // sketches remembered

/** As the select in index.html has them */
const SPANS = [5, 10, 30, 60, 300];
const CHOICES = {
  serial: ['open', 'closed'],
  plot: ['auto', 'on', 'off'],
  variables: ['table', 'graph', 'closed'],
  scales: ['shared', 'separate'],
  details: ['on', 'off'],
  panes: ['stacked', 'side'],
  first: ['serial', 'variables'],
  build: ['open', 'folded'],
};
const NAMES = { lines: 16, fast: Infinity };
export const KEYS = ['serial', 'plot', 'variables', 'lines', 'scales', 'span', 'details', 'fast', 'panes', 'first', 'build'];

/**
 * @typedef {object} Screen each may be missing: then it stays as it is
 * @property {'open' | 'closed'} [serial]
 * @property {'auto' | 'on' | 'off'} [plot] the graph of the serial monitor
 * @property {'table' | 'graph' | 'closed'} [variables]
 * @property {string[]} [lines] names of those in the graph
 * @property {'shared' | 'separate'} [scales]
 * @property {number} [span] seconds
 * @property {'on' | 'off'} [details]
 * @property {string[]} [fast] names of those that are read as often as it goes
 * @property {'stacked' | 'side'} [panes] the serial monitor and the variables: one above the other, or side by side
 * @property {'serial' | 'variables'} [first] which of the two is above, or on the left
 * @property {'open' | 'folded'} [build] what the build has to say
 */

/** @returns {{ screen: Screen, wrong: string[] }} what can be used of it, and what is wrong with the rest */
export function sound(given) {
  const screen = {};
  const wrong = [];
  if (typeof given !== 'object' || given === null || Array.isArray(given)) return { screen, wrong: ['It has to be an object such as {"variables": "graph"}.'] };
  for (const [key, value] of Object.entries(given)) {
    if (key in CHOICES) { if (CHOICES[key].includes(value)) screen[key] = value; else wrong.push(`${key}: one of ${CHOICES[key].join(', ')}`); }
    else if (key === 'span') { if (SPANS.includes(value)) screen.span = value; else wrong.push(`span: one of ${SPANS.join(', ')} (seconds)`); }
    else if (key in NAMES) {
      if (!Array.isArray(value) || !value.every((name) => typeof name === 'string')) wrong.push(`${key}: a list of names`);
      else if (new Set(value).size > NAMES[key]) wrong.push(`${key}: ${NAMES[key]} at the most`);
      else screen[key] = [...new Set(value)];
    } else wrong.push(`There is no "${key}". There are: ${KEYS.join(', ')}`);
  }
  return { screen, wrong };
}

/** @param {string} text such as: variables=graph lines=count,rounds (loop) span=30 */
export function fromWords(text) {
  const given = {};
  for (const part of text.trim().split(/\s+(?=[a-z]+=)/)) {
    const [, key, value] = /^([a-z]+)=(.*)$/.exec(part) ?? [];
    if (!key) return { screen: {}, wrong: [`Not understood: ${part}`] };
    given[key] = key in NAMES ? (value === 'none' ? [] : value.split(',').map((name) => name.trim()).filter(Boolean)) : key === 'span' ? Number(value) : value;
  }
  return sound(given);
}

/** A line for each, for people and for comparing */
export const textOf = (screen) => `{\n${KEYS.filter((key) => screen[key] !== undefined).map((key) => `  ${JSON.stringify(key)}: ${Array.isArray(screen[key]) ? `[${screen[key].map((name) => JSON.stringify(name)).join(', ')}]` : JSON.stringify(screen[key])}`).join(',\n')}\n}`;

function all() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; }
}
/** One from a folder is another program each time it is opened: it is known by its name */
const keysOf = ({ id, name, folder }) => (folder ? [id, `folder:${name}`] : [id]);

/** How the panes are arranged, also for a sketch that has not been opened before */
const PANES = 'mcx-web-ide.panes';
export function lastPanes() {
  try { const { panes, first, build } = sound(JSON.parse(localStorage.getItem(PANES)) ?? {}).screen; return { panes, first, build }; } catch { return {}; }
}
export function rememberPanes({ panes, first, build }) {
  try { localStorage.setItem(PANES, JSON.stringify({ panes, first, build })); } catch { /* only until the next reload */ }
}

export function remember(program, screen) {
  const at = Date.now();
  const those = { ...all(), ...Object.fromEntries(keysOf(program).map((key) => [key, { at, screen }])) };
  const latest = Object.entries(those).sort(([, a], [, b]) => b.at - a.at).slice(0, MANY);
  try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(latest))); } catch { /* only until the next reload */ }
}

/** @returns {Screen | null} */
export function remembered(program) {
  const those = all();
  const its = keysOf(program).map((key) => those[key]).find(Boolean);
  return its ? sound(its.screen).screen : null;
}
