// The colours: a theme, and in each some that somebody has chosen instead of its own. The themes are in
// style.css; early.js puts the chosen one there before anything is drawn. notes/THEMES.md says more
import { list, say } from './lang.js';

const KEY = 'mcx-web-ide.theme';
const BASES = ['light', 'dark', 'warm', 'contrast'];
export const THEMES = [...BASES, 'auto'];

/** What can be changed one by one, as style.css calls it: its name for people is view.colour.<name> in lang/ */
export const PARTS = {
  page: ['desk', 'paper', 'ink', 'accent'],
  code: ['code-paper', 'code-ink', 'comment', 'string', 'number', 'keyword', 'type', 'call', 'directive', 'select'],
  log: ['log-paper', 'log-ink'],
  serial: ['serial-paper', 'serial-ink'],
};
const ALL = Object.values(PARTS).flat();

const mix = (one, percent, other) => `color-mix(in oklab, var(--${one}) ${percent}%, ${other === 'transparent' ? other : `var(--${other})`})`;
/** What goes with those of the page. A theme has its own; with others of somebody's choice it comes from them */
const WITH_PAGE = {
  quiet: mix('ink', 72, 'paper'), line: mix('ink', 17, 'paper'), edge: mix('ink', 52, 'paper'), knob: mix('ink', 28, 'desk'), soft: mix('ink', 5, 'paper'), hover: mix('ink', 7, 'transparent'),
  'accent-soft': mix('accent', 15, 'paper'), 'accent-more': mix('accent', 26, 'paper'), 'accent-ink': mix('accent', 68, 'ink'), 'accent-hover': mix('accent', 84, 'ink'), pie: mix('accent', 32, 'desk'),
};
const WITH_CODE = { gutter: mix('code-ink', 52, 'code-paper') };

const root = document.documentElement;
const dark = matchMedia('(prefers-color-scheme: dark)');
const isColour = (c) => /^#[0-9a-f]{6}$/.test(c);
const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const LONG = 40; // letters of a name
let changed = () => {};

/** Only what can be a colour here, as it may come from somebody else */
const soundColours = (colours) => Object.fromEntries(Object.entries(isPlain(colours) ? colours : {}).filter(([part, c]) => ALL.includes(part) && isColour(c)));
/** @returns {{ name: string, base: string, colours: Record<string, string> } | null} a theme of somebody's own: one of those here, with other colours */
export function soundTheme(theme) {
  if (!isPlain(theme) || typeof theme.name !== 'string' || !BASES.includes(theme.base)) return null;
  const name = [...theme.name.replace(/\p{C}/gu, ' ').trim()].slice(0, LONG).join('');
  const colours = soundColours(theme.colours);
  return name ? { name, base: theme.base, colours } : null;
}

/** theme: the name of one, or the id of one's own; colours: those changed in the others, by theme */
let state = { theme: 'light', colours: {}, mine: [] };
let kept = {}; // for early.js: what is to be set for each theme
function read() {
  try {
    const { theme, colours, mine, styles } = JSON.parse(localStorage.getItem(KEY)) ?? {};
    const own = (Array.isArray(mine) ? mine : []).map((t) => ({ ...soundTheme(t), id: t?.id })).filter((t) => t.name && /^own-[\w-]+$/.test(t.id));
    state = {
      theme: THEMES.includes(theme) || own.some((t) => t.id === theme) ? theme : 'light',
      colours: Object.fromEntries(Object.entries(isPlain(colours) ? colours : {}).filter(([t]) => BASES.includes(t)).map(([t, its]) => [t, soundColours(its)])),
      mine: own,
    };
    kept = isPlain(styles) ? styles : {};
  } catch { /* damaged: as at first */ }
}
read();

export const theme = () => state.theme;
export const mine = () => state.mine;
/** One's own that is chosen, or undefined */
export const chosen = () => state.mine.find((t) => t.id === state.theme);
/** The one that is there now */
const shown = () => (state.theme === 'auto' ? (dark.matches ? 'dark' : 'light') : state.theme);
const own = () => chosen()?.colours ?? state.colours[shown()] ?? {};
export const changes = () => Object.keys(own()).length;
export const isOwn = (part) => part in own();

