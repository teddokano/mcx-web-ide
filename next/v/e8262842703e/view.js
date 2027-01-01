// How the page looks and what it calls things: for a first try, for those who know the Arduino IDE, or as
// somebody has put it together. It is the same page each time: only what is shown, where, and in which
// words differs. notes/VIEWS.md says why

import { hint, key, onWindowChange, walk } from './keys.js';
import { LANGUAGES, chooseLanguage, language, say, speakUsual } from './lang.js';
import { askName } from './ask.js';
import { linkToTheme, onlyHere, themeInLink } from './share.js';
import {
  PARTS, THEMES, addTheme, changes, chooseColour, chooseTheme, chosen, colourOf, faint, forgetColours, isOwn, isTaken, mine, nameTheme, removeTheme, saveTheme, startTheme, stylesOf, theme,
} from './theme.js';

const $ = (id) => document.getElementById(id);
const KEY = 'mcx-web-ide.view';

/** The buttons that can be there, in their order. The menu has all of them */
const BUTTONS = ['verify', 'run', 'again', 'state', 'new', 'save', 'examples', 'libraries', 'search', 'tidy', 'ai', 'watch', 'monitor'];
/** Those that can be in the bar on the left instead of at the top */
const RAIL = ['bar-new', 'open', 'bar-save', 'bar-examples', 'bar-libraries', 'bar-search', 'bar-tidy', 'bar-ai'];

const MODES = {
  beginner: {
    has: {
      words: 'plain', icons: false, rail: false, below: false, size: 15, dense: false, board: true, meaning: true, tries: true, check: true,
      tabs: false, line: false, output: false, monitor: false, serial: false, inside: false, graph: true, keys: false, bar: [],
    },
  },
  experienced: {
    has: {
      words: 'usual', icons: true, rail: true, below: true, size: 14, dense: true, board: false, meaning: false, tries: false, check: true,
      tabs: true, line: true, output: true, monitor: true, serial: true, inside: true, graph: false, keys: true,
      bar: ['verify', 'run', 'again', 'state', 'new', 'save', 'examples', 'libraries', 'search', 'tidy', 'ai', 'watch', 'monitor'],
    },
  },
  custom: {},
};

/** What can be chosen, by the title above it. Its values, and what each is called; without them: to have it or not */
const ITEMS = {
  places: { rail: { Off: false, On: true }, below: { Off: false, On: true }, inside: { Off: false, On: true }, words: { Plain: 'plain', Usual: 'usual' }, icons: null, dense: null },
  shown: { board: null, meaning: null, tries: null, check: null, tabs: null, line: null, output: null, monitor: null, serial: null, graph: null },
  keysTitle: { keys: null },
};

/** Where the letters can be chosen, whichever the view, and their size at first */
const LETTERS = { code: () => view.size, log: () => 12, serial: () => 13 };
const LETTER_SIZES = [9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32];
/** Fonts whose letters are all as wide: those that are there can be chosen */
const FONTS = ['SF Mono', 'Menlo', 'Monaco', 'Consolas', 'Cascadia Code', 'Cascadia Mono', 'Courier New', 'DejaVu Sans Mono', 'Liberation Mono',
  'Ubuntu Mono', 'Noto Sans Mono', 'Source Code Pro', 'Fira Code', 'Fira Mono', 'JetBrains Mono', 'IBM Plex Mono', 'Roboto Mono', 'Hack', 'Inconsolata',
  'Osaka-Mono', 'MS Gothic', 'BIZ UDGothic', 'UDEV Gothic', 'HackGen', 'PlemolJP', 'Cica', 'Ricty Diminished', 'Myrica M', 'Source Han Code JP',
  'M PLUS 1 Code', 'Noto Sans Mono CJK JP'];

/** What the page is to be like now: the names are those of MODES' `has` */
export const view = {};
let state = { mode: 'beginner', own: null, talk: null, folded: false, verbose: false, letters: {} };
/** Whether nobody has used the page here yet: it asks which view to begin with. Until there is an answer, a reload asks again */
let fresh = false;

