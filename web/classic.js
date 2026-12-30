// The page as it was until the end of 2026: see notes/BEGINNER_UI.md
import { Editor } from './editor.js';
import { LIBRARY_LIST } from './config.js';
import { ExampleList, FIRST_SKETCH, firstSketch } from './examples.js';
import { characterAt, explain } from './explain.js';
import { FindBar } from './find.js';
import { NAME, openSketch, readFolder, saveSketch } from './files.js';
import { boardIsHere, chooseBoard, writeSketch } from './flash.js';
import { SOURCE } from './kinds.js';
import { fit, isOpen, onPanel, openPanel } from './classic-layout.js';
import { compareVersions, folderOf } from './library.js';
import { coreOf, librariesOf, optionsOf, withCore, withLibraries, withOptions } from './project.js';
import { Plotter } from './plotter.js';
import { SerialMonitor } from './serial.js';
import { linkTo, sketchInLink } from './share.js';

const $ = (id) => document.getElementById(id);
const BOARD_ID = 'frdm_mcxa153';
const STEPS = { compile: 'コンパイル', library: 'ライブラリのコンパイル', link: 'リンク', size: '大きさを確認', crash: 'ツールの実行' };
const OPERATIONS = { Fill: '読み出し', Erase: '消去', Program: '書き込み', Verify: '照合' };
const EMPTY = 'void setup() {\n  \n}\n\nvoid loop() {\n  \n}\n';

/** Under the editor: what opening, saving, sharing and the libraries have to say */
const say = (text) => { $('edit-status').textContent = text; };

/**
 * Under the buttons to write and build: what goes on, or has come of it
 * @param {'idle' | 'busy' | 'ok' | 'bad'} kind
 */
function status(kind, text, detail = '') {
  $('result').dataset.kind = kind;
  if ($('status-text').textContent !== text) $('status-text').textContent = text; // or a screen reader says it again
  $('status-detail').textContent = detail;
  for (const id of ['progress', 'next-serial', 'choose-again']) $(id).hidden = true;
}

/** Below that; total: null when it is not known */
function progress(done, total) {
  $('progress').hidden = false;
  if (total) Object.assign($('progress'), { max: total, value: Math.min(done, total) });
  else $('progress').removeAttribute('value');
}

let working = false;
function busy(on) {
  working = on;
  for (const id of ['build', 'write', 'choose', 'choose-again']) $(id).disabled = on;
}
const cancelled = (error) => error.name === 'AbortError' || error.name === 'NotFoundError'; // the browser's own list was closed

// ---- the sketch

/**
 * core: the version of the core it is built with; options: the choices of the board's menus that are
 * not the default, as { opt: 'os' }; libraries: those added to it, as
 * { name, version, key in the browser's storage, dependency: another needs it, dir: where the
 * sketch's folder has a copy, for one that came from a .zip }; project: its sketch.yaml, as in the folder;
 * folder: where it was opened from or saved to; changed: not saved there since
 */
let sketch = null;
let editors = {};
let current = null;

/** In the browser's own storage, so that closing the page loses nothing */
function keep() {
  const { folder, ...rest } = sketch;
  try {
    localStorage.setItem('sketch', JSON.stringify(rest));
  } catch (error) {
    $('saved').textContent = `ブラウザーに自動保存できません: ${error.message}`;
    return;
  }
  const { changed } = sketch;
  $('saved').textContent = !folder ? 'ブラウザーに自動保存' : changed ? `フォルダー「${folder.name}」に未保存` : `フォルダー「${folder.name}」に保存済み`;
  $('saved').title = `ページを閉じても、続きはこのブラウザーに残ります。${folder && !changed ? '' : '「保存」で、パソコンのフォルダーに保存します。'}`;
}

function edited() {
  sketch.changed = true;
  keep();
}

function load({ name, files, core = null, options = null, libraries = [], project = null, projectFile = 'sketch.yaml', folder = null, changed = false }) {
  const main = `${name}.ino`;
  const rest = Object.keys(files).filter((f) => f !== main).sort();
  sketch = {
    name, files: Object.fromEntries([main, ...rest].map((f) => [f, files[f]])),
    core: core ?? coreOf(project, BOARD_ID) ?? newest,
    options: options ?? Object.fromEntries(Object.entries(optionsOf(project, BOARD_ID)).filter(([menu]) => menu in MENUS)),
    libraries, project, projectFile, folder, changed,
  };
  editors = {};
  $('name').value = name;
  $('editor').replaceChildren();
  for (const file of Object.keys(sketch.files)) addEditor(file);
  show(main);
  keep();
  clearResult();
  say('');
  if (!working) showGuide();
  showCore();
  showLibraries();
  followSpeed();
}

