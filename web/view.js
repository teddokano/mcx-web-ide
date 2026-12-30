// How the page looks and what it calls things: for a first try, for those who know the Arduino IDE, or as
// somebody has put it together. It is the same page each time: only what is shown, where, and in which
// words differs. notes/VIEWS.md says why

import { hint, key, onWindowChange } from './keys.js';

const $ = (id) => document.getElementById(id);
const KEY = 'mcx-web-ide.view';

/** The buttons that can be there, in their order. The menu has all of them */
const BUTTONS = {
  verify: '検証', run: '書き込む（動かす）', state: 'ボードの状態', new: '新規', examples: '例', libraries: 'ライブラリ', save: '保存', search: '検索', tidy: '整形', monitor: 'シリアルモニター',
};
/** Those that can be in the bar on the left instead of at the top */
const RAIL = ['bar-new', 'open', 'bar-examples', 'bar-libraries', 'bar-save', 'bar-search', 'bar-tidy'];

const MODES = {
  beginner: {
    title: 'はじめての人向け',
    about: 'ボードの図と、次にすることの案内が出ます。',
    has: {
      words: 'plain', icons: false, rail: false, below: false, size: 15, dense: false, board: true, meaning: true, tries: true, check: true,
      tabs: false, line: false, output: false, monitor: false, serial: false, inside: false, graph: true, keys: false, bar: [],
    },
  },
  experienced: {
    title: '経験者向け',
    about: 'Arduino IDEに慣れた人に。検証と書き込みのボタン、出力、シリアルモニターが並びます。',
    has: {
      words: 'usual', icons: true, rail: true, below: true, size: 14, dense: true, board: false, meaning: false, tries: false, check: true,
      tabs: true, line: true, output: true, monitor: true, serial: true, inside: true, graph: false, keys: true,
      bar: ['verify', 'run', 'state', 'new', 'examples', 'libraries', 'monitor'],
    },
  },
  custom: { title: 'カスタム', about: '出すものと置き場所を、自分で選びます。' },
};

/** What can be chosen. Without values: to have it or not */
const ITEMS = [
  ['置き場所と文字', [
    { name: 'rail', label: '新規、開く、例などのボタンの場所', values: [[false, '上'], [true, '左のバー']] },
    { name: 'below', label: '結果とシリアルモニターの場所', values: [[false, '右の列'], [true, 'コードの下']] },
    { name: 'inside', label: 'ボードに送る文字を打つ所', values: [[false, '下の欄'], [true, '届いた文字のすぐ下']] },
    { name: 'words', label: '言葉', values: [['plain', 'やさしい言葉（動かす、お手本）'], ['usual', 'よく使われる言葉（書き込む、例）']] },
    { name: 'icons', label: 'ボタンをアイコンにする（名前は、カーソルを乗せると出る）' },
    { name: 'dense', label: 'コードの行の間をつめる' },
  ]],
  ['出すもの', [
    { name: 'board', label: 'ボードの図' },
    { name: 'meaning', label: 'カーソルの所のコードの意味' },
    { name: 'tries', label: 'お手本の「やってみよう」' },
    { name: 'check', label: '書いている間の、間違いの知らせ' },
    { name: 'tabs', label: 'ファイルのタブを、1つのときも' },
    { name: 'line', label: '下の行（カーソルの位置、コアの版と設定）' },
    { name: 'output', label: 'コンパイラーの出力を、うまくいったときも' },
    { name: 'monitor', label: 'シリアルモニターを、いつも' },
    { name: 'serial', label: 'シリアルモニターの操作（速さ、改行、時刻など）' },
    { name: 'graph', label: '数が届いたら、すぐグラフに' },
  ]],
  ['キー', [{ name: 'keys', label: `Arduino IDEと同じキー（${key('R')}で検証、${key('O')}で開くなど。${key('R')}は、ページの再読み込みに使えなくなる）` }]],
];

