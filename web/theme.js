// The colours: a theme, and in each some that somebody has chosen instead of its own. The themes are in
// style.css; early.js puts the chosen one there before anything is drawn. notes/THEMES.md says more
import { list, say } from './lang.js';

const KEY = 'mcx-web-ide.theme';
export const THEMES = ['light', 'dark', 'warm', 'contrast', 'auto'];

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
let state = { theme: 'light', colours: {} };
let changed = () => {};

try {
  const { theme, colours } = JSON.parse(localStorage.getItem(KEY)) ?? {};
  state = {
    theme: THEMES.includes(theme) ? theme : 'light',
    colours: Object.fromEntries(Object.entries(colours ?? {}).filter(([t]) => THEMES.includes(t))
      .map(([t, own]) => [t, Object.fromEntries(Object.entries(own ?? {}).filter(([part, c]) => ALL.includes(part) && isColour(c)))])),
  };
} catch { /* damaged: as at first */ }

export const theme = () => state.theme;
/** The one that is there now */
const shown = () => (state.theme === 'auto' ? (dark.matches ? 'dark' : 'light') : state.theme);
const own = () => state.colours[shown()] ?? {};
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

/** The colour of a part as it is now: #rrggbb */
export const colourOf = (part) => `#${rgb(getComputedStyle(root).getPropertyValue(`--${part}`)).map((c) => c.toString(16).padStart(2, '0')).join('')}`;

/** What is on it is black or white, whichever is easier to read */
const on = (colour) => (contrast(colour, '#fff') >= contrast(colour, '#000') || contrast(colour, '#fff') >= 4.5 ? '#ffffff' : '#000000');

/** Puts the theme there, with what has been chosen in it */
function apply() {
  root.dataset.theme = shown();
  for (const name of [...ALL, ...Object.keys(WITH_PAGE), ...Object.keys(WITH_CODE), 'on-accent']) root.style.removeProperty(`--${name}`);
  root.style.removeProperty('color-scheme');
  const mine = own();
  const styles = Object.fromEntries(Object.entries(mine).map(([part, c]) => [`--${part}`, c]));
  const add = (more) => { for (const [name, value] of Object.entries(more)) styles[`--${name}`] = value; };
  if (PARTS.page.some((part) => part in mine)) add(WITH_PAGE);
  if ([...PARTS.page, 'code-paper', 'code-ink'].some((part) => part in mine)) add(WITH_CODE);
  if ('accent' in mine) add({ 'on-accent': on(mine.accent) });
  if ('paper' in mine) styles['color-scheme'] = light(mine.paper) < 0.18 ? 'dark' : 'light'; // the browser's own lists and bars
  for (const [name, value] of Object.entries(styles)) root.style.setProperty(name, value);
  return styles;
}

function set(next) {
  Object.assign(state, next);
  const now = shown();
  // For early.js: also those of the other one, where the computer chooses between two
  const styles = { ...kept, [now]: apply() };
  kept = styles;
  try { localStorage.setItem(KEY, JSON.stringify({ ...state, styles })); } catch { /* only for this time */ }
  changed();
}
let kept = {};
try { kept = JSON.parse(localStorage.getItem(KEY))?.styles ?? {}; } catch { /* damaged */ }

export const chooseTheme = (theme) => set({ theme });
/** @param {string | null} colour null: the theme's own */
export function chooseColour(part, colour) {
  const { [part]: old, ...rest } = own();
  set({ colours: { ...state.colours, [shown()]: colour ? { ...rest, [part]: colour } : rest } });
}
export const forgetColours = () => set({ colours: { ...state.colours, [shown()]: {} } });

/** Those that are hard to read on what is behind them, in words; '' when all are well or none has been changed */
export function faint() {
  if (!changes()) return '';
  const pairs = [['page', 'ink', 'paper'], ['page', 'ink', 'desk'], ...PARTS.code.slice(1, -1).map((part) => ['code', part, 'code-paper']), ['log', 'log-ink', 'log-paper'], ['serial', 'serial-ink', 'serial-paper']];
  const found = pairs.filter(([, part, behind]) => contrast(colourOf(part), colourOf(behind)) < 4.5).map(([group, part]) => `${say(`view.colourGroup.${group}`)} – ${say(`view.colour.${part}`)}`);
  return found.length ? say('view.faint', { parts: list([...new Set(found)]) }) : '';
}

/** @param {() => void} onChange after the page has other colours */
export function startTheme(onChange) {
  apply();
  changed = onChange;
  dark.addEventListener('change', () => { if (state.theme === 'auto') set({}); });
}