const find = new FindBar($('find'), () => editors[current]);
$('search').onclick = () => find.show();
new ResizeObserver(fit).observe(document.querySelector('main')); // with a bar opened there is less room
document.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
  const here = $('editor').contains(document.activeElement) || $('find').contains(document.activeElement);
  if (e.key === 'f' && !e.shiftKey && here) { e.preventDefault(); find.show(); } // elsewhere it is the browser's
  if (e.key.toLowerCase() === 'g' && find.open) { e.preventDefault(); find.step(e.shiftKey ? -1 : 1); }
});

function clearResult() {
  for (const id of ['log', 'usage', 'downloads']) $(id).replaceChildren();
  $('log-box').hidden = true;
}

function addEditor(file) {
  editors[file] = new Editor({
    value: sketch.files[file],
    label: file,
    onInput: (text) => { sketch.files[file] = text; edited(); find.refresh(); },
  });
  $('editor').append(editors[file].element);
}

function show(file) {
  editors[current]?.showMatches([]);
  current = file;
  for (const [f, editor] of Object.entries(editors)) editor.element.hidden = f !== file;
  const button = (text, attributes, onclick) => Object.assign(document.createElement('button'), { textContent: text, onclick, ...attributes });
  $('tabs').replaceChildren(
    ...Object.keys(sketch.files).map((f) => {
      const tab = button(f, {}, () => show(f));
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', f === file);
      return tab;
    }),
    button('＋', { title: 'ファイルを追加' }, addFile),
    ...(file === `${sketch.name}.ino` ? [] : [button('外す', { title: `${file} をスケッチから外す` }, removeFile)]));
  find.refresh();
}

function addFile() {
  const file = prompt('ファイルの名前（.ino、.h、.cppなど）')?.trim();
  if (!file) return;
  if (!SOURCE.test(file)) say(`使えない名前です: ${file}`);
  else if (Object.keys(sketch.files).some((f) => f.toLowerCase() === file.toLowerCase())) say(`同じ名前のファイルがあります: ${file}`);
  else {
    sketch.files[file] = '';
    addEditor(file);
    show(file);
    edited();
  }
}

function removeFile() {
  if (!confirm(`${current} をスケッチから外しますか？${sketch.folder ? 'フォルダーの中のファイルは残ります。' : ''}`)) return;
  delete sketch.files[current];
  editors[current].element.remove();
  delete editors[current];
  show(`${sketch.name}.ino`);
  edited();
}

// ---- the core's version

/** Those that this page has, the newest first. A new sketch gets the newest release */
const versions = await fetch(`./sdk/${BOARD_ID}/versions.json`).then((r) => (r.ok ? r.json() : [])).catch(() => []);
versions.sort(compareVersions).reverse();
const newest = versions.find((v) => !v.includes('-')) ?? versions[0] ?? null;

function showCore() {
  const { core } = sketch;
  const list = versions.map((v) => new Option(v, v));
  if (!versions.includes(core)) list.unshift(new Option(core ? `${core}（この画面にありません）` : 'ありません', core ?? ''));
  $('core').replaceChildren(...list);
  $('core').value = core ?? '';
  showSettings();
  loading = loadExamples().catch((error) => say(error.message));
}

$('core').onchange = () => {
  sketch.core = $('core').value;
  edited();
  showCore();
};

// ---- the board's menus

/** What is not as usual, while the panel with the settings is closed */
function showSettings() {
  const { core, options } = sketch;
  const newer = core && newest && compareVersions(newest, core) > 0;
  const unusual = [
    ...(core === newest ? [] : [`コア${core ?? 'なし'}${newer ? `（新しい版${newest}があります）` : ''}`]),
    ...Object.entries(options).map(([menu, value]) => `${MENUS[menu].label}: ${MENUS[menu].values[value] ?? value}`),
  ];
  $('settings-text').textContent = `このスケッチの設定　${unusual.join('、')}`;
  $('settings-note').hidden = unusual.length === 0 || isOpen('edit');
}
$('settings-open').onclick = () => openPanel('edit', 'core');

const MENUS = {
  opt: { label: '最適化', values: { o2: '速さ優先（-O2）', os: '小ささ優先（-Os）' } },
  eeprom: { label: 'EEPROM', values: { on: 'あり（1KB）', off: 'なし' } },
};

/** @param {Record<string, Record<string, string>>} menus of the core's version, with its own names of the choices */
function showOptions(menus) {
  $('options').replaceChildren(...Object.entries(menus).filter(([menu]) => menu in MENUS).map(([menu, values]) => {
    const [first] = Object.keys(values); // the default
    const select = Object.assign(document.createElement('select'), { id: `option-${menu}` });
    select.append(...Object.entries(values).map(([v, name]) => new Option(MENUS[menu].values[v] ?? name, v)));
    select.value = sketch.options[menu] in values ? sketch.options[menu] : first;
    select.onchange = () => {
      const { [menu]: old, ...rest } = sketch.options;
      sketch.options = select.value === first ? rest : { ...rest, [menu]: select.value };
      edited();
      showSettings();
    };
    const label = document.createElement('label');
    label.append(`${MENUS[menu].label} `, select);
    return label;
  }));
}