/** Where the letters can be chosen, whichever the view: their names there, and the size at first */
const LETTERS = {
  code: { plain: 'コード', usual: 'コード', size: () => view.size },
  log: { plain: '結果と案内', usual: '出力と案内', size: () => 12 },
  serial: { plain: 'ボードからの文字', usual: 'シリアルモニタ', size: () => 13 },
};
const LETTER_SIZES = [9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32];
/** Fonts whose letters are all as wide: those that are there can be chosen */
const FONTS = ['SF Mono', 'Menlo', 'Monaco', 'Consolas', 'Cascadia Code', 'Cascadia Mono', 'Courier New', 'DejaVu Sans Mono', 'Liberation Mono',
  'Ubuntu Mono', 'Noto Sans Mono', 'Source Code Pro', 'Fira Code', 'Fira Mono', 'JetBrains Mono', 'IBM Plex Mono', 'Roboto Mono', 'Hack', 'Inconsolata',
  'Osaka-Mono', 'MS Gothic', 'BIZ UDGothic', 'UDEV Gothic', 'HackGen', 'PlemolJP', 'Cica', 'Ricty Diminished', 'Myrica M', 'Source Han Code JP',
  'M PLUS 1 Code', 'Noto Sans Mono CJK JP'];

/** What the page is to be like now: the names are those of MODES' `has` */
export const view = {};
let state = { mode: 'beginner', own: null, talk: null, folded: false, verbose: false, letters: {} };

/** Only what is known, and of the right kind */
function sound(own) {
  if (!own || typeof own !== 'object') return null;
  const usual = MODES.beginner.has;
  const good = Object.fromEntries(Object.keys(usual).map((n) => [n, typeof own[n] === typeof usual[n] ? own[n] : usual[n]]));
  good.bar = Array.isArray(own.bar) ? Object.keys(BUTTONS).filter((b) => own.bar.includes(b)) : [];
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
    const { mode, own, talk, folded, verbose, letters } = JSON.parse(localStorage.getItem(KEY)) ?? {};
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
}
read();
take();

/** One of two ways to say it */
export const say = (plain, usual) => (view.words === 'usual' ? usual : plain);
/** Without the ー at their ends, as the Arduino IDE has them */
const ENDS = { コンパイラー: 'コンパイラ', シリアルモニター: 'シリアルモニタ', フォルダー: 'フォルダ', ブラウザー: 'ブラウザ', メモリー: 'メモリ' };
/** What is in 「」 is the name of something, often one that somebody has given it: it stays */
const swap = (text, words) => (view.words === 'usual' ? text.replace(new RegExp(`「[^」]*」|${Object.keys(words).join('|')}`, 'g'), (w) => words[w] ?? w) : text);
const cut = (text) => swap(text, ENDS);
/** The same text, with the words that others use for the same things */
export const inWords = (text) => swap(text, { プログラム: 'スケッチ', お手本: '例', ...ENDS });