const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
/** Any colour as [red, green, blue], 0 to 255 */
function rgb(colour) {
  pen.clearRect(0, 0, 1, 1);
  pen.fillStyle = colour;
  pen.fillRect(0, 0, 1, 1);
  return [...pen.getImageData(0, 0, 1, 1).data.slice(0, 3)];
}
const light = (colour) => rgb(colour).map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
/** As WCAG has it: 4.5 is enough for text */
export function contrast(one, other) {
  const [a, b] = [light(one), light(other)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

/** The colour of a part as it is now, or as an element has it: #rrggbb */
export const colourOf = (part, element = root) => `#${rgb(getComputedStyle(element).getPropertyValue(`--${part}`)).map((c) => c.toString(16).padStart(2, '0')).join('')}`;

/** What is on it is black or white, whichever is easier to read */
const on = (colour) => (contrast(colour, '#fff') >= contrast(colour, '#000') || contrast(colour, '#fff') >= 4.5 ? '#ffffff' : '#000000');

/** What those colours are in CSS, with what goes with them */
export function stylesOf(mine) {
  const styles = Object.fromEntries(Object.entries(mine).map(([part, c]) => [`--${part}`, c]));
  const add = (more) => { for (const [name, value] of Object.entries(more)) styles[`--${name}`] = value; };
  if (PARTS.page.some((part) => part in mine)) add(WITH_PAGE);
  if ([...PARTS.page, 'code-paper', 'code-ink'].some((part) => part in mine)) add(WITH_CODE);
  if ('accent' in mine) add({ 'on-accent': on(mine.accent) });
  if ('paper' in mine) styles['color-scheme'] = light(mine.paper) < 0.18 ? 'dark' : 'light'; // the browser's own lists and bars
  return styles;
}

/** Puts the theme there, with what has been chosen in it */
function apply() {
  root.dataset.theme = chosen()?.base ?? shown();
  for (const name of [...ALL, ...Object.keys(WITH_PAGE), ...Object.keys(WITH_CODE), 'on-accent']) root.style.removeProperty(`--${name}`);
  root.style.removeProperty('color-scheme');
  const styles = stylesOf(own());
  for (const [name, value] of Object.entries(styles)) root.style.setProperty(name, value);
  return styles;
}

function set(next) {
  Object.assign(state, next);
  const now = shown();
  // For early.js: also those of the other one, where the computer chooses between two
  const styles = { ...kept, [now]: apply() };
  kept = Object.fromEntries(Object.entries(styles).filter(([t]) => BASES.includes(t) || state.mine.some((m) => m.id === t)));
  try { localStorage.setItem(KEY, JSON.stringify({ ...state, styles: kept })); } catch { /* only for this time */ }
  changed();
}

export const chooseTheme = (theme) => set({ theme });
/** @param {string | null} colour null: the theme's own */
export function chooseColour(part, colour) {
  const { [part]: old, ...rest } = own();
  const colours = colour ? { ...rest, [part]: colour } : rest;
  if (chosen()) set({ mine: state.mine.map((t) => (t.id === state.theme ? { ...t, colours } : t)) });
  else set({ colours: { ...state.colours, [shown()]: colours } });
}
export const forgetColours = () => set({ colours: { ...state.colours, [shown()]: {} } });

/** What has been changed becomes a theme of its own, and the one that it began with is as before */
export function saveTheme(name) {
  const base = shown();
  const its = { id: `own-${crypto.randomUUID()}`, name, base, colours: own() };
  set({ theme: its.id, mine: [...state.mine, its], colours: { ...state.colours, [base]: {} } });
}
export const nameTheme = (name) => set({ mine: state.mine.map((t) => (t.id === state.theme ? { ...t, name } : t)) });
/** Takes the chosen one away @returns {() => void} brings it back */
export function removeTheme() {
  const { theme, mine } = state;
  const its = chosen();
  set({ theme: its.base, mine: mine.filter((t) => t !== its) });
  return () => set({ theme, mine: [...state.mine, its] });
}
export const isTaken = (name) => state.mine.some((t) => t.name === name);
/** Of somebody else. One that is here already is only chosen. @param {ReturnType<typeof soundTheme>} given @returns {string} what it is called now */
export function addTheme(given) {
  const sorted = (t) => JSON.stringify([t.base, Object.entries(t.colours).sort()]);
  const here = state.mine.find((t) => sorted(t) === sorted(given));
  if (here) { set({ theme: here.id }); return here.name; }
  let { name } = given;
  for (let n = 2; isTaken(name); n++) name = `${given.name} ${n}`;
  const its = { ...given, name, id: `own-${crypto.randomUUID()}` };
  set({ theme: its.id, mine: [...state.mine, its] });
  return name;
}

/** Those that are hard to read on what is behind them, in words; '' when all are well or none has been changed */
export function faint(element = root) {
  if (element === root && !changes()) return '';
  const pairs = [['page', 'ink', 'paper'], ['page', 'ink', 'desk'], ...PARTS.code.slice(1, -1).map((part) => ['code', part, 'code-paper']), ['log', 'log-ink', 'log-paper'], ['serial', 'serial-ink', 'serial-paper']];
  const found = pairs.filter(([, part, behind]) => contrast(colourOf(part, element), colourOf(behind, element)) < 4.5).map(([group, part]) => `${say(`view.colourGroup.${group}`)} – ${say(`view.colour.${part}`)}`);
  return found.length ? say('view.faint', { parts: list([...new Set(found)]) }) : '';
}

/** @param {() => void} onChange after the page has other colours */
export function startTheme(onChange) {
  apply();
  changed = onChange;
  addEventListener('storage', (e) => { if (e.key === KEY) { read(); apply(); changed(); } }); // in another tab
  dark.addEventListener('change', () => { if (state.theme === 'auto') set({}); });
}