/** Only what is known, and of the right kind */
function sound(own) {
  if (!own || typeof own !== 'object') return null;
  const usual = MODES.beginner.has;
  const good = Object.fromEntries(Object.keys(usual).map((n) => [n, typeof own[n] === typeof usual[n] ? own[n] : usual[n]]));
  good.bar = Array.isArray(own.bar) ? BUTTONS.filter((b) => own.bar.includes(b)) : [];
  if (!(good.size >= 8 && good.size <= 40)) good.size = usual.size;
  return good;
}

/** { [where]: { font, size } }, without what is as at first */
function soundLetters(letters) {
  const good = {};
  for (const where of Object.keys(LETTERS)) {
    const { font, size } = letters?.[where] ?? {};
    good[where] = { ...(font && typeof font === 'string' ? { font } : {}), ...(size >= 8 && size <= 40 ? { size: Number(size) } : {}) };
  }
  return good;
}

function read() {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY));
    fresh = kept ? kept.fresh === true : !localStorage.getItem('mcx-web-ide.programs') && !localStorage.getItem('sketch');
    if (fresh && !kept) localStorage.setItem(KEY, JSON.stringify({ fresh })); // the page keeps a program soon
    const { mode, own, talk, folded, verbose, letters } = kept ?? {};
    state = { mode: mode in MODES ? mode : 'beginner', own: sound(own), talk: typeof talk === 'boolean' ? talk : null, folded: folded === true, verbose: verbose === true, letters: soundLetters(letters) };
    const usual = state.own?.dense ? MODES.experienced.has.size : MODES.beginner.has.size;
    if (state.own && ![14, 15].includes(state.own.size)) { // it used to be chosen there, for that view only
      state.letters.code.size ??= state.own.size;
      state.own.size = usual;
    }
  } catch { /* damaged: as at first */ }
}

function take() {
  if (state.mode === 'custom' && !state.own) state.mode = 'beginner';
  Object.assign(view, state.mode === 'custom' ? state.own : MODES[state.mode].has, { talk: state.talk });
  view.verbose = view.output && state.verbose; // its button is with the output
  speakUsual(knows());
}
read();
take();

/** Whether it is for somebody who knows the words of the Arduino IDE */
export function knows() { return view.words === 'usual'; }
/** Whether it offers more than what a beginner needs, in whichever words */
export function offersMore() { return state.mode !== 'beginner'; }

export const viewMode = () => state.mode;
export const modeTitle = () => say(`view.mode.${state.mode}`);

let changed = () => {};

function set(next) {
  Object.assign(state, next);
  take();
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* only for this time */ }
  arrange();
  changed();
}

/** Whether the serial monitor is there: true, false, or null for as the view has it */
export const setTalk = (talk) => set({ talk });

/** Whether all that is done in a build is to be seen, or only what the compiler has to say */
export const toggleVerbose = () => set({ verbose: !state.verbose });

/** Hides the bar on the left, or shows it again */
export function toggleRail() {
  if (!view.rail) return;
  const had = document.activeElement === $('rail-toggle') || $('rail').contains(document.activeElement);
  set({ folded: !state.folded });
  if (had) $('rail-toggle').focus(); // it has been moved
}

const quoted = (font) => `"${font.replace(/["\\\n]/g, '')}"`;