export const modeTitle = () => MODES[state.mode].title;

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
  for (const name of Object.keys(BUTTONS)) if (name !== 'run') $(`bar-${name}`).hidden = !bar.includes(name);
  // What has a button of its own at the top is not in 'open' once more
  $('new').hidden = bar.includes('new');
  $('first-examples').hidden = bar.includes('examples');
  $('dock').hidden = $('dock-grip').hidden = !below;
  if (below) $('dock').append($('guide'), $('talk-grip'), $('talk'));
  else $('desk').append($('guide'), $('board-grip'), $('talk'));
  const tools = RAIL.map($);
  if (rail) $('rail').append(...tools);
  else $('bar-state').after(...tools);
  $('rail').hidden = !railed;
  $('rail-toggle').hidden = !rail;
  $('rail-toggle').textContent = railed ? 'バーを隠す' : say('バーを出す', 'バーを表示');
  $('rail-toggle').setAttribute('aria-expanded', railed);
  (railed ? $('rail') : $('bar-verify').parentElement).prepend($('rail-toggle')); // the same place on the screen
  $(rail ? 'bar-state' : bar.length ? 'bar-tidy' : 'open').after($('title'));
  $('line').hidden = !line;
  if (line) $('line').append($('note'));
  else $('title').after($('note'));
  $('meaning').hidden = !view.meaning;
  $('talk-tools').hidden = !view.serial;
  $('log-box').open = view.output;
  $('verbose').hidden = !view.output;
  $('verbose').setAttribute('aria-pressed', view.verbose);
  $('talk').classList.toggle('inside', view.inside);
  $(view.inside ? 'monitor' : 'talk').append($('send'));
  $('input').placeholder = view.inside ? say('ボードに送る文字（Enterで送る）', '送信する文字（Enterで送信）') : say('ボードに送る文字', '送信する文字');

  const page = document.body;
  page.classList.toggle('alone', !desk);
  page.classList.toggle('railed', railed);
  page.classList.toggle('below', below);
  page.classList.toggle('dense', view.dense);
  page.classList.toggle('output', view.output);
  for (const [where, { size }] of Object.entries(LETTERS)) {
    const its = state.letters[where] ?? {};
    page.style.setProperty(`--${where}-size`, `${its.size ?? size()}px`);
    if (its.font) page.style.setProperty(`--${where}-font`, quoted(its.font));
    else page.style.removeProperty(`--${where}-font`);
  }

  for (const e of document.querySelectorAll('[data-usual]')) {
    e.dataset.plain ??= e.textContent;
    e.textContent = say(e.dataset.plain, e.dataset.usual);
  }
  for (const name of ['aria-label', 'placeholder']) {
    for (const e of document.querySelectorAll(`[data-usual-${name}]`)) {
      if (!e.hasAttribute(`data-plain-${name}`)) e.setAttribute(`data-plain-${name}`, e.getAttribute(name));
      e.setAttribute(name, e.getAttribute(`data-${say('plain', 'usual')}-${name}`));
    }
  }
  // For a beginner the menu stays short
  for (const e of document.querySelectorAll('[data-for=known]')) e.hidden = state.mode === 'beginner';
  for (const e of document.querySelectorAll('kbd[data-keys]')) {
    e.textContent = hint(e.dataset.keys, view.keys);
    e.hidden = !e.textContent;
  }
  page.classList.toggle('icons', view.icons);
  if (view.icons) $('graph').after($('talk-tools')); // what comes and goes is first, so that nothing moves
  else $('talk').firstElementChild.after($('talk-tools'));
  const names = { 'rail-toggle': 'rail', 'bar-verify': 'verify', 'bar-new': 'new', open: 'open', 'bar-libraries': 'libraries', 'bar-save': 'save', 'bar-search': 'find', 'bar-tidy': 'tidy', 'bar-monitor': 'monitor' };
  const hints = {
    run: say(key('Enter'), hint('run')), 'bar-state': say('ボードを選び直す', 'ボードの選択'),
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

function row({ name, label, values }) {
  if (!values) {
    const box = element('input', { type: 'checkbox', checked: view[name], onchange: () => setOwn({ [name]: box.checked }) });
    return element('label', { className: 'tick' }, box, ` ${cut(label)}`);
  }
  const select = element('select', { onchange: () => setOwn({ [name]: values[select.selectedIndex][0] }) }, ...values.map(([, text]) => new Option(text)));
  select.selectedIndex = values.findIndex(([value]) => value === view[name]);
  return element('label', { className: 'choice' }, element('span', { textContent: cut(label) }), select);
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
  const { plain, usual, size } = LETTERS[where];
  const name = say(plain, usual);
  const its = () => state.letters[where] ?? {};
  const put = (change) => set({ letters: { ...state.letters, [where]: { ...its(), ...change } } });
  const fonts = [...new Set([...fontsHere, ...(its().font ? [its().font] : [])])];
  const about = element('small', { role: 'status' });
  const font = element('select', { ariaLabel: `${name}のフォント` }, new Option('標準のフォント', ''), ...fonts.map((f) => new Option(f, f)), new Option('ほかのフォント…', '?'));
  font.value = its().font ?? '';
  const other = element('input', { ariaLabel: `${name}のフォントの名前`, placeholder: 'フォントの名前', hidden: true, spellcheck: false, autocomplete: 'off' });
  font.onchange = () => {
    other.hidden = font.value !== '?';
    about.textContent = '';
    if (other.hidden) put({ font: font.value || undefined });
    else other.focus();
  };
  other.onchange = () => {
    const wanted = other.value.trim();
    if (!wanted) return;
    if (!has(wanted)) { about.textContent = `「${wanted}」は、このパソコンに見つかりません。`; return; }
    if (![...font.options].some((o) => o.value === wanted)) font.lastChild.before(new Option(wanted, wanted));
    font.value = wanted;
    other.hidden = true;
    about.textContent = evenly(wanted) ? '' : '文字ごとに幅が違うフォントなので、桁はそろいません。';
    put({ font: wanted });
    font.focus();
  };
  const sizes = [...new Set([...LETTER_SIZES, ...(its().size ? [its().size] : [])])].sort((a, b) => a - b);
  const large = element('select', { ariaLabel: `${name}の文字の大きさ`, onchange: () => put({ size: Number(large.value) || undefined }) },
    new Option(`標準（${size()}）`, ''), ...sizes.map((n) => new Option(n, n)));
  large.value = its().size ?? '';
  const sample = element('div', { className: 'sample', textContent: 'int led = 13; // 点灯 0O 1lI', ariaHidden: 'true' });
  sample.style.font = `var(--${where}-size)/1.5 var(--${where}-font, ui-monospace), Menlo, Consolas, monospace`;
  return element('div', { className: 'letters' }, element('span', { textContent: name }), element('span', {}, font, other, large), sample, about);
}

function show() {
  fontsHere ??= FONTS.filter(has);
  $('letters').replaceChildren(element('h3', { textContent: say('文字 ', 'フォント ') }, element('small', { textContent: `どの画面でも同じ。ページ全体は${key('+')}と${key('−')}で変わります` })), ...Object.keys(LETTERS).map(letterRow));
  $('modes').replaceChildren(...Object.entries(MODES).map(([mode, { title, about }]) => element('label', { className: 'mode' },
    element('input', { type: 'radio', name: 'mode', checked: mode === state.mode, onchange: () => { choose(mode); $('modes').querySelector(':checked').focus(); } }),
    element('span', {}, element('strong', { textContent: title }), element('small', { textContent: cut(about) })))));
  $('own').hidden = state.mode !== 'custom';
  if ($('own').hidden) return;
  const buttons = Object.entries(BUTTONS).map(([name, label]) => {
    const box = element('input', {
      type: 'checkbox', checked: view.bar.includes(name),
      onchange: () => setOwn({ bar: Object.keys(BUTTONS).filter((b) => (b === name ? box.checked : view.bar.includes(b))) }),
    });
    return element('label', { className: 'tick' }, box, ` ${cut(label)}`);
  });
  const anew = (mode) => element('button', { type: 'button', textContent: `${MODES[mode].title}の形`, onclick: () => { set({ own: structuredClone(MODES[mode].has), talk: null }); show(); } });
  $('own').replaceChildren(
    ...ITEMS.map(([title, items]) => element('section', {}, element('h3', { textContent: title }), ...items.map(row))),
    element('section', {}, element('h3', { textContent: '並べるボタン ' }, element('small', { textContent: '置かなくても、どれもメニューにあります' })), element('div', { className: 'ticks' }, ...buttons)),
    element('section', {}, element('h3', { textContent: '選び直す ' }, element('small', { textContent: 'ここで選んだものは消えます' })), element('div', { className: 'anew' }, anew('beginner'), anew('experienced'))));
}

export function openView() {
  show();
  $('view').showModal();
}

/** @param {() => void} onChange after the page has been arranged anew */
export function startView(onChange) {
  arrange();
  changed = onChange;
  onWindowChange(arrange); // other keys
}