// ---- new, open, save

const mayLeave = () => !sketch.changed || confirm('いまのスケッチは、フォルダーに保存していません。破棄しますか？');

$('name').onchange = () => {
  const name = $('name').value.trim();
  const main = `${name}.ino`;
  if (name === sketch.name) return;
  if (!NAME.test(name) || main in sketch.files) {
    say(`使えない名前です: ${name}（英数字と _ - . だけ）`);
    $('name').value = sketch.name;
    return;
  }
  const { [`${sketch.name}.ino`]: text, ...rest } = sketch.files;
  load({ ...sketch, name, files: { [main]: text, ...rest }, changed: true });
};

$('new').onclick = () => {
  if (mayLeave()) load({ name: 'sketch', files: { 'sketch.ino': EMPTY } });
};

$('open').onclick = async () => {
  if (!mayLeave()) return;
  try {
    const opened = await openSketch();
    load({ ...opened, libraries: await readLibraries(opened) });
    say('開きました。');
  } catch (error) {
    if (!cancelled(error)) say(error.message);
  }
};

async function save() {
  const saving = sketch;
  const { core, options, libraries } = saving;
  const files = { ...saving.files }; // typing may go on meanwhile
  let { project } = saving;
  const what = ['コアの版', ...(Object.keys(options).length ? ['設定'] : []), ...(libraries.length ? ['ライブラリ'] : [])].join('・');
  let note = core ? `${what}は${saving.projectFile}に書きました。` : '';
  try {
    let text = project;
    if (core && coreOf(text, BOARD_ID) !== core) text = withCore(text, BOARD_ID, core);
    if (text !== null) text = withLibraries(withOptions(text, BOARD_ID, Object.keys(MENUS), options), BOARD_ID, libraries);
    project = text;
  } catch (error) {
    note = `${what}は${saving.projectFile}に書けませんでした: ${error.message}`;
  }
  try {
    const written = project === null ? { ...files } : { ...files, [saving.projectFile]: project };
    for (const { dir, key } of libraries) {
      const copy = dir && await library('files', key);
      for (const [f, data] of Object.entries(copy || {})) written[`${dir}/${f}`] = data;
    }
    const folder = await saveSketch({ ...saving, files: written }, (name) => confirm(`「${name}」というフォルダーがあります。中の同じ名前のファイルを置き換えますか？`));
    if (!folder) return;
    saving.folder = folder;
    saving.project = project;
    const names = Object.keys(saving.files);
    saving.changed = saving.core !== core || saving.options !== options || saving.libraries !== libraries || names.length !== Object.keys(files).length || names.some((f) => files[f] !== saving.files[f]);
    if (saving !== sketch) return;
    keep();
    say(`保存しました。${note}`);
  } catch (error) {
    if (!cancelled(error)) say(`保存できません: ${error.message}`);
  }
}
$('save').onclick = save;

const KEYS = { s: 'save', b: 'build', u: 'write' }; // with Ctrl or ⌘
const withKey = (key) => (/^Mac/.test(navigator.platform) ? `⌘${key.toUpperCase()}` : `Ctrl+${key.toUpperCase()}`);
$('save').title = `フォルダーに保存する（${withKey('s')}）`;
$('build').title = `書き込まずに、誤りがないかを確かめる（${withKey('b')}）`;
$('write').title = `ビルドして、ボードに書き込む（${withKey('u')}）`;
$('search').title = withKey('f');
document.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || !(e.key in KEYS)) return;
  e.preventDefault();
  if (!e.repeat && !document.querySelector('dialog[open]')) $(KEYS[e.key]).click();
});

// ---- share

const HERE_ONLY = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

$('share').onclick = async () => {
  const { libraries } = sketch;
  try {
    const link = await linkTo(sketch);
    await navigator.clipboard.writeText(link);
    const left = libraries.filter((l) => l.dir).map((l) => l.name);
    say([
      `このスケッチを開くリンクをコピーしました（${link.length.toLocaleString()}文字）。`,
      left.length ? `zipで追加したライブラリ（${left.join('、')}）は入っていません。` : '',
      link.length > 8000 ? '長いので、送り方によっては途中で切れます。' : '',
      HERE_ONLY ? 'いまの画面はこのコンピューターの中だけのものなので、ほかの人は開けません。' : '',
    ].join(''));
  } catch (error) {
    say(`リンクをコピーできません: ${error.message}`);
  }
};