/** Puts everything where the view has it */
function arrange() {
  const { below, board, bar, line, rail } = view;
  const railed = rail && !state.folded;
  const desk = board || !below;
  const runAbove = bar.includes('run') || !desk; // there is always one
  $('desk').hidden = $('divider').hidden = !desk;
  $('board').hidden = !board;
  $('go').hidden = runAbove;
  if (runAbove) $('bar-state').before($('run'));
  else $('go').append($('run'));
  if (bar.includes('again')) $('bar-state').before($('again'));
  else $('guide-head').append($('again'));
  $('watch-close').hidden = bar.includes('watch');
  for (const name of BUTTONS) if (!['run', 'again'].includes(name)) $(`bar-${name}`).hidden = !bar.includes(name);
  // What has a button of its own at the top is not in 'open' once more
  $('new').hidden = bar.includes('new');
  $('first-examples').hidden = bar.includes('examples');
  $('dock').hidden = $('dock-grip').hidden = !below;
  if (below) $('dock').append($('guide'), $('talk-grip'), $('panes'));
  else $('desk').append($('guide'), $('board-grip'), $('panes'));
  const tools = RAIL.map($);
  if (rail) $('bar-prefs').before(...tools);
  else $('bar-state').after(...tools);
  $('rail').hidden = !railed;
  $('rail-toggle').hidden = !rail;
  $('rail-toggle').textContent = say(railed ? 'bar.hide' : 'bar.show');
  $('rail-toggle').setAttribute('aria-expanded', railed);
  (railed ? $('rail') : $('bar-verify').parentElement).prepend($('rail-toggle')); // the same place on the screen
  $(rail ? 'bar-state' : bar.length ? 'bar-ai' : 'open').after($('title'));
  $('cursor').hidden = $('made-with').hidden = !line; // the rest of that line is always there
  if (line) $('line').append($('note'));
  else $('title').after($('note'));
  $('foot').hidden = !view.meaning;
  $('talk-tools').hidden = !view.serial;
  $('log-box').open = view.output;
  $('verbose').hidden = !view.output;
  $('verbose').setAttribute('aria-pressed', view.verbose);
  $('talk').classList.toggle('inside', view.inside);
  $(view.inside ? 'monitor' : 'talk').append($('send'));

  const page = document.body;
  page.classList.toggle('alone', !desk);
  page.classList.toggle('railed', railed);
  page.classList.toggle('below', below);
  page.classList.toggle('dense', view.dense);
  page.classList.toggle('output', view.output);
  for (const [where, size] of Object.entries(LETTERS)) {
    const its = state.letters[where] ?? {};
    page.style.setProperty(`--${where}-size`, `${its.size ?? size()}px`);
    if (its.font) page.style.setProperty(`--${where}-font`, quoted(its.font));
    else page.style.removeProperty(`--${where}-font`);
  }

  // What index.html has to say is there by its key only
  for (const e of document.querySelectorAll('[data-say]')) e.textContent = say(e.dataset.say);
  for (const e of document.querySelectorAll('[data-say-html]')) e.innerHTML = say(e.dataset.sayHtml); // with <code> in it
  for (const name of ['aria-label', 'placeholder', 'title', 'href'])
    for (const e of document.querySelectorAll(`[data-say-${name}]`)) e.setAttribute(name, say(e.getAttribute(`data-say-${name}`)));
  if (view.inside) $('input').placeholder = say('talk.inputInside');
  // For a beginner the menu stays short
  for (const e of document.querySelectorAll('[data-for=known]')) e.hidden = !offersMore();
  for (const e of document.querySelectorAll('[data-for=plain]')) e.hidden = offersMore();
  $('menu-language').replaceChildren(languageRow());
  $('now-view').dataset.sign = state.mode;
  for (const [id, what, now] of [['now-language', languageWords().join(' / '), LANGUAGES[language()]], ['now-view', say('menu.view'), modeTitle()]]) {
    $(id).textContent = now;
    $(id).title = `${what}: ${now}`;
    $(id).setAttribute('aria-label', $(id).title);
  }
  for (const e of document.querySelectorAll('kbd[data-keys]')) {
    e.textContent = hint(e.dataset.keys, view.keys);
    e.hidden = !e.textContent;
  }
  page.classList.toggle('icons', view.icons);
  if (view.icons) $('graph').after($('talk-tools')); // what comes and goes is first, so that nothing moves
  else $('talk').firstElementChild.after($('talk-tools'));
  const names = { 'rail-toggle': 'rail', 'bar-verify': 'verify', 'bar-new': 'new', open: 'open', 'bar-libraries': 'libraries', 'bar-save': 'save', 'bar-search': 'find', 'bar-tidy': 'tidy', 'bar-monitor': 'monitor' };
  const hints = {
    run: knows() ? hint('run') : key('Enter'), 'bar-state': say('bar.chooseBoard'), 'bar-ai': '',
    ...Object.fromEntries(Object.entries(names).map(([id, name]) => [id, hint(name, view.keys)])),
  };
  for (const [id, text] of Object.entries(hints)) {
    $(id).dataset.hint = text;
    $(id).title = view.icons ? '' : text; // with the name, in showTip()
  }
}

