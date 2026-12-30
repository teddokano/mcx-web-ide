// How the page looks and what it calls things: for a first try, for those who know the Arduino IDE, or as
// somebody has put it together. It is the same page each time: only what is shown, where, and in which
// words differs. notes/VIEWS.md says why

const $ = (id) => document.getElementById(id);
const KEY = 'mcx-web-ide.view';
const mac = /^Mac/.test(navigator.platform);
const key = (k, shift = false) => `${shift ? (mac ? '⇧' : 'Shift+') : ''}${mac ? '⌘' : 'Ctrl+'}${k}`;

/** The buttons that can be at the top, in their order. The menu has all of them */
const BUTTONS = {
  verify: '検証', run: '書き込む（動かす）', state: 'ボードの状態', new: '新規', examples: '例', libraries: 'ライブラリ', save: '保存', search: '検索', monitor: 'シリアルモニター',
};

const MODES = {
  beginner: {
    title: 'はじめての人向け',
    about: 'ボードの図と、次にすることの案内が出ます。',
    has: {
      words: 'plain', below: false, size: 15, dense: false, board: true, meaning: true, tries: true, check: true,
      tabs: false, line: false, output: false, monitor: false, serial: false, graph: true, keys: false, bar: [],
    },
  },
  experienced: {
    title: '経験者向け',
    about: 'Arduino IDEに慣れた人に。検証と書き込みのボタン、出力、シリアルモニターが並びます。',
    has: {
      words: 'usual', below: true, size: 14, dense: true, board: false, meaning: false, tries: false, check: true,
      tabs: true, line: true, output: true, monitor: true, serial: true, graph: false, keys: true,
      bar: ['verify', 'run', 'state', 'new', 'examples', 'libraries', 'monitor'],
    },
  },
  custom: { title: 'カスタム', about: '出すものと置き場所を、自分で選びます。' },
};

