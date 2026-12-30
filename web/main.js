// The page for those who have never programmed a board: the code, the board, and one button.
// The rest is done without being asked (saving, checking, connecting), or shown when it is needed.
import { BoardView, bare, givenNames, smallBoard } from './board.js';
import { LIBRARY_LIST } from './config.js';
import { BOARD_ID, MENUS, coreInfo, newest, versions } from './cores.js';
import { Editor } from './editor.js';
import { ExampleList } from './examples.js';
import { characterAt, explain, repair } from './explain.js';
import { NAME, SOURCE, openSketch, saveSketch } from './files.js';
import { FindBar } from './find.js';
import { boardIsHere, chooseBoard, writeSketch } from './flash.js';
import { EMPTY, LESSONS, lessonFiles } from './lessons.js';
import { LibraryDialog, ask, readLibraries } from './libraries.js';
import { Plotter, parseLine } from './plotter.js';
import * as programs from './programs.js';
import { coreOf, optionsOf, withCore, withLibraries, withOptions } from './project.js';
import { SerialMonitor } from './serial.js';
import { SettingsDialog, unusual } from './settings.js';
import { linkTo, sketchInLink } from './share.js';
import { wordsFor } from './words.js';

const $ = (id) => document.getElementById(id);
const cancelled = (error) => error.name === 'NotFoundError' || error.name === 'AbortError';
const button = (textContent, onclick) => Object.assign(document.createElement('button'), { type: 'button', textContent, onclick });

/** @type {programs.Program} */
let program;
let editors = {};
let shown = null; // the file

// ---- what the page says beside the title: that all is kept, or what has just been done

let noteTimer = null;
function note(text, seconds = 8) {
  $('note').textContent = text;
  $('note').classList.add('news');
  clearTimeout(noteTimer);
  noteTimer = setTimeout(showKept, seconds * 1000);
}
function showKept() {
  $('note').classList.remove('news');
  $('note').textContent = program.kept ? '自動で保存しています' : '';
}

function keep() {
  try {
    programs.keep(program);
    if (!$('note').classList.contains('news')) showKept();
  } catch (error) {
    note(`保存できません。ブラウザーの空きが足りないようです（${error.message}）`, 60);
  }
}

// ---- the program and its files

const mainFile = () => `${program.name}.ino`;
const bareCode = () => Object.values(program.files).map(bare).join('\n');
/** What a build depends on: the same key gives the same result */
const keyOf = (p) => JSON.stringify([p.core, p.options, p.name, p.files, p.libraries.map((l) => l.key)]);

function edited() {
  if (!program.kept) {
    navigator.storage?.persist?.(); // so that the browser does not clear it by itself when room is short
    program.title = programs.freeTitle(program.title);
    $('title').value = program.title;
    program.kept = true;
  }
  program.updated = Date.now();
  keep();
  mistake = null;
  failed = null;
  showAll();
  checkSoon();
}

function openProgram(next) {
  program = { ...next, core: next.core ?? newest };
  editors = {};
  $('title').value = program.title;
  $('editor').replaceChildren();
  Object.keys(program.files).forEach(addEditor);
  showFile(mainFile());
  mistake = null;
  failed = null;
  advice = null;
  graphWanted = null;
  chosen = null;
  clearTalk();
  keep();
  showKept();
  showAll();
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  if (started) checkSoon(0);
}

function addEditor(file) {
  editors[file] = new Editor({
    value: program.files[file],
    label: file,
    onInput(text) { program.files[file] = text; edited(); find.refresh(); },
    onCursor: () => { showMeaning(); showMistakeWhenLeft(); },
  });
  $('editor').append(editors[file].element);
}

function showFile(file) {
  editors[shown]?.showMatches([]);
  shown = file;
  const files = Object.keys(program.files);
  for (const f of files) editors[f].element.hidden = f !== file;
  $('tabs').hidden = files.length < 2;
  $('tabs').replaceChildren(...files.map((f) => {
    const tab = button(f, () => showFile(f));
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-selected', f === file);
    return tab;
  }), ...(file === mainFile() ? [] : [button('外す', () => {
    delete program.files[file];
    editors[file].element.remove();
    delete editors[file];
    showFile(mainFile());
    edited();
    note(`${file}を外しました。`);
  })]));
  find.refresh();
  showMeaning();
}

const find = new FindBar($('find'), () => editors[shown]);
$('search').onclick = () => { $('menu').hidePopover(); find.show(); };

$('title').onchange = () => {
  const title = $('title').value.trim();
  if (!title || title === program.title) { $('title').value = program.title; return; }
  program.title = title;
  program.kept = true;
  program.updated = Date.now();
  keep();
  showKept();
};
$('title').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) $('title').blur(); };

/** With another name for its files */
function renamed(p, name) {
  const { [`${p.name}.ino`]: text, ...rest } = p.files;
  return { ...p, name, files: { [`${name}.ino`]: text, ...rest } };
}

$('add-file').onclick = () => {
  $('menu').hidePopover();
  const file = prompt('ファイルの名前（.ino、.h、.cpp など）')?.trim();
  if (!file) return;
  if (!SOURCE.test(file)) note(`使えない名前です: ${file}`);
  else if (Object.keys(program.files).some((f) => f.toLowerCase() === file.toLowerCase())) note(`同じ名前のファイルがあります: ${file}`);
  else {
    program.files[file] = '';
    addEditor(file);
    showFile(file);
    edited();
  }
};

