import { Editor } from './editor.js';
import { NAME, SOURCE, openSketch, saveSketch } from './files.js';
import { chooseBoard, writeSketch } from './flash.js';
import { SerialMonitor } from './serial.js';

const $ = (id) => document.getElementById(id);
const BOARD_ID = 'frdm_mcxa153';
const STEPS = { compile: 'コンパイル', link: 'リンク', size: '大きさを確認', crash: 'ツールの実行' };
const OPERATIONS = { Fill: '読み出し', Erase: '消去', Program: '書き込み', Verify: '照合' };
const EMPTY = 'void setup() {\n  \n}\n\nvoid loop() {\n  \n}\n';

const status = (text) => { $('status').textContent = text; };
const busy = (on) => { for (const id of ['build', 'write', 'choose']) $(id).disabled = on; };
const cancelled = (error) => error.name === 'AbortError' || error.name === 'NotFoundError'; // the browser's own list was closed

// ---- the sketch

/** folder: where it was opened from or saved to; changed: not saved there since */
let sketch = null;
let editors = {};
let current = null;

/** In the browser's own storage, so that closing the page loses nothing */
function keep() {
  const { name, files, changed } = sketch;
  try {
    localStorage.setItem('sketch', JSON.stringify({ name, files, changed }));
  } catch (error) {
    $('saved').textContent = `ブラウザーに控えられません: ${error.message}`;
    return;
  }
  $('saved').textContent = changed ? 'フォルダーには未保存（ブラウザーには控えてあります）' : '';
}

function edited() {
  sketch.changed = true;
  keep();
}

function load({ name, files, folder = null, changed = false }) {
  const main = `${name}.ino`;
  const rest = Object.keys(files).filter((f) => f !== main).sort();
  sketch = { name, files: Object.fromEntries([main, ...rest].map((f) => [f, files[f]])), folder, changed };
  editors = {};
  $('name').value = name;
  $('editor').replaceChildren();
  for (const file of Object.keys(sketch.files)) addEditor(file);
  show(main);
  keep();
  $('log').replaceChildren();
  $('downloads').replaceChildren();
  status('');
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
    load(await openSketch());
    status('開きました。');
  } catch (error) {
    if (!cancelled(error)) status(error.message);
  }
};

async function save() {
  const saving = sketch;
  const files = { ...saving.files }; // typing may go on meanwhile
  try {
    const folder = await saveSketch({ ...saving, files }, (name) => confirm(`「${name}」というフォルダーがあります。中の同じ名前のファイルを置き換えますか？`));
    if (!folder) return;
    saving.folder = folder;
    const names = Object.keys(saving.files);
    saving.changed = names.length !== Object.keys(files).length || names.some((f) => files[f] !== saving.files[f]);
    if (saving !== sketch) return;
    keep();
    status(`フォルダー「${folder.name}」に保存しました。`);
  } catch (error) {
    if (!cancelled(error)) status(`保存できません: ${error.message}`);
  }
}
$('save').onclick = save;
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key === 's') { e.preventDefault(); save(); }
});

// ---- examples

const GROUPS = { Arduino_compatible_API: '基本', Arduino_incompatible_API: 'このボード独自の機能', release_check: '動作確認' };
let examples = {};

async function loadExamples() {
  const response = await fetch(`./sdk/${BOARD_ID}.examples.json.gz`);
  if (!response.ok) throw new Error(`例を読み込めません（${response.status}）`);
  examples = JSON.parse(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).text());
  for (const [group, sketches] of Object.entries(examples)) {
    const list = document.createElement('optgroup');
    list.label = GROUPS[group] ?? `ライブラリ: ${group}`;
    for (const name of Object.keys(sketches)) list.append(new Option(name, `${group}/${name}`));
    $('examples').append(list);
  }
}

$('examples').onchange = () => {
  const [group, name] = $('examples').value.split('/');
  $('examples').value = ''; // so that the same one can be chosen again
  if (name && mayLeave()) load({ name, files: examples[group][name] });
};

// ---- build

const builder = new Worker(new URL('./builder.js', import.meta.url), { type: 'module' });
let waiting = null;

builder.onmessage = ({ data }) => {
  if (data.type === 'step') status(`${STEPS[data.label]}中…`);
  else waiting?.(data);
};
builder.onerror = (e) => waiting?.({ step: 'crash', code: -1, log: e.message, files: {}, times: {}, libraries: [] });

const MESSAGE = /^([\w.-]+):(\d+):(\d+): (?:fatal )?(error|warning): /;

/** Shows the tools' output; a message about a line of the sketch leads to it. */
function showLog(text) {
  const marks = {};
  let first = null;
  $('log').replaceChildren(...text.split('\n').flatMap((line) => {
    const m = MESSAGE.exec(line);
    if (!m || !editors[m[1]]) return [`${line}\n`];
    const go = () => { show(m[1]); editors[m[1]].goTo(Number(m[2]), Number(m[3])); };
    if (m[4] === 'error') {
      (marks[m[1]] ??= []).push(Number(m[2]));
      first ??= go;
    }
    return [Object.assign(document.createElement('button'), { textContent: line, onclick: go }), '\n'];
  }));
  for (const [file, editor] of Object.entries(editors)) editor.mark(marks[file] ?? []);
  first?.();
}

async function buildSketch() {
  $('downloads').replaceChildren();
  $('log').replaceChildren();
  status('コンパイラーを読み込み中…（初回だけ、約20MB）');
  const { name, files } = sketch;
  const result = await new Promise((resolve) => {
    waiting = resolve;
    builder.postMessage({ board: BOARD_ID, name, files });
  });
  waiting = null;
  const libraries = result.libraries?.length ? `、ライブラリ: ${result.libraries.join('、')}` : '';
  status(result.code === 0
    ? `ビルドできました（${(result.times.total / 1000).toFixed(1)}秒${libraries}）`
    : `ビルドに失敗しました: ${STEPS[result.step]}（終了コード ${result.code}）`);
  showLog(result.log);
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
loadExamples().catch((error) => status(error.message));