/** Whether there is the order of things to show to somebody who has never done it: 1, 2, 3 */
export const showsOrder = () => view.board && !view.below && !view.bar.includes('run');

// ---- the names of the icons, which come up at once: the browser's own take a second

let tipTimer = null;
function hideTip() {
  clearTimeout(tipTimer);
  $('tip').hidden = true;
}
function showTip(e) {
  const of = e.target.closest?.('.icons :is([data-icon], header > #run)');
  hideTip();
  if (!of || (e.type === 'focusin' && !e.target.matches(':focus-visible'))) return;
  tipTimer = setTimeout(() => {
    const tip = $('tip');
    tip.replaceChildren(of.textContent.trim(), ...(of.dataset.hint ? [Object.assign(document.createElement('small'), { textContent: of.dataset.hint })] : []));
    tip.hidden = false;
    const box = of.getBoundingClientRect();
    if ($('rail').contains(of)) {
      tip.style.left = `${box.right + 8}px`;
      tip.style.top = `${box.top + (box.height - tip.offsetHeight) / 2}px`;
      return;
    }
    const below = box.bottom + 6 + tip.offsetHeight < window.innerHeight;
    tip.style.left = `${Math.max(4, Math.min(box.left + box.width / 2 - tip.offsetWidth / 2, document.documentElement.clientWidth - tip.offsetWidth - 4))}px`;
    tip.style.top = `${below ? box.bottom + 6 : box.top - 6 - tip.offsetHeight}px`;
  }, 200);
}
for (const type of ['mouseover', 'focusin']) document.addEventListener(type, showTip);
for (const type of ['focusout', 'pointerdown', 'keydown', 'wheel']) document.addEventListener(type, hideTip, { passive: true });
document.documentElement.addEventListener('mouseleave', hideTip);

// ---- the dialog

const element = (tag, properties, ...children) => {
  const e = Object.assign(document.createElement(tag), properties);
  e.append(...children);
  return e;
};

function choose(mode) {
  // The first time, one's own begins with what one has been using
  const own = mode === 'custom' && !state.own ? structuredClone(MODES[state.mode].has) : state.own;
  set({ mode, own, talk: null });
  show();
}

const setOwn = (parts) => set({ own: { ...state.own, ...parts }, ...('monitor' in parts ? { talk: null } : {}), ...('rail' in parts ? { folded: false } : {}) });

function row([name, values]) {
  const label = say(`view.item.${name}`, { verify: key('R'), open: key('O') });
  if (!values) {
    const box = element('input', { type: 'checkbox', checked: view[name], onchange: () => setOwn({ [name]: box.checked }) });
    return element('label', { className: 'tick' }, box, ` ${label}`);
  }
  const select = element('select', { onchange: () => setOwn({ [name]: Object.values(values)[select.selectedIndex] }) }, ...Object.keys(values).map((which) => new Option(say(`view.item.${name}${which}`))));
  select.selectedIndex = Object.values(values).indexOf(view[name]);
  return element('label', { className: 'choice' }, element('span', { textContent: label }), select);
}