async function openLink() {
  try {
    const shared = await sketchInLink();
    if (!shared || !mayLeave()) return;
    load({ ...shared, changed: true });
    say('リンクのスケッチを開きました。知らない人のものは、書き込む前に中身を確かめてください。');
  } catch (error) {
    say(error.message);
  }
}
window.addEventListener('hashchange', openLink);

// ---- libraries

const libraryWorker = new Worker(new URL('./library-worker.js', import.meta.url), { type: 'module' });
const asked = new Map();
let lastQuestion = 0;
libraryWorker.onmessage = ({ data: { id, result, error } }) => {
  const [resolve, reject] = asked.get(id);
  asked.delete(id);
  if (error === undefined) resolve(result);
  else reject(new Error(error));
};
/** Has library-worker.js do something: see its operations */
const library = (op, ...args) => new Promise((resolve, reject) => {
  asked.set(++lastQuestion, [resolve, reject]);
  libraryWorker.postMessage({ id: lastQuestion, op, args });
});

/** Those that the sketch.yaml of an opened folder names */
async function readLibraries({ project, folder }) {
  return Promise.all(librariesOf(project, BOARD_ID).map(async (l) => {
    if (!l.dir) return { ...l, key: `${l.name}@${l.version}` };
    const name = l.dir.split('/').at(-1);
    const files = await readFolder(folder, l.dir);
    if (!files) return { name, version: '?', key: `?${l.dir}`, dir: l.dir }; // kept, and said when it is built
    return { ...await library('addFiles', files, { name, version: '0.0.0' }), dir: l.dir };
  }));
}

function setLibraries(libraries) {
  sketch.libraries = libraries;
  edited();
  showLibraries();
}

let described = {}; // what library-worker.js says of the sketch's, by key
let updates = {}; // the newer versions there are, by name

async function showLibraries({ lookForUpdates = true } = {}) {
  const { libraries } = sketch;
  $('library-list').replaceChildren(...libraries.map((l) => {
    const chip = Object.assign(document.createElement('span'), { className: l.dependency ? 'chip dependency quiet' : 'chip' });
    chip.append(`${l.name} ${l.version}`);
    if (updates[l.name] && compareVersions(updates[l.name], l.version) > 0)
      chip.append(Object.assign(document.createElement('button'), { textContent: `${updates[l.name]}に更新`, ariaLabel: `${l.name}を${updates[l.name]}に更新`, onclick: () => updateLibrary(l) }));
    if (l.dependency) chip.title = 'ほかのライブラリに必要なもの';
    else chip.append(Object.assign(document.createElement('button'), { textContent: '外す', ariaLabel: `${l.name}を外す`, onclick: () => removeLibrary(l.name) }));
    return chip;
  }));
  $('libraries').hidden = libraries.length === 0;
  const found = await library('describe', libraries.map((l) => l.key));
  if (libraries !== sketch.libraries) return;
  described = Object.fromEntries(libraries.map((l, i) => [l.key, found[i]]));
  showExamples();
  if (!lookForUpdates) return;
  const newer = await library('updates', libraries).catch(() => ({})); // no connection: nothing to say
  if (libraries !== sketch.libraries || !Object.keys(newer).length) return;
  updates = newer;
  showLibraries({ lookForUpdates: false });
}

async function updateLibrary({ name, dependency }) {
  const { libraries } = sketch;
  const version = updates[name];
  say(`${name} ${version} を取得中…`);
  try {
    const now = await library('add', name, version, libraries);
    if (libraries !== sketch.libraries) return;
    if (dependency) now.find((l) => l.name === name).dependency = true;
    setLibraries(now);
    say(`${name}を${version}に更新しました。動かないときは、「ライブラリ」で前の版を選ぶと戻せます。`);
  } catch (error) {
    say(`${name}を更新できません: ${error.message}`);
  }
}

/** Removes it, and those that were there only for it */
function removeLibrary(name) {
  const rest = sketch.libraries.filter((l) => l.name !== name);
  const needed = new Set();
  const need = (l) => {
    for (const d of described[l.key]?.depends ?? []) {
      if (needed.has(d)) continue;
      needed.add(d);
      const other = sketch.libraries.find((o) => o.name === d);
      if (other) need(other);
    }
  };
  rest.filter((l) => !l.dependency).forEach(need);
  const removed = sketch.libraries.find((l) => l.name === name);
  setLibraries([...rest.filter((l) => !l.dependency || needed.has(l.name)), ...(needed.has(name) ? [{ ...removed, dependency: true }] : [])]);
  say(needed.has(name) ? `${name}は、ほかのライブラリに必要なので残します。` : `${name}を外しました。`);
}