/** What can be chosen. Without values: to have it or not */
const ITEMS = [
  ['置き場所と文字', [
    { name: 'below', label: '結果とシリアルモニターの場所', values: [[false, '右の列'], [true, 'コードの下']] },
    { name: 'words', label: '言葉', values: [['plain', 'やさしい言葉（動かす、お手本）'], ['usual', 'よく使われる言葉（書き込む、例）']] },
    { name: 'size', label: 'コードの文字の大きさ', values: [12, 13, 14, 15, 16, 18, 20, 24].map((n) => [n, `${n}`]) },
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
  ['キー', [{ name: 'keys', label: `${key('R')}で検証、${key('O')}で開く（ページの再読み込みには使えなくなる）` }]],
];

/** What the page is to be like now: the names are those of MODES' `has` */
export const view = {};
let state = { mode: 'beginner', own: null, talk: null };

/** Only what is known, and of the right kind */
function sound(own) {
  if (!own || typeof own !== 'object') return null;
  const usual = MODES.beginner.has;
  const good = Object.fromEntries(Object.keys(usual).map((n) => [n, typeof own[n] === typeof usual[n] ? own[n] : usual[n]]));
  good.bar = Array.isArray(own.bar) ? Object.keys(BUTTONS).filter((b) => own.bar.includes(b)) : [];
  if (!(good.size >= 8 && good.size <= 40)) good.size = usual.size;
  return good;
}

function read() {
  try {
    const { mode, own, talk } = JSON.parse(localStorage.getItem(KEY)) ?? {};
    state = { mode: mode in MODES ? mode : 'beginner', own: sound(own), talk: typeof talk === 'boolean' ? talk : null };
  } catch { /* damaged: as at first */ }
}

function take() {
  if (state.mode === 'custom' && !state.own) state.mode = 'beginner';
  Object.assign(view, state.mode === 'custom' ? state.own : MODES[state.mode].has, { talk: state.talk });
}
read();
take();

/** One of two ways to say it */
export const say = (plain, usual) => (view.words === 'usual' ? usual : plain);
/** The same text, with the words that others use for two things */
export const inWords = (text) => (view.words === 'usual' ? text.replaceAll('プログラム', 'スケッチ').replaceAll('お手本', '例') : text);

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

/** Puts everything where the view has it */
function arrange() {
  const { below, board, bar, line } = view;
  const desk = board || !below;
  const runAbove = bar.includes('run') || !desk; // there is always one
  $('desk').hidden = $('divider').hidden = !desk;
  $('board').hidden = !board;
  $('go').hidden = runAbove;
  if (runAbove) $('bar-state').before($('run'));
  else $('go').append($('run'));
  for (const name of Object.keys(BUTTONS)) if (name !== 'run') $(`bar-${name}`).hidden = !bar.includes(name);
  $('dock').hidden = $('dock-grip').hidden = !below;
  if (below) $('dock').append($('guide'), $('talk-grip'), $('talk'));
  else $('desk').append($('guide'), $('board-grip'), $('talk'));
  $(bar.length ? 'bar-search' : 'open').after($('title'));
  $('line').hidden = !line;
  if (line) $('line').append($('note'));
  else $('title').after($('note'));
  $('meaning').hidden = !view.meaning;
  $('talk-tools').hidden = !view.serial;
  $('log-box').open = view.output;

  const page = document.body;
  page.classList.toggle('alone', !desk);
  page.classList.toggle('below', below);
  page.classList.toggle('dense', view.dense);
  page.classList.toggle('output', view.output);
  page.style.setProperty('--code-size', `${view.size}px`);

  for (const e of document.querySelectorAll('[data-usual]')) {
    e.dataset.plain ??= e.textContent;
    e.textContent = say(e.dataset.plain, e.dataset.usual);
  }
  // For a beginner the menu stays short
  for (const e of document.querySelectorAll('[data-for=known]')) e.hidden = state.mode === 'beginner';
  for (const e of document.querySelectorAll('kbd[data-if=keys]')) e.hidden = !view.keys;
  $('run').title = key(say('Enter', 'U'));
  $('bar-verify').title = view.keys ? key('R') : '';
  $('bar-monitor').title = key('M', true);
}

/** Whether there is the order of things to show to somebody who has never done it: 1, 2, 3 */
export const showsOrder = () => view.board && !view.below && !view.bar.includes('run');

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

const setOwn = (parts) => set({ own: { ...state.own, ...parts }, ...('monitor' in parts ? { talk: null } : {}) });

function row({ name, label, values }) {
  if (!values) {
    const box = element('input', { type: 'checkbox', checked: view[name], onchange: () => setOwn({ [name]: box.checked }) });
    return element('label', { className: 'tick' }, box, ` ${label}`);
  }
  const select = element('select', { onchange: () => setOwn({ [name]: values[select.selectedIndex][0] }) }, ...values.map(([, text]) => new Option(text)));
  select.selectedIndex = values.findIndex(([value]) => value === view[name]);
  return element('label', { className: 'choice' }, element('span', { textContent: label }), select);
}

function show() {
  $('modes').replaceChildren(...Object.entries(MODES).map(([mode, { title, about }]) => element('label', { className: 'mode' },
    element('input', { type: 'radio', name: 'mode', checked: mode === state.mode, onchange: () => { choose(mode); $('modes').querySelector(':checked').focus(); } }),
    element('span', {}, element('strong', { textContent: title }), element('small', { textContent: about })))));
  $('own').hidden = state.mode !== 'custom';
  if ($('own').hidden) return;
  const buttons = Object.entries(BUTTONS).map(([name, label]) => {
    const box = element('input', {
      type: 'checkbox', checked: view.bar.includes(name),
      onchange: () => setOwn({ bar: Object.keys(BUTTONS).filter((b) => (b === name ? box.checked : view.bar.includes(b))) }),
    });
    return element('label', { className: 'tick' }, box, ` ${label}`);
  });
  const anew = (mode) => element('button', { type: 'button', textContent: `${MODES[mode].title}の形`, onclick: () => { set({ own: structuredClone(MODES[mode].has), talk: null }); show(); } });
  $('own').replaceChildren(
    ...ITEMS.map(([title, items]) => element('section', {}, element('h3', { textContent: title }), ...items.map(row))),
    element('section', {}, element('h3', { textContent: '上に並べるボタン ' }, element('small', { textContent: '置かなくても、どれもメニューにあります' })), element('div', { className: 'ticks' }, ...buttons)),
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
}