const pen = document.createElement('canvas').getContext('2d');
function width(font, text) {
  pen.font = `40px ${font}`;
  return pen.measureText(text).width;
}
/** Whether the computer has it: then it does not matter what comes after it */
const has = (font) => width(`${quoted(font)}, monospace`, 'mmWWiill1') === width(`${quoted(font)}, serif`, 'mmWWiill1');
const evenly = (font) => width(quoted(font), 'iiii') === width(quoted(font), 'WWWW');
let fontsHere = null;

function letterRow(where) {
  const size = LETTERS[where];
  const name = say(`view.${where}`);
  const its = () => state.letters[where] ?? {};
  const put = (change) => set({ letters: { ...state.letters, [where]: { ...its(), ...change } } });
  const fonts = [...new Set([...fontsHere, ...(its().font ? [its().font] : [])])];
  const about = element('small', { role: 'status' });
  const font = element('select', { ariaLabel: say('view.font', { where: name }) }, new Option(say('view.fontUsual'), ''), ...fonts.map((f) => new Option(f, f)), new Option(say('view.fontOther'), '?'));
  font.value = its().font ?? '';
  const other = element('input', { ariaLabel: say('view.fontNameOf', { where: name }), placeholder: say('view.fontName'), hidden: true, spellcheck: false, autocomplete: 'off' });
  font.onchange = () => {
    other.hidden = font.value !== '?';
    about.textContent = '';
    if (other.hidden) put({ font: font.value || undefined });
    else other.focus();
  };
  other.onchange = () => {
    const wanted = other.value.trim();
    if (!wanted) return;
    if (!has(wanted)) { about.textContent = say('view.fontAbsent', { font: wanted }); return; }
    if (![...font.options].some((o) => o.value === wanted)) font.lastChild.before(new Option(wanted, wanted));
    font.value = wanted;
    other.hidden = true;
    about.textContent = evenly(wanted) ? '' : say('view.fontUneven');
    put({ font: wanted });
    font.focus();
  };
  const sizes = [...new Set([...LETTER_SIZES, ...(its().size ? [its().size] : [])])].sort((a, b) => a - b);
  const large = element('select', { ariaLabel: say('view.size', { where: name }), onchange: () => put({ size: Number(large.value) || undefined }) },
    new Option(say('view.sizeUsual', { size: size() }), ''), ...sizes.map((n) => new Option(n, n)));
  large.value = its().size ?? '';
  const sample = element('div', { className: 'sample', textContent: say('view.sample'), ariaHidden: 'true' });
  sample.style.font = `var(--${where}-size)/1.5 var(--${where}-font, ui-monospace), Menlo, Consolas, monospace`;
  sample.style.background = `var(--${where}-paper)`;
  sample.style.color = `var(--${where}-ink)`;
  return element('div', { className: 'letters' }, element('span', { textContent: name }), element('span', {}, font, other, large), sample, about);
}

/** What it is called: in English too, as everybody can read that */
const languageWords = () => [...new Set([say('view.language'), 'Language'])];

/** Without a connection it stays as it is */
async function speak(code) {
  await chooseLanguage(code).then(() => { arrange(); changed(); }, console.error);
  if ($('view').open) show();
  if ($('welcome').open) fillWelcome();
}

function languageRow() {
  const names = languageWords();
  const select = element('select', {
    onchange: async () => {
      const place = select.closest('#language, #menu-language, #welcome-language').id;
      await speak(select.value);
      $(place).replaceChildren(languageRow());
      $(place).querySelector('select').focus();
    },
  }, ...Object.entries(LANGUAGES).map(([code, name]) => new Option(name, code)));
  select.value = language();
  return element('label', { className: 'choice' }, element('span', {}, names[0], ...(names[1] ? [' ', element('small', { textContent: names[1], lang: 'en' })] : [])), select);
}

