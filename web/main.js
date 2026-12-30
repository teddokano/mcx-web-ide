import { Editor } from './editor.js';
import { NAME, SOURCE, openSketch, readFolder, saveSketch } from './files.js';
import { chooseBoard, writeSketch } from './flash.js';
import { compareVersions, folderOf } from './library.js';
import { coreOf, librariesOf, withCore, withLibraries } from './project.js';
import { SerialMonitor } from './serial.js';

const $ = (id) => document.getElementById(id);
const BOARD_ID = 'frdm_mcxa153';
const STEPS = { compile: 'コンパイル', library: 'ライブラリのコンパイル', link: 'リンク', size: '大きさを確認', crash: 'ツールの実行' };
const OPERATIONS = { Fill: '読み出し', Erase: '消去', Program: '書き込み', Verify: '照合' };
const EMPTY = 'void setup() {\n  \n}\n\nvoid loop() {\n  \n}\n';

const status = (text) => { $('status').textContent = text; };
const busy = (on) => { for (const id of ['build', 'write', 'choose']) $(id).disabled = on; };
const cancelled = (error) => error.name === 'AbortError' || error.name === 'NotFoundError'; // the browser's own list was closed

// ---- the sketch

/**
 * core: the version of the core it is built with; libraries: those added to it, as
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
    $('saved').textContent = `ブラウザーに控えられません: ${error.message}`;
    return;
  }
  $('saved').textContent = sketch.changed ? 'フォルダーには未保存（ブラウザーには控えてあります）' : '';
}

function edited() {
  sketch.changed = true;
  keep();
}

function load({ name, files, core = null, libraries = [], project = null, projectFile = 'sketch.yaml', folder = null, changed = false }) {
  const main = `${name}.ino`;
  const rest = Object.keys(files).filter((f) => f !== main).sort();
  sketch = {
    name, files: Object.fromEntries([main, ...rest].map((f) => [f, files[f]])),
    core: core ?? coreOf(project, BOARD_ID) ?? newest, libraries, project, projectFile, folder, changed,
  };
  editors = {};
  $('name').value = name;
  $('editor').replaceChildren();
  for (const file of Object.keys(sketch.files)) addEditor(file);
  show(main);
  keep();
  $('log').replaceChildren();
  $('downloads').replaceChildren();
  status('');
  showCore();
  showLibraries();
}

function addEditor(file) {
  editors[file] = new Editor({
    value: sketch.files[file],
    label: file,
    onInput: (text) => { sketch.files[file] = text; edited(); },
  });
  $('editor').append(editors[file].element);
}

function show(file) {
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
}

function addFile() {
  const file = prompt('ファイルの名前（.ino、.h、.hpp、.cpp、.c）')?.trim();
  if (!file) return;
  if (!SOURCE.test(file)) status(`使えない名前です: ${file}`);
  else if (Object.keys(sketch.files).some((f) => f.toLowerCase() === file.toLowerCase())) status(`同じ名前のファイルがあります: ${file}`);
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
  $('newer').textContent = core && newest && compareVersions(newest, core) > 0 ? `新しい版 ${newest} があります` : '';
  loadExamples().catch((error) => status(error.message));
}

$('core').onchange = () => {
  sketch.core = $('core').value;
  edited();
  showCore();
};

// ---- new, open, save

const mayLeave = () => !sketch.changed || confirm('いまのスケッチは、フォルダーに保存していません。破棄しますか？');

$('name').onchange = () => {
  const name = $('name').value.trim();
  const main = `${name}.ino`;
  if (name === sketch.name) return;
  if (!NAME.test(name) || main in sketch.files) {
    status(`使えない名前です: ${name}（英数字と _ - . だけ）`);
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
    status('開きました。');
  } catch (error) {
    if (!cancelled(error)) status(error.message);
  }
};

async function save() {
  const saving = sketch;
  const { core, libraries } = saving;
  const files = { ...saving.files }; // typing may go on meanwhile
  let { project } = saving;
  let note = core ? `コアの版（${core}）${libraries.length ? 'とライブラリ' : ''}は${saving.projectFile}に書きました。` : '';
  try {
    let text = project;
    if (core && coreOf(text, BOARD_ID) !== core) text = withCore(text, BOARD_ID, core);
    if (text !== null) text = withLibraries(text, BOARD_ID, libraries);
    project = text;
  } catch (error) {
    note = `コアの版${libraries.length ? 'とライブラリ' : ''}は${saving.projectFile}に書けませんでした: ${error.message}`;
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
    saving.changed = saving.core !== core || saving.libraries !== libraries || names.length !== Object.keys(files).length || names.some((f) => files[f] !== saving.files[f]);
    if (saving !== sketch) return;
    keep();
    status(`フォルダー「${folder.name}」に保存しました。${note}`);
  } catch (error) {
    if (!cancelled(error)) status(`保存できません: ${error.message}`);
  }
}
$('save').onclick = save;
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key === 's') { e.preventDefault(); save(); }
});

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

async function showLibraries() {
  const { libraries } = sketch;
  $('library-list').replaceChildren(...libraries.map((l) => {
    const chip = Object.assign(document.createElement('span'), { className: l.dependency ? 'chip dependency quiet' : 'chip' });
    chip.append(`${l.name} ${l.version}`);
    if (l.dependency) chip.title = 'ほかのライブラリに必要なもの';
    else chip.append(Object.assign(document.createElement('button'), { textContent: '外す', ariaLabel: `${l.name}を外す`, onclick: () => removeLibrary(l.name) }));
    return chip;
  }));
  if (libraries.length === 0) $('library-list').append(Object.assign(document.createElement('span'), { className: 'quiet', textContent: 'コアに同梱のものだけ' }));
  const found = await library('describe', libraries.map((l) => l.key));
  if (libraries !== sketch.libraries) return;
  described = Object.fromEntries(libraries.map((l, i) => [l.key, found[i]]));
  showExamples();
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
  status(needed.has(name) ? `${name}は、ほかのライブラリに必要なので残します。` : `${name}を外しました。`);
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
  if (text !== null) $('library-query').value = text;
  $('library-dialog').showModal();
  $('library-query').select();
  searchLibraries();
}

let typing = null;
$('library-query').oninput = () => { clearTimeout(typing); typing = setTimeout(searchLibraries, 250); };
$('add-library').onclick = () => openLibraries();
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

const GROUPS = { Arduino_compatible_API: '基本', Arduino_incompatible_API: 'このボード独自の機能', release_check: '動作確認' };
let examples = {}; // of the core
let examplesCore = null;
let bundled = []; // the names of the libraries that come with the core
let choices = [];

/** Those of the sketch's version, or of the newest when that is not here */
async function loadExamples() {
  const core = versions.includes(sketch.core) ? sketch.core : newest;
  if (core === examplesCore) return;
  examplesCore = core;
  examples = {};
  showExamples();
  if (!core) throw new Error('ビルドの部品がありません。tools/make_sdk.py で作ってください。');
  const response = await fetch(`./sdk/${BOARD_ID}/${core}.examples.json.gz`);
  if (!response.ok) { examplesCore = null; throw new Error(`例を読み込めません（${response.status}）`); }
  const loaded = JSON.parse(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).text());
  if (core !== examplesCore) return; // another version has been chosen meanwhile
  ({ examples, libraries: bundled } = loaded);
  showExamples();
}