// ---- the meaning of the code at the cursor, and its place on the board

const board = new BoardView($('board'), ({ names }) => {
  // From the label to the code: the next place that has one of the names
  const pattern = new RegExp(`\\b(?:${names.join('|')})\\b`, 'g');
  const file = [shown, ...Object.keys(program.files)].find((f) => bare(program.files[f]).search(pattern) >= 0);
  if (!file) return;
  if (file !== shown) showFile(file);
  const places = [...bare(program.files[file]).matchAll(pattern)].map((m) => [m.index, m.index + m[0].length]);
  const [, now] = editors[file].selection;
  const place = places.find(([start]) => start >= now) ?? places[0];
  editors[file].select(...place);
  editors[file].reveal(...place);
});

let touched = false; // whether the cursor has been put somewhere
function showMeaning() {
  const editor = editors[shown];
  if (!editor) return;
  touched ||= editor.element.contains(document.activeElement);
  const found = touched ? wordsFor(editor.value, editor.selection[1]) : null;
  $('meaning').classList.toggle('idle', !found);
  $('meaning').firstElementChild.textContent = found?.code ?? '';
  $('meaning').lastElementChild.textContent = found ? found.says : touched ? '' : 'コードの気になる所を押すと、ここに意味が出ます';
  board.choose(found?.words ?? []);
}

// ---- building: while nobody waits for it, too, to find mistakes early

const builder = new Worker(new URL('./builder.js', import.meta.url), { type: 'module' });
const waiting = []; // for the answers, in the order of the questions
let built = null; // the last result, with its key
let building = null;
let fetched = null; // how much of the tools: [done, total]
let onStep = null;

builder.onmessage = ({ data }) => {
  if (data.type === 'download') fetched = [data.done, data.total];
  if (data.type === 'done') { fetched = null; waiting.shift()(data); }
  else onStep?.(data);
};
builder.onerror = (e) => waiting.shift()?.({ step: 'crash', code: -1, log: e.message, files: {} });

function build() {
  const key = keyOf(program);
  if (built?.key === key) return Promise.resolve(built);
  if (building?.key === key) return building.result;
  const { name, core, options, libraries } = program;
  const files = { ...program.files }; // typing may go on meanwhile
  const result = (async () => {
    const usable = {};
    try {
      if (Object.keys(options).length) {
        const { options: menus } = await coreInfo(core); // another version may not have them
        for (const [menu, value] of Object.entries(options)) if (value in (menus[menu] ?? {})) usable[menu] = value;
      }
      if (libraries.length) {
        onStep?.({ type: 'step', label: 'library', detail: '' });
        await ask('fetch', libraries);
      }
    } catch (error) {
      return { step: 'prepare', code: -1, log: '', says: error.message, files: {}, key };
    }
    const r = await new Promise((resolve) => {
      waiting.push(resolve);
      builder.postMessage({ board: BOARD_ID, core, options: usable, name, files, libraries: libraries.map((l) => l.key) });
    });
    // One that failed for the lack of the tools may go well the next time
    if (r.step !== 'crash') built = { ...r, key };
    return { ...r, key };
  })();
  building = { key, result };
  result.then(() => { if (building?.key === key) building = null; });
  return result;
}

const MESSAGE = /^([\w.-]+):(\d+):(\d+): (?:fatal )?error: (.*)$/m;

/** What is wrong, when it is no place in the code. setting: the one that may help: [menu, value, what to say of it] */
function troubleIn(log, step) {
  const [, full] = /^(フラッシュ|RAM)(?:が\d+バイト足りません|に入りません)/m.exec(log) ?? [];
  if (full === 'RAM') return { says: '動くときのメモリーが足りません。大きな配列を小さくしてください。', known: true };
  if (full) {
    const { opt, eeprom } = program.options;
    const setting = opt !== 'os' ? ['opt', 'os', '小さくして動かす'] : eeprom !== 'off' && !/\bEEPROM\b/.test(bareCode()) ? ['eeprom', 'off', 'EEPROMの場所も使って動かす'] : null;
    return { says: `プログラムが大きすぎて、ボードに入りません。${setting ? '' : 'ライブラリや長い文字列を減らしてください。'}`, known: true, setting };
  }
  if (/error: .*EEPROM is set to None/.test(log)) return { says: '電源を切っても残る記憶（EEPROM）が、「なし」になっています。', known: true, setting: ['eeprom', 'on', '「あり」にして動かす'] };
  if (step === 'library') return { says: '足したライブラリの中に、このボードでは使えない所があります。ほかの版か、ほかのライブラリを試してください。' };
  return null;
}