/** A little of the code as a theme has it @param {Record<string, string>} [colours] in place of its own */
function swatch(name, colours = {}) {
  const word = (kind, textContent) => element('span', { className: `t-${kind}`, textContent });
  const piece = element('span', { className: 'swatch', ariaHidden: 'true' }, word('type', 'int'), ' led = ', word('number', '13'), ';\n', word('comment', '// 0 1 2'));
  piece.dataset.theme = name;
  for (const [property, value] of Object.entries(stylesOf(colours))) piece.style.setProperty(property, value);
  return piece;
}

/** The themes, one's own after the others; and, out of sight until somebody wants them, the colours one by one */
function showColours() {
  const card = (id, name, ...swatches) => element('label', { className: 'theme' },
    element('span', { className: 'swatches' }, ...swatches),
    element('span', {}, element('input', { type: 'radio', name: 'theme', value: id, checked: id === theme(), onchange: () => { chooseTheme(id); showSingle(); } }), element('span', { textContent: name })));
  const themes = [
    ...THEMES.map((name) => card(name, say(`view.theme.${name}`), ...(name === 'auto' ? ['light', 'dark'] : [name]).map((n) => swatch(n)))),
    ...mine().map(({ id, name, base, colours }) => card(id, name, swatch(base, colours))),
  ];
  const does = (id, key, onclick) => element('button', { id, type: 'button', textContent: say(key), onclick });
  const open = $('single')?.open ?? false;
  $('colours').replaceChildren(
    element('h3', { textContent: `${say('view.colours')} ` }, element('small', { textContent: say('view.coloursNote') })),
    element('div', { id: 'themes', role: 'radiogroup', ariaLabel: say('view.colours') }, ...themes),
    element('div', { id: 'theme-does' }, does('theme-share', 'theme.share', shareTheme), does('theme-rename', 'theme.rename', renameTheme), does('theme-remove', 'theme.remove', dropTheme)),
    element('p', { id: 'theme-note', role: 'status' }),
    element('p', { id: 'faint', className: 'faint', role: 'status' }),
    element('details', { id: 'single', open }, element('summary', {}), element('div', {}),
      element('div', { className: 'does-with' }, does('save-theme', 'theme.save', keepTheme), does('all-usual', 'view.coloursUsual', () => { forgetColours(); showSingle(); }))));
  showSingle();
}
/** After there is one more or less; the chosen one has the cursor */
function showThemes(text = '', ...way) {
  showColours();
  $('themes').querySelector(':checked').focus();
  $('theme-note').replaceChildren(text, ...way);
}
const askTheme = (title, name, does) => askName({
  title, label: say('theme.name'), does, name,
  wrong: (n) => (!n ? say('name.empty') : [...n].length > 40 ? say('theme.long') : n !== name && isTaken(n) ? say('name.taken', { name: n }) : ''),
});
async function keepTheme() {
  const name = await askTheme(say('theme.save'), '', say('bar.save'));
  if (!name) return;
  saveTheme(name);
  showThemes(say('theme.saved', { name }));
}
async function renameTheme() {
  const name = await askTheme(say('theme.rename'), chosen().name, say('theme.rename'));
  if (!name) return;
  nameTheme(name);
  showThemes();
}
function dropTheme() {
  const { name } = chosen();
  const back = removeTheme();
  showThemes(say('shelf.removed', { title: name }), ' ', element('button', { type: 'button', textContent: say('shelf.back'), onclick: () => { back(); showThemes(); } }));
}
async function shareTheme() {
  try {
    await navigator.clipboard.writeText(linkToTheme(chosen()));
    $('theme-note').textContent = `${say('theme.copied')}${say('between')}${onlyHere() ? say('note.linkHere') : ''}`;
  } catch (error) {
    $('theme-note').textContent = say('note.linkFailed', { error: error.message });
  }
}