const librarySays = (text) => { $('library-status').textContent = text; };

function added(libraries, message) {
  setLibraries(libraries);
  navigator.storage?.persist?.(); // so that the browser does not clear them by itself when room is short
  librarySays(message);
}

async function addLibrary(name, version, button) {
  const { libraries } = sketch;
  button.disabled = true;
  librarySays(`${name} ${version} を取得中…`);
  try {
    const now = await library('add', name, version, libraries);
    if (libraries !== sketch.libraries) return;
    const more = now.filter((l) => l.name !== name && !libraries.some((o) => o.key === l.key)).map((l) => l.name);
    added(now, `${name} ${version} を追加しました。${more.length ? `必要な${more.join('、')}も入れました。` : ''}`);
  } catch (error) {
    librarySays(`追加できません: ${error.message}`);
  } finally {
    button.disabled = false;
  }
}

let query = null;

async function searchLibraries() {
  const text = $('library-query').value.trim();
  if (text === query) return;
  query = text;
  $('library-results').replaceChildren();
  librarySays('');
  if (!text) return;
  librarySays('探しています…（1日の最初だけ、約6MBの一覧を読み込みます）');
  let answer;
  try {
    answer = await library('search', text);
  } catch (error) {
    if (text === query) { librarySays(error.message); query = null; }
    return;
  }
  if (text !== query) return; // more has been typed
  librarySays(answer.total > answer.found.length ? `${answer.total}件のうち${answer.found.length}件` : `${answer.total}件`);
  const element = (tag, properties, ...children) => {
    const e = Object.assign(document.createElement(tag), properties);
    e.append(...children);
    return e;
  };
  $('library-results').replaceChildren(...answer.found.map((l) => {
    const choice = element('select', { ariaLabel: `${l.name}の版` }, ...l.versions.map((v) => new Option(v.version, v.version)));
    const stable = l.versions.find((v) => !v.version.includes('-'));
    if (stable) choice.value = stable.version;
    const button = element('button', { textContent: '追加', ariaLabel: `${l.name}を追加`, onclick: () => addLibrary(l.name, choice.value, button) });
    const notes = [];
    if (bundled.includes(l.name)) notes.push('コアに同梱されています。追加しなくても使えます。');
    else if (!l.fits) notes.push(`このボード用とは書かれていません（${l.architectures.join('、')}用）。`);
    return element('li', {},
      element('div', { className: 'about' },
        element('strong', { textContent: l.name }), ` ${l.author}`,
        element('p', { className: 'quiet', textContent: l.sentence }),
        ...notes.map((n) => element('p', { className: 'warning', textContent: n }))),
      choice, button);
  }));
}

function openLibraries(text = null) {
  if (!LIBRARY_LIST) { $('library-dialog').showModal(); return; }
  if (text !== null) $('library-query').value = text;
  $('library-dialog').showModal();
  $('library-query').select();
  searchLibraries();
}

let typing = null;
$('library-query').oninput = () => { clearTimeout(typing); typing = setTimeout(searchLibraries, 250); };
$('add-library').onclick = () => openLibraries();
if (!LIBRARY_LIST) {
  $('library-query').hidden = true;
  librarySays('ライブラリの.zipを選んでください。GitHubなら「Code → Download ZIP」や「Releases」にあります。');
}
$('library-close').onclick = () => $('library-dialog').close();
$('library-zip').onchange = async () => {
  const [file] = $('library-zip').files;
  $('library-zip').value = '';
  if (!file) return;
  const { libraries } = sketch;
  try {
    const l = await library('addFiles', new Uint8Array(await file.arrayBuffer()), { name: file.name.replace(/\.zip$/i, ''), version: '0.0.0' });
    if (libraries !== sketch.libraries) return;
    const [{ depends }] = await library('describe', [l.key]);
    const missing = depends.filter((d) => !bundled.includes(d) && !libraries.some((o) => o.name === d));
    added([...libraries.filter((o) => o.name !== l.name), { ...l, dir: `libraries/${folderOf(l.name)}` }],
      `${l.name} ${l.version} を追加しました。スケッチを保存すると、フォルダーに写しも入ります。${missing.length ? `次も要ります: ${missing.join('、')}` : ''}`);
  } catch (error) {
    librarySays(`${file.name} を追加できません: ${error.message}`);
  }
};

// ---- examples

let examples = {}; // of the core
let examplesCore = null;
let loading = null;
let menus = {}; // of the board in this version of the core
let bundled = []; // the names of the libraries that come with the core