/** The first mistake that a build has found: where it is, what it means, and how to mend it */
function mistakeIn({ log, code, step }) {
  if (code === 0) return null;
  const m = MESSAGE.exec(log);
  const header = /fatal error: '([\w./-]+)' file not found/.exec(log)?.[1];
  if (!m || !(m[1] in program.files)) return { log, header, ...(header ? null : troubleIn(log, step)) ?? { says: explain(/^.*error: .*$/m.exec(log)?.[0] ?? log, log) } };
  const [message, file] = m;
  const lines = program.files[file].split('\n');
  const plain = bare(program.files[file]).split('\n');
  let line = Math.min(Number(m[2]), lines.length);
  let at = Number(m[2]) > lines.length ? lines[line - 1].length : characterAt(lines[line - 1], Number(m[3]));
  if (/expected '\)'/.test(message) && !plain[line - 1].slice(0, at).trim()) {
    // Missing at the end of a line, it is missed at the start of the next one that has something
    while (line > 1 && !plain[line - 2].trim()) line--;
    if (line > 1) { line--; at = plain[line - 1].trimEnd().length; }
    // A string at the end is blank in the plain text
    at = Math.max(at, lines[line - 1].replace(/\s*\/\/[^"]*$/, '').trimEnd().length);
  }
  const text = lines[line - 1];
  const start = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0);
  const word = /^\w+/.exec(text.slice(at))?.[0].length ?? 1;
  const from = Math.min(at, Math.max(0, text.length - 1)); // at the end of the line there is nothing to underline
  // Of the program's own names, those that are there more than once, or this one's twin may be itself misspelt
  const counts = Object.groupBy(bareCode().match(/[A-Za-z_]\w*/g) ?? [], (n) => n);
  const names = Object.keys(counts).filter((n) => counts[n].length > 1 || givenNames(bareCode())[n] !== undefined);
  const mend = repair(message, text, at, names);
  const says = explain(message, log, names);
  return {
    file, line, header, log,
    known: Boolean(says),
    says: says || `ここが読み取れません（${m[4]}）`,
    place: [start + from, start + Math.min(from + word, text.length)],
    mend: mend && { label: mend.label, from: start + mend.from, to: start + mend.to, text: mend.text },
  };
}

let mistake = null; // the one in the code as it is now
let started = false; // whether the tools have been asked for
let checkTimer = null;
let checkedAt = 0;

function checkSoon(wait = 900) {
  clearTimeout(checkTimer);
  if (running) return;
  checkTimer = setTimeout(check, wait);
}

async function check() {
  if (!versions.includes(program.core)) return;
  started = true;
  const key = keyOf(program);
  const result = await build();
  if (key !== keyOf(program) || running) return;
  mistake = ['crash', 'prepare'].includes(result.step) ? null : mistakeIn(result);
  checkedAt = Date.now();
  if (mistake?.file && cursorLine() === mistake.line && shown === mistake.file && document.activeElement?.closest('#editor')) {
    // Still writing this line? Then the message can wait a little
    setTimeout(() => { if (mistake && key === keyOf(program)) showMistake(); }, 2500);
    return;
  }
  showMistake();
}

function cursorLine() {
  const editor = editors[shown];
  return editor.value.slice(0, editor.selection[1]).split('\n').length;
}

function showMistakeWhenLeft() {
  if (mistake?.file && !mistake.visible && Date.now() - checkedAt < 2500 && cursorLine() !== mistake.line) showMistake();
}

function mendNow({ file, mend }) {
  if (file !== shown) showFile(file);
  editors[file].replace(mend.from, mend.to, mend.text);
}

function showMistake() {
  for (const [file, editor] of Object.entries(editors)) if (file !== mistake?.file) { editor.mark([]); editor.showNotes([]); }
  if (!mistake?.file || mistake.visible) return;
  mistake.visible = true;
  const { file, line, says, place, mend, header } = mistake;
  const element = document.createElement('div');
  element.className = 'mistake';
  element.setAttribute('role', 'status');
  element.append(says);
  const wrong = mistake;
  if (mend) element.append(button(mend.label, () => mendNow(wrong)));
  else if (header) element.append(button(FIND_LIBRARY, () => libraries.open(header)));
  editors[file].mark([line]);
  editors[file].showNotes([{ start: place[0], end: place[1], element }]);
}

// The first touch: somebody is here to use it, so get the tools (22 MB) while they look around. Not where they
// could not be used, as on a phone
if ('usb' in navigator && !navigator.connection?.saveData)
  for (const event of ['pointerdown', 'keydown']) document.addEventListener(event, () => { if (!started) checkSoon(0); }, { once: true });

// ---- the guide under the button: always one thing, what is so now and what comes next

let running = false;
let boardHere = false;
let failed = null; // why the last try to run came to nothing
let advice = null; // from a lesson, after it has run
let look = ''; // what there is to see on the board now, as far as the lesson knows
let onBoard = null; // { id, key } of the program that this page has written last
let ranBefore = localStorage.getItem('mcx-web-ide.ran'); // the id of the last program, or null

function guide(kind, text, detail = '', ways = []) {
  $('guide').dataset.kind = kind;
  if ($('guide-text').textContent !== text) $('guide-text').textContent = text; // or a screen reader says it again
  $('guide-detail').textContent = detail;
  $('ways').replaceChildren(...ways.map(([label, does]) => button(label, does)));
  $('progress').hidden = true;
  $('log-box').hidden = !(kind === 'bad' && failed?.log);
  $('log').textContent = failed?.log ?? '';
  $('try').hidden = !(advice && (kind === 'ok' || kind === 'changed'));
  $('try').replaceChildren(Object.assign(document.createElement('b'), { textContent: 'やってみよう' }), advice ?? '');
  $('desk').classList.toggle('first', kind === 'rest' && !ranBefore && !boardHere && 'usb' in navigator); // 1, 2, 3
}

function progress(done, total) {
  $('progress').hidden = false;
  if (total) Object.assign($('progress'), { max: total, value: Math.min(done, total) });
  else $('progress').removeAttribute('value');
}

function showGuide() {
  if (running) return;
  if (failed) { guide('bad', failed.text, failed.detail, failed.ways); return; }
  if (!newest) { guide('bad', 'ビルドの部品がありません', 'tools/make_sdk.py で作ってください。'); return; }
  if (!versions.includes(program.core)) {
    guide('bad', `コア${program.core}用のプログラムです`, `この画面には、その版の部品がありません。${newest}でも、たいていは動きます。`, [[`${newest}に変える`, () => change({ core: newest })]]);
    return;
  }
  if (!('usb' in navigator)) { guide('bad', 'このブラウザーからは動かせません', 'パソコンのChromeかEdgeで開いてください。コードを書いて確かめることはできます。'); return; }
  if (onBoard?.id === program.id && boardHere) {
    if (onBoard.key === keyOf(program)) guide('ok', '動いています', look, nextWays());
    else guide('changed', '変えた所は、まだボードに入っていません');
    return;
  }
  if (boardHere) guide('rest', 'ボードがつながっています', '動かすと、ボードに入っているプログラムが、これに置きかわります。');
  else if (ranBefore) guide('rest', 'ボードがつながっていません', '図の光っている所に、USBケーブルを挿してください。');
  else guide('rest', '出てきた一覧で「MCU-LINK…」を選び、「接続」を押す', '一覧が出るのは、はじめてのときだけです。ボードに入っているプログラムは、これに置きかわります。');
}

/** The next change to try in a lesson, or the next lesson */
function takeAdvice() {
  const lesson = LESSONS[program.from];
  const text = Object.values(program.files).join('\n');
  const done = (t) => t.done(bareCode(), text);
  advice = lesson?.tries.find((t) => !done(t))?.say ?? null;
  // Changed in some other way, it does what only its author knows
  look = lesson?.tries.findLast(done)?.look ?? (program.kept ? '' : lesson?.look ?? '');
}
function nextWays() {
  const lesson = LESSONS[program.from];
  if (!lesson || advice) return [];
  return lesson.next ? [[`次のお手本「${LESSONS[lesson.next].title}」へ`, () => openLesson(lesson.next)]] : [['自分のプログラムを新しく作る', newProgram]];
}

function showBoard() {
  const first = !boardHere && !ranBefore && 'usb' in navigator;
  board.show({ files: program.files, first, plug: boardHere ? null : first ? 'ここにケーブルを挿す' : 'ここにつなぎます' });
}

function showAll() {
  showBoard();
  showGuide();
  showTalk();
  if (!mistake) showMistake();
}

async function lookForBoard() {
  boardHere = await boardIsHere().catch(() => false);
  showAll();
}
for (const event of ['connect', 'disconnect']) navigator.usb?.addEventListener(event, lookForBoard);

// ---- running it on the board

const PARTS = { Erase: [0, 0.2], Program: [0.2, 0.6], Verify: [0.8, 0.2] }; // of the bar: where each starts, and its share

function showStep(data) {
  const mega = (n) => Math.round(n / 1e6);
  const now = data?.type === 'download' ? [data.done, data.total] : fetched;
  if (now && data?.type !== 'step') {
    guide('busy', 'はじめてなので、道具を取りよせています', `${mega(now[0])}${now[1] ? ` / ${mega(now[1])}` : ''}MB。次からは待ちません。`);
    progress(...now);
  } else if (data?.label === 'library') guide('busy', 'ライブラリを準備しています', data.detail || 'はじめて使うものは、少しかかります。');
  else { guide('busy', 'ボード用に変換しています'); progress(0, null); }
}

async function run() {
  if (running || !versions.includes(program.core)) return;
  clearTimeout(checkTimer);
  running = true;
  failed = null;
  $('run').disabled = true;
  const { id } = program;
  try {
    // Before the build: the browser lets a click open its list only for a few seconds
    if (!boardHere) guide('busy', '一覧で「MCU-LINK…」を選び、「接続」を押してください');
    const { serialNumber: serial } = await chooseBoard();
    boardHere = true;
    showBoard();
    started = true;
    onStep = showStep;
    showStep();
    const key = keyOf(program);
    const result = await build();
    onStep = null;
    if (result.code !== 0) { cannotBuild(result); return; }
    guide('busy', 'ボードに送っています', 'ケーブルを抜かないでください。');
    progress(0, null);
    await listenAhead();
    let first = true;
    await writeSketch({
      elf: result.files[`${program.name}.ino.elf`],
      serial,
      onProgress(operation, done, total) {
        if (first) { first = false; clearTalk(); } // the old program has stopped
        const [from, share] = PARTS[operation] ?? [0, 0];
        if (total && share) progress(from + share * Math.min(1, done / total), 1);
      },
    });
    onBoard = { id, key };
    ranBefore = id;
    localStorage.setItem('mcx-web-ide.ran', id);
    takeAdvice();
  } catch (error) {
    failed = cancelled(error) ? {
      text: 'ボードが選ばれませんでした',
      detail: '一覧に「MCU-LINK…」が出ないときは、図の右側の端子に挿しているか、充電だけのケーブルでないかを確かめてください。',
    } : { // What the page itself says is in Japanese; the rest is for the output
      text: '動かせませんでした', detail: /[ぁ-ん]/.test(error.message ?? '') ? error.message : 'ケーブルを挿し直し、ボードを使うほかのアプリを閉じてから、もう一度押してください。', ways: [['ボードを選び直す', chooseAgain]], log: `${error.kind ?? ''} ${error.stack ?? error}` };
  } finally {
    running = false;
    onStep = null;
    $('run').disabled = false;
    await lookForBoard();
  }
}

function cannotBuild(result) {
  if (result.step === 'prepare') { failed = { text: 'ライブラリを準備できませんでした', detail: result.says, ways: [['ライブラリを見る', () => libraries.open()]] }; return; }
  if (result.step === 'crash') {
    const says = /^Error: (.*[ぁ-んァ-ヶ].*)$/m.exec(result.log)?.[1]; // what the page itself says is in Japanese
    failed = { text: '道具を準備できませんでした', detail: says ?? 'インターネットにつながっているか確かめて、もう一度押してください。', log: result.log };
    return;
  }
  mistake = mistakeIn(result);
  showMistake();
  const wrong = mistake;
  const look = () => { showFile(wrong.file); editors[wrong.file].select(wrong.place[1], wrong.place[1]); editors[wrong.file].reveal(...wrong.place); };
  failed = {
    text: wrong.file ? `${wrong.file === mainFile() ? '' : `${wrong.file}の`}${wrong.line}行目に、直す所があります` : 'このままでは動かせません',
    detail: wrong.says || 'くわしい出力を見てください。',
    ways: [
      ...(wrong.mend ? [[wrong.mend.label, () => mendNow(wrong)]] : []),
      ...(wrong.header ? [[FIND_LIBRARY, () => libraries.open(wrong.header)]] : []),
      ...(wrong.setting ? [[wrong.setting[2], () => { setOption(...wrong.setting); run(); }]] : []),
      ...(wrong.file ? [['そこを見る', look]] : []),
    ],
    log: wrong.known ? null : result.log,
  };
  if (wrong.file) look();
}

async function chooseAgain() {
  $('menu').hidePopover();
  try {
    await chooseBoard({ again: true });
    failed = null;
  } catch (error) {
    if (!cancelled(error)) failed = { text: 'このボードは使えません', detail: error.message };
  }
  lookForBoard();
}
$('run').onclick = run;
$('choose').onclick = chooseAgain;

// ---- what the board says: it comes by itself once the browser has been told of the port

const LIMIT = 100_000; // characters kept
const NXP = 0x1fc9;
const plotter = new Plotter({ canvas: $('plot-canvas'), legend: $('plot-legend'), tip: $('plot-tip') });
let portKnown = false;
let listening = null; // the speed that the port is open with
let wanted = false; // whether it should be: it is opened again after the cable has been out
let lineStart = '';
let numbers = 0; // lines in a row that are numbers
let graphWanted = null; // null: whenever there are numbers
let chosen = null; // { speed, instead } of the port, by hand, until the program has another
let resting = false; // whether the port is left to other apps, as asked for

const talks = () => /\bSerial\b/.test(bareCode());
const hears = () => /\bSerial\s*\.\s*(?:read|available|parse|find|peek)/.test(bareCode());

/** What the program opens the port with */
function speedInCode() {
  const code = bareCode();
  const value = /\bSerial\s*\.\s*begin\s*\(\s*(\w+)/.exec(code)?.[1];
  const number = /^\d+$/.test(value ?? '') ? value : new RegExp(`\\b${value}\\b\\s*=?\\s*(\\d+)`).exec(code)?.[1];
  return Number(number) || 115200;
}
const chosenSpeed = () => (chosen?.instead === speedInCode() ? chosen.speed : null);

const SPEEDS = [9600, 19200, 38400, 57600, 115200, 230400];
/** The two lists of speeds: where the text is garbled, and in the settings */
function showSpeeds() {
  const now = chosenSpeed();
  for (const select of [$('baud'), $('speed')]) {
    const all = [...new Set([...SPEEDS, now ?? SPEEDS[0]])].sort((a, b) => a - b);
    select.replaceChildren(new Option(`プログラムに合わせる（${speedInCode()}）`, ''), ...all.map((n) => new Option(n, n)));
    select.value = now ?? '';
    select.onchange = async () => {
      chosen = select.value ? { speed: Number(select.value), instead: speedInCode() } : null;
      showSpeeds();
      if (listening !== null) { clearTalk(); await listen().catch(() => {}); }
      showTalk();
    };
  }
  $('listening').textContent = listening !== null ? '受け取りをやめる' : '文字を受け取る';
  $('listening').disabled = !('serial' in navigator);
}
$('listening').onclick = async () => {
  if (listening === null) await listenNow();
  else {
    resting = true;
    wanted = false;
    await monitor.close();
  }
  showSpeeds();
};

const monitor = new SerialMonitor({
  onText(text) {
    plotter.feed(text);
    const box = $('monitor');
    box.textContent = (box.textContent + text.replaceAll('\r', '')).slice(-LIMIT);
    const lines = (lineStart + text).split(/\r?\n/);
    lineStart = lines.pop().slice(-1000);
    for (const line of lines) if (line.trim()) numbers = parseLine(line) ? numbers + 1 : 0;
    showTalk();
    toEnd();
  },
  onClose() { listening = null; showTalk(); },
});

// The newest is kept in view, until somebody scrolls away from it
let following = true;
const toEnd = () => { if (following) $('monitor').scrollTop = $('monitor').scrollHeight; };
$('monitor').onscroll = () => { const box = $('monitor'); following = box.scrollHeight - box.scrollTop - box.clientHeight < 20; };
new ResizeObserver(toEnd).observe($('monitor'));

function clearTalk() {
  following = true;
  $('monitor').textContent = '';
  lineStart = '';
  numbers = 0;
  plotter.clear();
  plotter.begin();
  showTalk();
}

function showTalk() {
  if (!program) return;
  const text = $('monitor').textContent;
  const ran = onBoard?.id === program.id;
  const canListen = 'serial' in navigator && listening === null && boardHere && (ran || portKnown);
  // Before the first run there is nothing to see in it
  $('talk').hidden = $('board-grip').hidden = !text && listening === null && !(talks() && (ran || running || (canListen && ranBefore === program.id)));
  $('talk').classList.toggle('live', listening !== null);
  $('clear').hidden = !text;
  const graph = numbers >= 3 ? graphWanted ?? true : graphWanted === true && !$('plot').hidden;
  $('plot').hidden = !graph;
  $('graph').hidden = numbers < 3 && !graph;
  $('graph').textContent = graph ? '文字だけ' : 'グラフで見る';
  $('listen').hidden = !canListen;
  $('talk-note').hidden = Boolean(text) && !canListen;
  $('talk-note').firstElementChild.textContent = listening !== null ? '待っています…'
    : !('serial' in navigator) ? 'このブラウザーでは受け取れません。'
      : resting ? '受け取りをやめています。'
        : wanted ? 'ケーブルが抜けたようです。つなぎ直すと、また届きます。'
          : ran && !portKnown ? 'ボードが文字を送っています。はじめてのときだけ、もう一度「MCU-LINK…」を選びます。次からは自動で届きます。'
            : 'プログラムがSerial.printで送った文字が、ここに出ます。';
  $('send').hidden = !(listening !== null && hears());
  const strange = (text.slice(-400).match(/[\ufffd\0-\x08\x0e-\x1f]/g) ?? []).length;
  const garbled = strange > 20 || (listening !== null && chosenSpeed() !== null);
  if (garbled && $('garbled').hidden) showSpeeds();
  $('garbled').hidden = !garbled;
  $('garbled').firstElementChild.textContent = strange > 20 ? '文字が化けています。送る速さが違うのかもしれません。' : '受け取る速さを、手で選んでいます。';
}

async function lookForPort() {
  const ports = await navigator.serial?.getPorts().catch(() => []) ?? [];
  portKnown = ports.filter((p) => p.getInfo().usbVendorId === NXP).length === 1;
}

async function listen() {
  const now = chosenSpeed() ?? speedInCode();
  if (listening === now) return;
  if (listening !== null) await monitor.close();
  await monitor.open(now);
  listening = now;
  wanted = true;
  resting = false;
  portKnown = true;
}

/** Before the program starts, so that its first words are not missed */
async function listenAhead() {
  await lookForPort();
  if (talks() && portKnown && !resting) await listen().catch(() => {}); // another program may have it: there is the button
}

async function listenNow() {
  try {
    await listen();
    plotter.begin();
  } catch (error) {
    if (!cancelled(error)) note(`文字を受け取れません。ほかのアプリがボードを使っていないか確かめてください（${error.message}）`, 20);
  }
  showTalk();
}
$('listen').onclick = listenNow;
navigator.serial?.addEventListener('connect', async () => {
  await lookForPort();
  if (wanted && listening === null && portKnown) await listen().catch(() => {});
  showTalk();
});
$('clear').onclick = clearTalk;
$('graph').onclick = () => { graphWanted = $('plot').hidden; showTalk(); };
$('plot-points').onchange = () => { plotter.shown = Number($('plot-points').value); };
$('plot-pause').onclick = () => {
  plotter.paused = !plotter.paused;
  $('plot-pause').textContent = plotter.paused ? '続ける' : '止める';
};
$('send').onsubmit = async (event) => {
  event.preventDefault();
  if (listening === null) return;
  await monitor.send(`${$('input').value}\n`);
  $('input').value = '';
};

// ---- the shelf: what somebody has made, and the examples

const openLesson = async (name) => {
  try {
    openProgram(programs.make({ title: LESSONS[name].title, name, files: await lessonFiles(name), from: name }));
  } catch (error) {
    note(error.message);
  }
};
function newProgram() {
  openProgram(programs.make({ title: programs.freeTitle('新しいプログラム'), name: 'program', files: { 'program.ino': EMPTY } }));
}

function card(files, title, about, onclick) {
  const element = document.createElement('div');
  element.className = 'card';
  const open = button('', onclick);
  const text = document.createElement('span');
  text.append(Object.assign(document.createElement('strong'), { textContent: title }), Object.assign(document.createElement('small'), { textContent: about }));
  open.append(smallBoard(files), text);
  element.append(open);
  return element;
}

async function showShelf() {
  const mine = programs.list();
  $('mine').hidden = !mine.length;
  $('mine').querySelector('.cards').replaceChildren(...mine.map((p) => {
    const one = card(p.files, p.title, p.id === program.id ? '開いています' : programs.whenText(p.updated), () => { if (p.id !== program.id) openProgram(p); $('shelf').close(); });
    if (p.id === program.id) return one;
    const remove = button('消す', () => {
      programs.remove(p.id);
      const gone = document.createElement('div');
      gone.className = 'card gone';
      gone.append(`「${p.title}」を消しました`, button('元に戻す', () => { programs.restore(p); gone.replaceWith(one); }));
      one.replaceWith(gone);
    });
    remove.className = 'remove';
    remove.setAttribute('aria-label', `「${p.title}」を消す`);
    one.append(remove);
    return one;
  }));
  $('shelf').showModal();
  $('lessons').replaceChildren(...await Promise.all(Object.entries(LESSONS).map(async ([name, { title, about }]) =>
    card(await lessonFiles(name).catch(() => ({})), title, about, () => openLesson(name)))));
}
$('open').onclick = showShelf;
$('new').onclick = newProgram;
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.onclick = (e) => { if (e.target === dialog) dialog.close(); }; // beside it
}

const exampleList = new ExampleList(async (open) => {
  const { name, files, libraries = [] } = await open();
  openProgram(programs.make({ title: LESSONS[name]?.title ?? name, name, files, libraries, from: name in LESSONS ? name : null }));
  return true;
});
/** @param {string} [text] to begin with */
async function showExamples(text = '') {
  const added = await libraries.examples();
  exampleList.set({ core: {}, added });
  exampleList.show(text);
  try {
    exampleList.set({ core: (await coreInfo(newest)).examples, added });
  } catch (error) {
    $('example-status').textContent = `お手本を読み込めません。${error.message}`;
  }
}
$('more-examples').onclick = () => showExamples();

// ---- libraries, and what hardly anybody needs

const FIND_LIBRARY = LIBRARY_LIST ? 'ライブラリをさがす' : 'ライブラリを足す';
const libraries = new LibraryDialog({
  current: () => program.libraries,
  change: (added) => change({ libraries: added }),
  openExamples: showExamples,
});

/** Something of the program that is not in its code: core, options or libraries */
function change(parts) {
  Object.assign(program, parts);
  edited();
}
function setOption(menu, value) {
  const { [menu]: old, ...rest } = program.options;
  change({ options: value === Object.keys(MENUS[menu].values)[0] ? rest : { ...rest, [menu]: value } });
}

const settings = new SettingsDialog({
  program: () => program,
  change,
  async build() {
    const key = keyOf(program);
    return { result: await build(), current: () => key === keyOf(program) };
  },
});

$('add-library').onclick = () => { $('menu').hidePopover(); libraries.open(); };
$('open-settings').onclick = () => { $('menu').hidePopover(); showSpeeds(); settings.open(); };
$('menu').onbeforetoggle = () => {
  const names = program.libraries.filter((l) => !l.dependency).map((l) => l.name);
  $('add-library').lastElementChild.textContent = names.length ? `${names[0]}${names.length > 1 ? `ほか${names.length - 1}` : ''}` : 'センサーや画面など';
  $('open-settings').lastElementChild.textContent = unusual(program);
};

// ---- to and from the computer, and links

$('open-folder').onclick = async () => {
  try {
    const opened = await openSketch();
    const { name, files, project, projectFile, folder } = opened;
    openProgram(programs.make({
      title: programs.freeTitle(name), name, files, project, projectFile, folder, kept: true, core: coreOf(project, BOARD_ID),
      options: Object.fromEntries(Object.entries(optionsOf(project, BOARD_ID)).filter(([menu]) => menu in MENUS)),
      libraries: await readLibraries(opened),
    }));
  } catch (error) {
    if (!cancelled(error)) { $('shelf').close(); note(error.message, 20); }
  }
};

$('save').onclick = async () => {
  $('menu').hidePopover();
  let saving = program;
  if (!saving.folder) {
    const name = NAME.test(program.title) ? program.title : prompt('フォルダーの名前（英数字と _ - . だけ）', program.name)?.trim();
    if (!name) return;
    if (!NAME.test(name)) { note(`使えない名前です: ${name}`); return; }
    if (name !== program.name) { saving = renamed(program, name); openProgram(saving); saving = program; }
  }
  const { core, options, libraries: added, projectFile } = saving;
  const files = { ...saving.files }; // typing may go on meanwhile
  let { project } = saving;
  let left = '';
  try {
    if (coreOf(project, BOARD_ID) !== core) project = withCore(project, BOARD_ID, core);
    project = withLibraries(withOptions(project, BOARD_ID, Object.keys(MENUS), options), BOARD_ID, added);
  } catch (error) {
    ({ project } = saving);
    left = `コアの版やライブラリは、${projectFile}に書けませんでした: ${error.message}`;
  }
  try {
    if (project !== null) files[projectFile] = project;
    for (const { dir, key } of added) {
      const copy = dir && await ask('files', key);
      for (const [f, data] of Object.entries(copy || {})) files[`${dir}/${f}`] = data;
    }
    const folder = await saveSketch({ ...saving, files }, (name) => confirm(`「${name}」というフォルダーがあります。中の同じ名前のファイルを置き換えますか？`));
    if (!folder) return;
    Object.assign(saving, { folder, project });
    note(`フォルダー「${folder.name}」に保存しました。${left}`, left ? 30 : 8);
  } catch (error) {
    if (!cancelled(error)) note(`保存できません: ${error.message}`, 20);
  }
};

$('share').onclick = async () => {
  $('menu').hidePopover();
  try {
    const link = await linkTo(program);
    await navigator.clipboard.writeText(link);
    const here = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    const left = program.libraries.filter((l) => l.dir).map((l) => l.name);
    note([
      `リンクをコピーしました。${here ? 'いまの画面はこのパソコンの中だけのものなので、ほかの人は開けません。' : '開いた人は、このプログラムの写しを使えます。'}`,
      left.length ? `.zipから足したライブラリ（${left.join('、')}）は入っていません。` : '',
      link.length > 8000 ? '長いので、送り方によっては途中で切れます。' : '',
    ].join(''), 12);
  } catch (error) {
    note(`リンクをコピーできません: ${error.message}`);
  }
};

async function openLink() {
  try {
    const shared = await sketchInLink();
    if (!shared) return false;
    openProgram(programs.make({ ...shared, title: programs.freeTitle(shared.name), kept: true }));
    note('リンクのプログラムを開きました。知らない人のものは、動かす前に中身を確かめてください。', 20);
    return true;
  } catch (error) {
    note(error.message, 20);
    return false;
  }
}
window.addEventListener('hashchange', openLink);

// ---- the page as it was until the end of 2026 (classic.html) keeps its one sketch in the same browser

/** What is there and not here goes on the shelf, so that nothing seems lost */
function takeDraft() {
  let old = null;
  try { old = JSON.parse(localStorage.getItem('sketch')); } catch { /* damaged */ }
  if (!old?.changed || old.taken || !old.files?.[`${old.name}.ino`]) return;
  const same = (p) => JSON.stringify([p.files, p.libraries, p.options, p.core]) === JSON.stringify([old.files, old.libraries, old.options, old.core]);
  if (programs.list().some(same)) return;
  const { name, files, core, options, libraries, project, projectFile } = old;
  programs.restore(programs.make({ title: programs.freeTitle(name), name, files, core, options, libraries, project, projectFile, kept: true }));
  localStorage.setItem('sketch', JSON.stringify({ ...old, taken: true })); // once only
}

// ---- keys, and the sizes of the places

const mac = /^Mac/.test(navigator.platform);
for (const kbd of document.querySelectorAll('kbd[data-key]')) kbd.textContent = `${mac ? '⌘' : 'Ctrl+'}${kbd.dataset.key}`;
$('run').title = `${mac ? '⌘' : 'Ctrl+'}Enter`;
document.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || document.querySelector('dialog[open]')) return;
  const inCode = $('editor').contains(document.activeElement) || $('find').contains(document.activeElement);
  const does = { Enter: run, u: run, s: () => $('save').click(), f: inCode ? () => find.show() : null }[e.key];
  if (!does) return;
  e.preventDefault();
  if (!e.repeat) does();
}, { capture: true });