/** Shows the theme in the page's address, when there is one, and asks whether it is wanted @param {(text: string, seconds?: number, way?: [string, () => void]) => void} note */
export function offerTheme(note) {
  try {
    const given = themeInLink();
    if (!given) return false;
    const piece = swatch(given.base, given.colours);
    $('theme-seen').replaceChildren(element('span', { className: 'swatches' }, piece), element('span', { textContent: given.name }));
    $('theme-dialog').showModal();
    $('theme-faint').textContent = faint(piece);
    $('theme-add').onclick = () => {
      const before = theme();
      const name = addTheme(given);
      $('theme-dialog').close();
      if ($('view').open) showThemes();
      note(say('theme.added', { name }), 20, [say('shelf.back'), () => { chooseTheme(before); note(''); }]);
    };
    $('theme-add').focus();
    return true;
  } catch (error) {
    note(error.message, 20);
    return true;
  }
}

function showSingle() {
  $('single').querySelector('div').replaceChildren(...Object.entries(PARTS).map(([group, parts]) => element('section', {}, element('h4', { textContent: say(`view.colourGroup.${group}`) }), ...parts.map((part) => {
    const name = say(`view.colour.${part}`);
    const input = element('input', { type: 'color', value: colourOf(part), oninput: () => { chooseColour(part, input.value); follow(); } });
    const back = element('button', { type: 'button', textContent: '↺', ariaLabel: say('view.colourUsual', { part: name }), title: say('view.colourUsual', { part: name }), onclick: () => { chooseColour(part, null); follow(); input.focus(); } });
    input.dataset.part = part;
    return element('div', { className: 'colour' }, element('label', {}, input, name), back);
  }))));
  follow();
}
/** What goes with each colour: another that follows it, whether it can be put back, and whether all can be read */
function follow() {
  for (const input of $('single').querySelectorAll('input')) {
    const { part } = input.dataset;
    if (input.value !== colourOf(part)) input.value = colourOf(part);
    input.closest('.colour').querySelector('button').hidden = !isOwn(part);
  }
  const its = chosen();
  $('single').querySelector('summary').replaceChildren(`${say('view.eachColour')} `, element('small', { textContent: its ? say('theme.keeps', { name: its.name }) : changes() ? say('view.coloursOwn', { n: changes() }) : '' }));
  $('all-usual').hidden = $('save-theme').hidden = Boolean(its) || !changes();
  $('theme-does').hidden = !its;
  if (its) { // its own picture changes too
    const picture = $('themes').querySelector(':checked')?.closest('.theme').querySelector('.swatch');
    picture?.replaceWith(swatch(its.base, its.colours));
  }
  $('faint').textContent = faint();
}

function show() {
  fontsHere ??= FONTS.filter(has);
  showColours();
  $('language').replaceChildren(languageRow());
  $('letters').replaceChildren(element('h3', { textContent: `${say('view.letters')} ` }, element('small', { textContent: say('view.lettersNote', { larger: key('+'), smaller: key('−') }) })), ...Object.keys(LETTERS).map(letterRow));
  $('modes').replaceChildren(...Object.keys(MODES).map((mode) => element('label', { className: 'mode' },
    element('input', { type: 'radio', name: 'mode', checked: mode === state.mode, onchange: () => { choose(mode); $('modes').querySelector(':checked').focus(); } }),
    element('span', {}, element('strong', { textContent: say(`view.mode.${mode}`) }), element('small', { textContent: say(`view.mode.${mode}About`) })))));
  $('own').hidden = state.mode !== 'custom';
  if ($('own').hidden) return;
  const buttons = BUTTONS.map((name) => {
    const box = element('input', {
      type: 'checkbox', checked: view.bar.includes(name),
      onchange: () => setOwn({ bar: BUTTONS.filter((b) => (b === name ? box.checked : view.bar.includes(b))) }),
    });
    return element('label', { className: 'tick' }, box, ` ${say(['run', 'again', 'state', 'examples', 'watch', 'monitor'].includes(name) ? `view.button.${name}` : `bar.${name}`)}`);
  });
  const anew = (mode) => element('button', { type: 'button', textContent: say('view.anewAs', { mode: say(`view.mode.${mode}`) }), onclick: () => { set({ own: structuredClone(MODES[mode].has), talk: null }); show(); } });
  $('own').replaceChildren(
    ...Object.entries(ITEMS).map(([title, items]) => element('section', {}, element('h3', { textContent: say(`view.${title}`) }), ...Object.entries(items).map(row))),
    element('section', {}, element('h3', { textContent: `${say('view.buttons')} ` }, element('small', { textContent: say('view.buttonsNote') })), element('div', { className: 'ticks' }, ...buttons)),
    element('section', {}, element('h3', { textContent: `${say('view.anew')} ` }, element('small', { textContent: say('view.anewNote') })), element('div', { className: 'anew' }, anew('beginner'), anew('experienced'))));
}