/** Those of the sketch's version, or of the newest when that is not here */
async function loadExamples() {
  const core = versions.includes(sketch.core) ? sketch.core : newest;
  if (core === examplesCore) { showOptions(menus); return; }
  examplesCore = core;
  examples = {};
  showExamples();
  if (!core) throw new Error('ビルドの部品がありません。tools/make_sdk.py で作ってください。');
  const response = await fetch(`./sdk/${BOARD_ID}/${core}.examples.json.gz`);
  if (!response.ok) { examplesCore = null; throw new Error(`例を読み込めません（${response.status}）`); }
  const loaded = JSON.parse(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).text());
  if (core !== examplesCore) return; // another version has been chosen meanwhile
  ({ examples, options: menus, libraries: bundled } = loaded);
  showExamples();
  showOptions(menus);
}

function showExamples() {
  const { libraries } = sketch;
  exampleList.set({
    core: examples,
    added: libraries.map((l) => ({ name: l.name, sketches: described[l.key]?.examples ?? {}, libraries }))
      .filter(({ sketches }) => Object.keys(sketches).length),
  });
}

const exampleList = new ExampleList(async (open) => {
  if (!mayLeave()) return false;
  load({ ...await open(), core: examplesCore });
  return true;
});
$('examples').onclick = () => exampleList.show();

// ---- build

const builder = new Worker(new URL('./builder.js', import.meta.url), { type: 'module' });
let waiting = null;

builder.onmessage = ({ data }) => {
  const mega = (n) => (n / 1e6).toFixed(1);
  if (data.type === 'step') status('busy', 'ビルド中…', `${STEPS[data.label]} ${data.detail}`);
  else if (data.type === 'download') {
    status('busy', 'ビルドの準備中…', `コンパイラーなどを読み込んでいます。${mega(data.done)}${data.total ? ` / ${mega(data.total)}` : ''}MB（最初だけ）`);
    progress(data.done, data.total);
  }
  else if (data.type === 'done') waiting?.(data);
};
builder.onerror = (e) => waiting?.({ step: 'crash', code: -1, log: e.message, files: {}, times: {}, libraries: [] });

// ---- the tools' output: open when a build fails, or when it is wanted

let logWanted = false;
$('log-box').querySelector('summary').onclick = () => { logWanted = !$('log-box').open; };

function showLogBox(needed, note = '') {
  $('log-box').hidden = false;
  $('log-box').open = needed || logWanted;
  $('log-note').textContent = note;
}

/** Ways out of an error, shown under its message */
const HINTS = [
  { when: /^フラッシュが\d+バイト足りません/, menu: 'opt', value: 'os', text: '→ 設定の「最適化」を「小ささ優先」にすると、入ることがあります' },
  { when: /error: .*EEPROM is set to None/, menu: 'eeprom', value: 'on', text: '→ 設定の「EEPROM」を「あり」にする' },
];

const MESSAGE = /^([^:]+):(\d+):(\d+): (?:fatal )?(error|warning): /;

/**
 * Shows the tools' output; a message about a line of the sketch leads to it.
 * @returns {{ warnings: number, error: string }} error: where the first one is and what it means
 */
function showLog(text) {
  const marks = {};
  let first = null;
  let error = '';
  let warnings = 0;
  const button = (textContent, onclick) => Object.assign(document.createElement('button'), { textContent, onclick });
  $('log').replaceChildren(...text.split('\n').flatMap((line) => {
    const header = /fatal error: '([\w.-]+)' file not found/.exec(line)?.[1];
    const ways = HINTS.filter(({ when, menu, value }) => when.test(line) && value in (menus[menu] ?? {}) && $(`option-${menu}`).value !== value)
      .map(({ text, menu }) => button(text, () => openPanel('edit', `option-${menu}`)));
    if (header) ways.push(button(LIBRARY_LIST ? `→ ${header} を持つライブラリを探す` : `→ ${header} を持つライブラリを追加する`, () => openLibraries(header)));
    const more = ways.flatMap((b) => [b, '\n']);
    const m = MESSAGE.exec(line);
    if (!error && /(?:^|\s)error: /.test(line)) error = [m && editors[m[1]] ? `${m[1]}の${m[2]}行目。` : '', explain(line, text)].join('');
    if (!m || !editors[m[1]]) return [`${line}\n`, ...more];
    const go = () => { show(m[1]); editors[m[1]].goTo(Number(m[2]), characterAt(editors[m[1]].value.split('\n')[m[2] - 1] ?? '', Number(m[3])) + 1); };
    if (m[4] === 'error') {
      (marks[m[1]] ??= []).push(Number(m[2]));
      first ??= go;
    } else warnings++;
    return [button(line, go), '\n', ...more];
  }));
  for (const [file, editor] of Object.entries(editors)) editor.mark(marks[file] ?? []);
  first?.();
  return { warnings, error };
}