const SIZES = 'mcx-web-ide.sizes';
let sizes = {};
try { sizes = JSON.parse(localStorage.getItem(SIZES)) ?? {}; } catch { /* damaged: as at first */ }

/**
 * A grip to drag, or to move with the arrow keys; a double click brings the usual size back
 * @param {string} name of the variable in style.css
 * @param {{ of: string, least: number, most: () => number, across?: boolean }} job of: what gets larger, below or right of it when across
 */
function grip(id, name, { of, least, most, across = false }) {
  const set = (size) => {
    if (size === null) { delete sizes[name]; document.documentElement.style.removeProperty(`--${name}`); return; }
    sizes[name] = Math.round(Math.min(Math.max(least, size), most()));
    document.documentElement.style.setProperty(`--${name}`, `${sizes[name]}px`);
  };
  const keepSizes = () => { try { localStorage.setItem(SIZES, JSON.stringify(sizes)); } catch { /* only for the next time */ } };
  const now = () => (across ? $(of).offsetWidth : $(of).offsetHeight);
  const at = (e) => (across ? -e.pageX : e.pageY);
  const [less, more] = across ? ['ArrowRight', 'ArrowLeft'] : ['ArrowUp', 'ArrowDown'];
  const handle = $(id);
  handle.title = `ドラッグで${across ? '幅' : '高さ'}を変える（ダブルクリックで元に戻す）`;
  handle.onpointerdown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); // no text gets selected on the way
    handle.setPointerCapture(e.pointerId);
    const start = now() - at(e);
    handle.onpointermove = (move) => set(start + at(move));
    handle.onlostpointercapture = () => { handle.onpointermove = null; keepSizes(); };
  };
  handle.ondblclick = () => { set(null); keepSizes(); };
  handle.onkeydown = (e) => {
    if (e.key !== less && e.key !== more) return;
    e.preventDefault();
    set(now() + (e.key === more ? 30 : -30));
    keepSizes();
  };
  if (sizes[name]) set(sizes[name]);
}
grip('divider', 'side', { of: 'desk', least: 300, most: () => window.innerWidth * 0.6, across: true });
grip('board-grip', 'board', { of: 'board', least: 120, most: () => window.innerHeight * 0.6 });
grip('editor-grip', 'editor', { of: 'editor', least: 160, most: () => window.innerHeight * 3 });

// ---- start

takeDraft();
await lookForPort();
if (!await openLink()) {
  const last = programs.current();
  if (last) openProgram(last);
  else await openLesson('BlinkSerial');
}
lookForBoard();