export function openView() {
  show();
  $('view').showModal();
}

// ---- what is in use now, in the line at the bottom, and there to be changed at once

/** A menu of which one is the present one @param {[HTMLButtonElement, boolean, () => void][]} entries */
function fill(menu, name, entries) {
  $(menu).setAttribute('aria-label', name);
  $(menu).replaceChildren(...entries.map(([button, now, then]) => {
    button.setAttribute('role', 'menuitemradio');
    button.setAttribute('aria-checked', now);
    button.autofocus = now;
    button.onclick = async () => {
      $(menu).hidePopover();
      if (!now) await then();
    };
    return button;
  }));
}

$('languages').onbeforetoggle = ({ newState }) => {
  if (newState !== 'open') return;
  fill('languages', languageWords().join(' / '), Object.entries(LANGUAGES).map(([code, name]) => [element('button', { lang: code }, element('span', { textContent: name })), code === language(), () => speak(code)]));
};

$('views').onbeforetoggle = ({ newState }) => {
  if (newState !== 'open') return;
  fill('views', say('menu.view'), Object.keys(MODES).map((mode) => {
    const button = element('button', {}, element('span', {}, element('strong', { textContent: say(`view.mode.${mode}`) }), element('small', { textContent: say(`view.mode.${mode}About`) })));
    button.dataset.sign = mode;
    return [button, mode === state.mode, () => {
      const first = mode === 'custom' && !state.own;
      choose(mode);
      if (first) openView(); // nothing is to be seen of it yet
    }];
  }));
  const more = element('button', { onclick: () => { $('views').hidePopover(); openView(); } }, element('span', { textContent: `${say('menu.view')}…` }));
  more.setAttribute('role', 'menuitem');
  $('views').append(element('hr', {}), more);
};
for (const menu of ['languages', 'views']) walk($(menu));

// ---- the first time: which view to begin with. Without an answer it is the one for beginners

function fillWelcome() {
  $('welcome-language').replaceChildren(languageRow());
  $('welcome-modes').replaceChildren(...['beginner', 'experienced'].map((mode) => {
    const name = element('strong', { textContent: say(`view.mode.${mode}`) });
    name.dataset.sign = mode;
    return element('button', { type: 'button', onclick: () => $('welcome').close(mode) },
      element('img', { src: new URL(`./pictures/${mode}.${language()}.webp`, import.meta.url).href, alt: '', width: 1120, height: 700 }),
      name, element('small', { textContent: say(`view.mode.${mode}About`) }));
  }));
}
$('welcome').onclose = () => set({ mode: $('welcome').returnValue || 'beginner' });

/**
 * @param {() => void} onChange after the page has been arranged anew
 * @param {() => void} onRepaint after it has got other colours
 */
export function startView(onChange, onRepaint) {
  arrange();
  document.body.classList.remove('starting');
  changed = onChange;
  onWindowChange(arrange); // other keys
  startTheme(onRepaint);
  if (!fresh) return;
  fillWelcome();
  $('welcome').showModal();
  $('welcome').focus(); // neither of the two is chosen already
}