/** The share of the board's memory that the sketch takes */
function showUsage(usage) {
  $('usage').replaceChildren(...Object.entries({ flash: 'フラッシュ', ram: 'RAM' }).map(([kind, name]) => {
    const { used, size } = usage[kind];
    const label = document.createElement('label');
    const meter = Object.assign(document.createElement('meter'), { max: size, high: 0.9 * size, optimum: 0, value: used });
    label.append(`${name} `, meter, ` ${Math.round(100 * used / size)}%`);
    label.title = `${used.toLocaleString()} / ${size.toLocaleString()}バイト`;
    return label;
  }));
}

async function buildSketch() {
  clearResult();
  const { name, files, core, options, libraries } = sketch;
  if (!versions.includes(core)) {
    status('bad', 'ビルドできません', `コア${core ?? ''}の部品が、この画面にありません。「コア」で別の版を選んでください。`);
    openPanel('edit', 'core');
    return { code: -1 };
  }
  if (libraries.length) {
    status('busy', 'ビルドの準備中…', 'ライブラリを用意しています。');
    try {
      await library('fetch', libraries);
    } catch (error) {
      status('bad', 'ライブラリを用意できません', error.message);
      return { code: -1 };
    }
  }
  await loading; // it has the menus
  status('busy', 'ビルド中…');
  const result = await new Promise((resolve) => {
    waiting = resolve;
    builder.postMessage({ board: BOARD_ID, core, options: Object.fromEntries(Object.entries(options).filter(([m, v]) => v in (menus[m] ?? {}))), name, files, libraries: libraries.map((l) => l.key) });
  });
  waiting = null;
  const hidden = (result.hidden ?? []).map((n) => `${n}は、追加したものでなく、コアに同梱のものを使います。\n`).join('');
  const { warnings, error } = showLog(hidden + result.log);
  if (result.code === 0) status('ok', 'ビルドできました', [`${(result.times.total / 1000).toFixed(1)}秒`, `コア${core}`, ...(result.libraries ?? [])].join('、'));
  else status('bad', 'ビルドできませんでした', error || `${STEPS[result.step]}に失敗しました（終了コード ${result.code}）。下の出力を見てください。`);
  showLogBox(result.code !== 0, warnings ? `（スケッチに警告${warnings}件）` : '');
  if (result.usage) showUsage(result.usage);
  for (const [file, data] of Object.entries(result.files)) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([data]));
    link.download = file;
    link.textContent = `${file}（${data.length.toLocaleString()}バイト）`;
    $('downloads').append(link);
  }
  return result;
}

$('build').onclick = async () => {
  busy(true);
  try { await buildSketch(); } finally { busy(false); }
};

// ---- write

async function buildAndWrite() {
  busy(true);
  try {
    // Before the build: the browser lets a click open its list only for a few seconds
    const { serialNumber: serial } = await chooseBoard();
    const { name } = sketch;
    const built = await buildSketch();
    if (built.code !== 0) return false;
    status('busy', 'ボードに接続中…');
    const since = performance.now();
    await writeSketch({
      elf: built.files[`${name}.ino.elf`],
      serial,
      onProgress(operation, done, total) {
        status('busy', 'ボードに書き込み中…', `${OPERATIONS[operation] ?? operation}。USBケーブルを抜かないでください。`);
        progress(done, total);
      },
    });
    status('ok', '書き込みました。スケッチが動いています', `${((performance.now() - since) / 1000).toFixed(1)}秒`);
    offerSerial();
    return true;
  } catch (error) {
    if (cancelled(error)) status('bad', 'ボードが選ばれませんでした', `${PLUG}一覧に出ないときは、ケーブルを別のものに替えてください。`);
    else {
      status('bad', '書き込めませんでした', `${error.message ?? error}`);
      $('choose-again').hidden = false;
      $('log').append(`\n${error.kind ?? ''} ${error.stack ?? error}`);
      showLogBox(false);
    }
    return false;
  } finally {
    busy(false);
    showBoard();
  }
}

const PLUG = 'ボードのUSB端子は2つあります。端子を上にして置いたとき、右側（J15、MCU-Link）につなぎます。';
let boardHere = false;

/** What to do first, before anything has been built */
function showGuide() {
  if (!('usb' in navigator)) status('bad', 'このブラウザーからは書き込めません', 'パソコンのChromeかEdgeで開いてください。編集とビルドはできます。');
  else if (boardHere) status('idle', 'ボードがつながっています', '「ボードに書き込む」を押すと、ボードのスケッチがこのスケッチに置き換わります。');
  else status('idle', 'まず、ボードをUSBでつなぎます', `${PLUG}初めて書き込むときは、ブラウザーが出す一覧でMCU-Linkを選びます。`);
}