function showExamples() {
  choices = [];
  const group = (label, sketches, libraries) => {
    const list = Object.assign(document.createElement('optgroup'), { label });
    for (const [name, files] of Object.entries(sketches)) {
      list.append(new Option(name, choices.length));
      choices.push({ name, files, libraries });
    }
    return list;
  };
  const { libraries } = sketch;
  $('examples').replaceChildren($('examples').options[0],
    ...libraries.filter((l) => Object.keys(described[l.key]?.examples ?? {}).length)
      .map((l) => group(`追加したライブラリ: ${l.name}`, described[l.key].examples, libraries)),
    ...Object.entries(examples).map(([name, sketches]) => group(GROUPS[name] ?? `同梱ライブラリ: ${name}`, sketches, [])));
}

$('examples').onchange = () => {
  const choice = choices[$('examples').value];
  $('examples').value = ''; // so that the same one can be chosen again
  if (choice && mayLeave()) load({ ...choice, core: examplesCore });
};

// ---- build

const builder = new Worker(new URL('./builder.js', import.meta.url), { type: 'module' });
let waiting = null;

builder.onmessage = ({ data }) => {
  if (data.type === 'step') status(`${STEPS[data.label]}中… ${data.detail}`);
  else waiting?.(data);
};
builder.onerror = (e) => waiting?.({ step: 'crash', code: -1, log: e.message, files: {}, times: {}, libraries: [] });

const MESSAGE = /^([\w.-]+):(\d+):(\d+): (?:fatal )?(error|warning): /;

/** Shows the tools' output; a message about a line of the sketch leads to it. */
function showLog(text) {
  const marks = {};
  let first = null;
  $('log').replaceChildren(...text.split('\n').flatMap((line) => {
    const header = /fatal error: '([\w.-]+)' file not found/.exec(line)?.[1];
    const find = header ? [Object.assign(document.createElement('button'), { textContent: `→ ${header} を持つライブラリを探す`, onclick: () => openLibraries(header) }), '\n'] : [];
    const m = MESSAGE.exec(line);
    if (!m || !editors[m[1]]) return [`${line}\n`, ...find];
    const go = () => { show(m[1]); editors[m[1]].goTo(Number(m[2]), Number(m[3])); };
    if (m[4] === 'error') {
      (marks[m[1]] ??= []).push(Number(m[2]));
      first ??= go;
    }
    return [Object.assign(document.createElement('button'), { textContent: line, onclick: go }), '\n', ...find];
  }));
  for (const [file, editor] of Object.entries(editors)) editor.mark(marks[file] ?? []);
  first?.();
}

async function buildSketch() {
  $('downloads').replaceChildren();
  $('log').replaceChildren();
  const { name, files, core, libraries } = sketch;
  if (!versions.includes(core)) {
    status(`コア${core ?? ''}の部品が、この画面にありません。「コア」で別の版を選んでください。`);
    return { code: -1 };
  }
  if (libraries.length) {
    status('ライブラリを用意しています…');
    try {
      await library('fetch', libraries);
    } catch (error) {
      status(`ライブラリを用意できません: ${error.message}`);
      return { code: -1 };
    }
  }
  status('準備中…（初回はコンパイラーの約20MB、コアの版を替えた直後は約3MBを読み込みます）');
  const result = await new Promise((resolve) => {
    waiting = resolve;
    builder.postMessage({ board: BOARD_ID, core, name, files, libraries: libraries.map((l) => l.key) });
  });
  waiting = null;
  const used = result.libraries?.length ? `、ライブラリ: ${result.libraries.join('、')}` : '';
  status(result.code === 0
    ? `ビルドできました（コア${core}、${(result.times.total / 1000).toFixed(1)}秒${used}）`
    : `ビルドに失敗しました: ${STEPS[result.step]}（終了コード ${result.code}）`);
  const hidden = (result.hidden ?? []).map((n) => `${n}は、追加したものでなく、コアに同梱のものを使います。\n`).join('');
  showLog(hidden + result.log);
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
    status('ボードに接続中…');
    const since = performance.now();
    await writeSketch({
      elf: built.files[`${name}.ino.elf`],
      serial,
      onProgress: (operation, done, total) =>
        status(`${OPERATIONS[operation] ?? operation}中… ${total ? Math.min(100, Math.round(100 * done / total)) : '-'}%`),
    });
    status(`書き込んで、スケッチを開始しました（${((performance.now() - since) / 1000).toFixed(1)}秒）`);
    return true;
  } catch (error) {
    if (cancelled(error)) status('ボードが選ばれませんでした。');
    else {
      status(`書き込みに失敗しました: ${error.message ?? error}`);
      $('log').append(`\n${error.kind ?? ''} ${error.stack ?? error}`);
    }
    return false;
  } finally {
    busy(false);
  }
}
$('write').onclick = () => buildAndWrite();
$('choose').onclick = async () => {
  try {
    status(`${(await chooseBoard({ again: true })).productName} を使います。`);
  } catch (error) {
    status(cancelled(error) ? 'ボードが選ばれませんでした。' : error.message);
  }
};

// ---- serial monitor

const MONITOR_LIMIT = 100_000; // characters kept

const monitor = new SerialMonitor({
  onText(text) {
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

function showSerial() {
  $('connect').textContent = monitor.connected ? '切断' : '接続';
  $('baud').disabled = monitor.connected;
  $('serial-status').textContent = monitor.connected ? '接続中' : '';
}

$('connect').onclick = async () => {
  try {
    if (monitor.connected) await monitor.close();
    else await monitor.open(Number($('baud').value));
    showSerial();
  } catch (error) {
    $('serial-status').textContent = cancelled(error) ? 'ポートが選ばれませんでした。' : `接続できません: ${error.message}`;
  }
};
$('clear').onclick = () => { $('monitor').textContent = ''; };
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
else load({ name: 'BlinkSerial', files: { 'BlinkSerial.ino': await (await fetch('./examples/BlinkSerial/BlinkSerial.ino')).text() } });