async function showBoard() {
  boardHere = await boardIsHere().catch(() => false);
  $('board').classList.toggle('here', boardHere);
  $('board-state').textContent = boardHere ? ' USB接続中' : '';
  if (!working && $('result').dataset.kind === 'idle') showGuide();
}
for (const event of ['connect', 'disconnect']) navigator.usb?.addEventListener(event, showBoard);

/** After writing: the way to what the sketch prints, or to read it at its new speed */
function offerSerial() {
  const speed = speedOf(sketch.files);
  if (!speed || (monitor.connected && speed === Number($('baud').value))) return;
  $('next-serial').textContent = monitor.connected ? `シリアルモニターを速度${speed}でつなぎ直す` : 'シリアルモニターに接続';
  $('next-serial').hidden = false;
}
$('next-serial').onclick = async () => {
  $('next-serial').hidden = true;
  if (monitor.connected) await monitor.close();
  await connect();
};

$('write').onclick = () => buildAndWrite();
$('choose').onclick = $('choose-again').onclick = async () => {
  try {
    const { productName } = await chooseBoard({ again: true });
    await showBoard();
    status('idle', `${productName} を使います`);
  } catch (error) {
    if (cancelled(error)) status('idle', 'ボードが選ばれませんでした', PLUG);
    else status('bad', 'このボードは使えません', error.message);
  }
};

// ---- serial monitor

const MONITOR_LIMIT = 100_000; // characters kept

const plotter = new Plotter({ canvas: $('plot-canvas'), legend: $('plot-legend'), tip: $('plot-tip') });

const monitor = new SerialMonitor({
  onText(text) {
    plotter.feed(text);
    const box = $('monitor');
    const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 20;
    box.textContent = (box.textContent + text.replaceAll('\r', '')).slice(-MONITOR_LIMIT);
    if (atEnd) box.scrollTop = box.scrollHeight;
  },
  onClose(error) {
    showSerial();
    if (error) $('serial-status').textContent = `切れました: ${error.message}`;
  },
});

/** The speed that the sketch opens the port with, or null: Serial.begin(speed) is not there */
function speedOf(files) {
  const code = Object.values(files).join('\n').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
  return Number(/\bSerial\s*\.\s*begin\s*\(\s*(\d+)/.exec(code)?.[1]) || null;
}

let followed = null; // what the sketch had, so that a choice made by hand stays until it changes

function followSpeed() {
  const speed = speedOf(sketch.files);
  if (speed && speed !== followed && !monitor.connected) {
    const list = [...$('baud').options];
    if (!list.some((o) => Number(o.value) === speed)) $('baud').add(new Option(speed, speed), list.find((o) => Number(o.value) > speed));
    $('baud').value = speed;
    followed = speed;
  }
}

function showSerial() {
  $('send').hidden = !monitor.connected;
  $('connect').textContent = monitor.connected ? '切断' : '接続';
  $('baud').disabled = monitor.connected;
  $('serial-card').classList.toggle('connected', monitor.connected);
  $('serial-status').textContent = monitor.connected ? `接続中（${$('baud').value}）` : '';
}

async function connect() {
  try {
    plotter.begin();
    followSpeed();
    await monitor.open(Number($('baud').value));
    $('next-serial').hidden = true;
    showSerial();
  } catch (error) {
    $('serial-status').textContent = cancelled(error) ? 'ポートが選ばれませんでした。' : `接続できません: ${error.message}`;
  }
}
$('connect').onclick = async () => {
  if (!monitor.connected) { connect(); return; }
  await monitor.close();
  showSerial();
};
$('clear').onclick = () => { $('monitor').textContent = ''; plotter.clear(); };

function showPlot(on) {
  $('plot').hidden = !on;
  $('monitor').hidden = on;
  $('as-plot').setAttribute('aria-pressed', on);
  $('as-text').setAttribute('aria-pressed', !on);
  if (!on) $('monitor').scrollTop = $('monitor').scrollHeight;
}
$('as-text').onclick = () => showPlot(false);
$('as-plot').onclick = () => showPlot(true);
$('plot-points').onchange = () => { plotter.shown = Number($('plot-points').value); };
$('plot-pause').onclick = () => {
  plotter.paused = !plotter.paused;
  $('plot-pause').textContent = plotter.paused ? '再開' : '一時停止';
};
$('send').onsubmit = async (event) => {
  event.preventDefault();
  if (!monitor.connected) { $('serial-status').textContent = '先に「接続」を押してください。'; return; }
  await monitor.send(`${$('input').value}\n`);
  $('input').value = '';
};

// ---- start

let kept = null;
try { kept = JSON.parse(localStorage.getItem('sketch')); } catch { /* damaged: start afresh */ }
if (kept?.files?.[`${kept.name}.ino`] !== undefined) load(kept);
else load(await firstSketch(FIRST_SKETCH));
onPanel(showSettings);
showBoard();
openLink();
