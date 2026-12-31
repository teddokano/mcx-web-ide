// The page: the code, the board, and one button for those who have never programmed a board. The rest is
// done without being asked (saving, checking, connecting), or shown when it is needed. view.js has it
// look another way for those who know more; lang.js has all that it says
import { BoardView, bare, givenNames, smallBoard } from './board.js';
import { LIBRARY_LIST } from './config.js';
import { BOARD_ID, BOARD_NAME, MENUS, coreInfo, newest, versions } from './cores.js';
import { Editor } from './editor.js';
import { ExampleList } from './examples.js';
import { characterAt, explain, misplaced, repair } from './explain.js';
import { NAME, openSketch, readSketch, saveSketch, withKind, wrongFile, wrongName } from './files.js';
import { FindBar } from './find.js';
import { boardIsHere, chooseBoard, writeSketch } from './flash.js';
import { format } from './format.js';
import { addressOf, hasSetup, sketchesAt } from './github.js';
import { inOwnWindow, key, mac, pressed } from './keys.js';
import { isC, isCode, isLeftOut } from './kinds.js';
import { Told, amount, language, list, say, together, tongue } from './lang.js';
import { LESSONS, empty, inThisLanguage, lessonFiles } from './lessons.js';
import { LibraryDialog, ask, readLibraries } from './libraries.js';
import { Plotter, parseLine } from './plotter.js';
import * as programs from './programs.js';
import { coreOf, optionsOf, placesIn, withCore, withLibraries, withOptions, withPlaces } from './project.js';
import { PublishDialog } from './publish.js';
import { showRelease, startRelease } from './release.js';
import { SerialMonitor } from './serial.js';
import { SettingsDialog, unusual } from './settings.js';
import { isPlace, linkTo, sketchInLink } from './share.js';
import { knows, modeTitle, openView, setTalk, showsOrder, startView, toggleRail, toggleVerbose, view } from './view.js';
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
  $('note').textContent = program.kept ? say('note.kept') : '';
}

function keep() {
  try {
    programs.keep(program);
    if (!$('note').classList.contains('news')) showKept();
  } catch (error) {
    note(say('note.noRoom', { error: error.message }), 60);
  }
}

// ---- the program and its files

const mainFile = () => `${program.name}.ino`;
const codeFiles = () => Object.keys(program.files).filter(isCode);
const bareCode = () => codeFiles().map((f) => bare(program.files[f])).join('\n');
/** What a build depends on: the same key gives the same result */
const keyOf = (p) => {
  const all = Object.entries(p.files);
  const code = all.filter(([f]) => isCode(f));
  const files = Object.fromEntries(all.filter(([f]) => isCode(f) || code.some(([, text]) => text.includes(f.split('/').at(-1))))); // #include "table.txt"
  return JSON.stringify([p.core, p.options, p.name, files, p.libraries.map((l) => l.key)]);
};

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
  showTitle();
  editFiles(mainFile());
  mistake = null;
  failed = null;
  advice = null;
  graphWanted = null;
  chosen = null;
  report = null;
  verified = null;
  clearTalk();
  keep();
  showKept();
  showAll();
  for (const dialog of document.querySelectorAll('dialog[open]:not(#view)')) dialog.close(); // from there it is only in another language
  if (started) checkSoon(0);
}

function editFiles(first) {
  editors = {};
  $('editor').replaceChildren();
  Object.keys(program.files).forEach(addEditor);
  showFile(first);
}

/** An example that nobody has changed is called as the view has it */
function showTitle() {
  if (!program.kept && program.from) program.title = titleOf(program.from);
  $('title').value = program.title;
}

function addEditor(file) {
  editors[file] = new Editor({
    value: program.files[file],
    label: file,
    plain: !isCode(file),
    onInput(text) { program.files[file] = text; edited(); find.refresh(); },
    onCursor: () => { showMeaning(); showCursor(); showMistakeWhenLeft(); },
  });
  $('editor').append(editors[file].element);
}

function showFile(file) {
  editors[shown]?.showMatches([]);
  shown = file;
  const files = Object.keys(program.files);
  for (const f of files) editors[f].element.hidden = f !== file;
  $('tabs').hidden = files.length < 2 && !view.tabs;
  $('menu-tidy').disabled = $('bar-tidy').disabled = !isC(file);
  $('tabs').replaceChildren(...files.map((f) => {
    const tab = button(f, () => showFile(f));
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-selected', f === file);
    return tab;
  }), ...(file === mainFile() ? [] : [button(say('bar.removeFile'), () => {
    delete program.files[file];
    editors[file].element.remove();
    delete editors[file];
    showFile(mainFile());
    edited();
    note(say('note.fileRemoved', { file }));
  })]), ...(view.tabs ? [Object.assign(button('＋', addFile), { title: say('bar.addFile'), ariaLabel: say('bar.addFile') })] : []));
  const tab = $('tabs').querySelector('[aria-selected=true]');
  $('tabs').scrollTop = tab.offsetTop - $('tabs').offsetTop - ($('tabs').clientHeight - tab.offsetHeight) / 2;
  find.refresh();
  showMeaning();
  showCursor();
}

/** In the line at the bottom, for those who have it */
function showCursor() {
  const editor = editors[shown];
  if (!view.line || !editor) return;
  const lines = editor.value.slice(0, editor.selection[1]).split('\n');
  $('cursor').textContent = say('bar.cursor', { line: lines.length, column: lines.at(-1).length + 1 });
}

const find = new FindBar($('find'), () => editors[shown]);
$('search').onclick = $('bar-search').onclick = () => { $('menu').hidePopover(); find.show(); };

/** Puts the file in sight in order */
async function tidy() {
  $('menu').hidePopover();
  if (!isC(shown)) { note(say('note.notCode', { file: shown })); return; }
  const editor = editors[shown];
  const loading = setTimeout(() => note(say('note.tidyLoading'), 60), 400);
  try {
    let code;
    let text;
    do text = await format(code = editor.value); while (code !== editor.value); // somebody has gone on in the meantime
    if (editor !== editors[shown]) { note(say('note.tidyLeft')); return; }
    note(editor.reshape(text) ? say('note.tidied', { key: mac ? '⌘Z' : 'Ctrl+Z' }) : say('note.tidyAlready'));
  } catch (error) {
    note(say('note.tidyFailed', { error: error.message }), 20);
  } finally {
    clearTimeout(loading);
  }
}
$('menu-tidy').onclick = $('bar-tidy').onclick = tidy;

$('title').onchange = () => {
  const title = $('title').value.trim();
  if (!title || title === program.title) { $('title').value = program.title; return; }
  // Those who know of sketches expect the file to have the name too
  if (knows() && NAME.test(title) && !program.folder && !(`${title}.ino` in program.files)) program = renamed(program, title);
  program.title = title;
  program.kept = true;
  program.updated = Date.now();
  if (!(shown in program.files)) openProgram(program);
  keep();
  showKept();
};
$('title').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) $('title').blur(); };

/** With another name for its files */
function renamed(p, name) {
  const { [`${p.name}.ino`]: text, ...rest } = p.files;
  return { ...p, name, files: { [`${name}.ino`]: text, ...rest } };
}

/**
 * Asks for a name, and says there what is wrong with it until it is a good one
 * @param {{ title: string, label: string, hint: string, does: string, name?: string, wrong: (name: string) => string }} about does: the button
 * @returns {Promise<string | null>} null: never mind
 */
function askName({ title, label, hint, does, name = '', wrong }) {
  const dialog = $('name');
  const form = dialog.querySelector('form');
  const text = $('name-text');
  const complain = (what) => { $('name-wrong').textContent = what; text.setAttribute('aria-invalid', Boolean(what)); };
  $('name-title').textContent = title;
  form.querySelector('label').textContent = label;
  form.querySelector('button').textContent = does;
  $('name-hint').textContent = hint;
  text.value = name;
  complain('');
  text.oninput = () => complain('');
  return new Promise((done) => {
    let good = null;
    form.onsubmit = (e) => {
      e.preventDefault();
      const what = wrong(text.value.trim());
      if (what) { complain(what); text.focus(); return; }
      good = text.value.trim();
      dialog.close();
    };
    dialog.onclose = () => done(good);
    dialog.showModal();
    text.select();
  });
}

async function addFile() {
  $('menu').hidePopover();
  const answer = await askName({
    title: say('bar.addFile'), label: say('name.file'), does: say('name.fileAdd'), hint: say('name.fileHint'),
    wrong: (name) => wrongFile(withKind(name), Object.keys(program.files)),
  });
  if (!answer) return;
  const file = withKind(answer);
  program.files[file] = '';
  addEditor(file);
  showFile(file);
  edited();
  editors[file].select(0, 0);
  if (isLeftOut(file)) note(say('note.leftOut', { file }), 30);
}
$('add-file').onclick = addFile;

// ---- the meaning of the code at the cursor, and its place on the board

const board = new BoardView($('board'), ({ names }) => {
  // From the label to the code: the next place that has one of the names
  const pattern = new RegExp(`\\b(?:${names.join('|')})\\b`, 'g');
  const file = [shown, ...codeFiles()].find((f) => isCode(f) && bare(program.files[f]).search(pattern) >= 0);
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
  const found = touched && isCode(shown) ? wordsFor(editor.value, editor.selection[1]) : null;
  $('meaning').classList.toggle('idle', !found);
  $('meaning').firstElementChild.textContent = found?.code ?? '';
  $('meaning').lastElementChild.textContent = found ? found.says : touched ? '' : say('words.idle');
  board.choose(found?.words ?? []);
}

// ---- building: while nobody waits for it, too, to find mistakes early

const builder = new Worker(new URL('./builder.js', import.meta.url), { type: 'module' });
const waiting = []; // for the answers, in the order of the questions
let built = null; // the last result, with its key
let building = null;
let fetched = null; // how much of the tools: [done, total]
let onStep = null;
let saying = ''; // what the build that is going on has said so far

builder.onmessage = ({ data }) => {
  if (data.type === 'download') fetched = [data.done, data.total];
  if (data.type === 'done') { fetched = null; saying = ''; waiting.shift().resolve(data); }
  else if (data.type === 'said') { saying += data.text; if (running && view.output) showLog(output()); }
  else onStep?.(data);
};
builder.onerror = (e) => waiting.shift()?.resolve({ step: 'crash', code: -1, log: e.message, files: {} });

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
      waiting.push({ resolve, key });
      builder.postMessage({ board: BOARD_ID, core, options: usable, name, files, libraries: libraries.map((l) => l.key), tongue: tongue() });
    });
    // One that failed for the lack of the tools may go well the next time
    if (r.step !== 'crash') built = { ...r, key };
    return { ...r, key };
  })();
  building = { key, result };
  result.then(() => { if (building?.key === key) building = null; });
  return result;
}

const MESSAGE = /^([^:\n]+):(\d+):(\d+): (?:fatal )?error: (.*)$/gm;

/** What is wrong, when it is no place in the code. setting: the one that may help: [menu, value, what to say of it] */
function troubleIn({ log, step, full }) {
  if (full === 'ram') return { says: say('trouble.ram'), known: true };
  if (full) {
    const { opt, eeprom } = program.options;
    const setting = opt !== 'os' ? ['opt', 'os', say('trouble.useOs')]
      : eeprom !== 'off' && !/\bEEPROM\b/.test(bareCode()) ? ['eeprom', 'off', say('trouble.useEeprom')] : null;
    return { says: together(say('trouble.flash'), setting ? '' : say('trouble.flashLess')), known: true, setting };
  }
  if (/error: .*EEPROM is set to None/.test(log)) return { says: say('trouble.eeprom'), known: true, setting: ['eeprom', 'on', say('trouble.eepromOn')] };
  if (step === 'library') return { says: say('trouble.library') };
  return null;
}

/** The first mistake that a build has found: where it is, what it means, and how to mend it */
function mistakeIn({ log, code, step, full }) {
  if (code === 0) return null;
  const m = [...log.matchAll(MESSAGE)].find(([, f]) => f in program.files);
  const missing = /fatal error: '([^'\n]+)' file not found/.exec(log)?.[1];
  // One of the sketch's own, or one of a library
  const own = missing && (/^(?:\.|src\/)/.test(missing) || Object.keys(program.files).some((f) => f.includes('/') && missing.startsWith(f.slice(0, f.indexOf('/') + 1))));
  const header = own ? undefined : missing;
  if (!m) return { log, header, ...(header ? null : troubleIn({ log, step, full })) ?? { says: explain(/^.*error: .*$/m.exec(log)?.[0] ?? log, log) } };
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
  const says = own ? misplaced(missing) : explain(message, log, names);
  return {
    file, line, header, log,
    known: Boolean(says),
    says: says || say('explain.unknown', { message: m[4] }),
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
  if (running || !view.check) return;
  checkTimer = setTimeout(check, wait);
}

async function check() {
  if (!versions.includes(program.core)) return;
  started = true;
  const key = keyOf(program);
  const result = await build();
  if (key !== keyOf(program) || running || !view.check) return;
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
  else if (header) element.append(button(findLibrary(), () => libraries.open(header)));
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
/** @param {() => object} tell called again when other words are in use */
function fail(tell) { failed = { ...tell(), tell }; }
let advice = null; // from a lesson, after it has run: its key in lang/
let look = null; // what there is to see on the board now, as far as the lesson knows: its key
let onBoard = null; // { id, key, usage } of the program that this page has written last
let ranBefore = localStorage.getItem('mcx-web-ide.ran'); // the id of the last program, or null
let report = null; // of the last build that was asked for: { result, more }, more being what came after it
let verified = null; // { key, usage } of a build that went well and was only that

function guide(kind, text, detail = '', ways = []) {
  $('guide').dataset.kind = kind;
  if ($('guide-text').textContent !== text) $('guide-text').textContent = text; // or a screen reader says it again
  $('guide-detail').textContent = detail;
  $('ways').replaceChildren(...ways.map(([label, does]) => button(label, does)));
  const mark = $('mark'); // of what has come of it; while it goes on, progress() shows how far it is
  mark.hidden = kind !== 'ok' && kind !== 'bad';
  mark.ariaHidden = String(kind !== 'busy'); // the text says it
  mark.classList.remove('turning');
  $('part').hidden = true;
  showLog(view.output ? output() : kind === 'bad' ? failed?.log ?? '' : '');
  $('try').hidden = !(view.tries && advice && (kind === 'ok' || kind === 'changed'));
  $('try').replaceChildren(Object.assign(document.createElement('b'), { textContent: say('guide.try') }), advice ? say(advice) : '');
  $('desk').classList.toggle('first', kind === 'rest' && showsOrder() && !ranBefore && !boardHere && 'usb' in navigator); // 1, 2, 3
}

/** The tools' output; a message about a line of the program leads to it */
let logShown = '';
function showLog(text) {
  const log = $('log');
  const atEnd = !logShown || log.scrollTop + log.clientHeight > log.scrollHeight - 30;
  $('log-box').hidden = !text;
  if (text === logShown) return;
  logShown = text;
  log.replaceChildren(...text.split(/^([^:\n]+:\d+:\d+: (?:fatal )?(?:error|warning|note): .*|(?:clang(?:\+\+)?|ld\.lld|size) .*)$/m).map((piece, i) => {
    if (i % 2 && /^(clang|ld\.lld|size)[+ ]/.test(piece)) return Object.assign(document.createElement('span'), { className: 'command', textContent: piece });
    const [, file, line, column] = i % 2 ? /^([^:]+):(\d+):(\d+)/.exec(piece) : [];
    if (!(file in program.files)) return piece;
    const link = button(piece, () => {
      if (!(file in program.files)) return;
      showFile(file);
      const there = program.files[file].split('\n')[line - 1] ?? '';
      editors[file].goTo(Number(line), characterAt(there, Number(column)) + 1);
    });
    link.className = / (?:fatal )?error: /.test(piece) ? 'error' : '';
    return link;
  }));
  if (!view.verbose) log.scrollTop = 0;
  else {
    const wrong = !running && log.querySelector('.error');
    if (wrong) log.scrollTop += wrong.getBoundingClientRect().top - log.getBoundingClientRect().top - 20;
    else if (atEnd) log.scrollTop = log.scrollHeight;
  }
}

const sizesOf = ({ usage }) => (usage ? list(Object.entries({ flash: say('output.flash'), ram: 'RAM' }).map(([kind, place]) => {
  const { used, size } = usage[kind];
  return say('output.size', { place, percent: Math.round(100 * used / size), used: amount(used), size: amount(size) });
})) : '');

/** Not where the output has them too */
const sizesHere = (of) => (knows() && !view.output ? sizesOf(of) : '');
const seconds = (ms, digits = 1) => say('output.seconds', { n: (ms / 1000).toFixed(digits) });

/** For the output: what the tools say but for the table of sizes, the libraries, and the sizes in short. Or all that was done */
function reportOf({ result, more }) {
  const { step, log = '', said, libraries: used = [], hidden = [], says, times = {} } = result ?? {};
  const parts = view.verbose ? Object.entries({ compile: 'sketch', library: 'library', link: 'link' }).filter(([k]) => times[k]).map(([k, name]) => say('output.partSeconds', { part: say(`output.${name}`), n: (times[k] / 1000).toFixed(2) })) : [];
  return [
    ...hidden.map((name) => say('output.hidden', { name })),
    view.verbose && said ? `${said.trim()}\n` : log.replace(/^.*\.elf\s*:\n(?:section\s|\s*\n)[\s\S]*/m, '').trim(),
    step === 'prepare' ? says : '', // else it is in the log
    used.length ? say('output.libraries', { names: list(used) }) : '',
    result?.code === 0 ? `${sizesOf(result)}${times.total ? `\n${say(parts.length ? 'output.builtParts' : 'output.built', { time: seconds(times.total), parts: list(parts) })}` : ''}` : '',
    more,
  ].filter(Boolean).join('\n');
}

/** What there is to see of a build: as it comes while it goes on, for those who want that, and what has come of it after that */
function output() {
  if (report) return reportOf(report);
  return running && view.verbose && waiting[0]?.key === building?.key ? saying : '';
}

/** The pie left of the heading; without a total it turns */
function progress(done, total) {
  const mark = $('mark');
  const share = total ? Math.min(1, done / total) : 0.25;
  mark.hidden = false;
  mark.classList.toggle('turning', !total);
  mark.style.setProperty('--done', share);
  mark.ariaValueNow = total ? String(Math.round(100 * share)) : null;
}

function showGuide() {
  if (running) return;
  if (failed) { guide('bad', failed.text, failed.detail, failed.ways); return; }
  if (!newest) { guide('bad', say('guide.noParts'), say('guide.noPartsDetail')); return; }
  if (!versions.includes(program.core)) {
    guide('bad', say('guide.otherCore', { core: program.core }), say('guide.otherCoreDetail', { newest }), [[say('guide.otherCoreChange', { newest }), () => change({ core: newest })]]);
    return;
  }
  if (!('usb' in navigator)) { guide('bad', say('guide.noUsb'), say('guide.noUsbDetail')); return; }
  if (onBoard?.id === program.id && boardHere) {
    if (onBoard.key === keyOf(program)) { guide('ok', say('guide.written'), view.tries && look ? say(look) : sizesHere(onBoard), nextWays()); return; }
    if (verified?.key !== keyOf(program)) { guide('changed', say('guide.changed')); return; }
  }
  if (verified?.key === keyOf(program)) { guide('ok', say('guide.verified'), sizesHere(verified)); return; }
  if (boardHere) guide('rest', say('guide.here'), say('guide.hereDetail'));
  else if (ranBefore) guide('rest', say('guide.away'), say(view.board ? 'guide.awayPicture' : 'guide.usb'));
  else if (showsOrder()) guide('rest', say('guide.first'), say('guide.firstDetail'));
  else guide('rest', say('guide.none'), together(say('guide.usb'), say('guide.noneDetail')));
}

/** The next change to try in a lesson, or the next lesson */
function takeAdvice() {
  const lesson = LESSONS[program.from];
  const text = codeFiles().map((f) => program.files[f]).join('\n');
  const at = `lessons.${program.from}`;
  const tries = Object.keys(lesson?.tries ?? {});
  const done = (name) => lesson.tries[name](bareCode(), text);
  const next = tries.find((name) => !done(name));
  advice = next ? `${at}.${next}` : null;
  // Changed in some other way, it does what only its author knows
  const last = tries.findLast(done);
  look = last ? `${at}.${last}Look` : lesson && !program.kept ? `${at}.look` : null;
}
function nextWays() {
  const lesson = LESSONS[program.from];
  if (!lesson || advice || !view.tries) return [];
  return lesson.next ? [[say('guide.nextLesson', { title: titleOf(lesson.next) }), () => openLesson(lesson.next)]] : [[say('guide.nextOwn'), newProgram]];
}

function showBoard() {
  const first = showsOrder() && !boardHere && !ranBefore && 'usb' in navigator;
  board.show({ files: program.files, first, plug: boardHere ? null : say(first ? 'board.plugFirst' : 'board.plug') });
  const words = (tag, textContent) => Object.assign(document.createElement(tag), { textContent });
  $('bar-state').replaceChildren(words('span', BOARD_NAME), ' ', words('small', say(boardHere ? 'bar.connected' : 'bar.unconnected')));
  $('bar-state').classList.toggle('connected', boardHere);
}

function showAll() {
  showBoard();
  const { core, options } = program;
  const [opt, eeprom] = Object.keys(MENUS).map((menu) => options[menu] ?? MENUS[menu][0]);
  $('made-with').textContent = say('bar.madeWith', { core, opt: opt === 'os' ? 'Os' : 'O2', eeprom: say(eeprom === 'off' ? 'bar.eepromOff' : 'bar.eepromOn') });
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

/** Of the writing: where each starts in the pie, its share of it, and what it is called */
const PARTS = { Erase: [0, 0.2, 'erase'], Program: [0.2, 0.6, 'write'], Verify: [0.8, 0.2, 'check'] };

/** One pie and one heading for all of it, as it is short; what goes on is in small letters */
function showWriting(operation, done, total) {
  const [from, share, name] = PARTS[operation] ?? [];
  if (!name || !total) return;
  const all = from + share * Math.min(1, done / total);
  progress(all, 1);
  showPart(`${say(`guide.${name}`)} ${Math.floor(100 * all + 1e-6)}%`);
}

function showPart(text) {
  $('part').hidden = !knows();
  $('part').textContent = text;
}

function showStep(data) {
  const mega = (n) => Math.round(n / 1e6);
  const now = data?.type === 'download' ? [data.done, data.total] : fetched;
  if (now && data?.type !== 'step') {
    guide('busy', say('guide.tools'), say('guide.toolsDetail', { size: `${mega(now[0])}${now[1] ? ` / ${mega(now[1])}` : ''}` }));
    progress(...now);
  } else if (data?.label === 'library') { guide('busy', say('guide.library'), data.detail || say('guide.libraryDetail')); progress(0, null); }
  else { guide('busy', say('guide.compiling')); progress(0, null); }
}

function setRunning(on) {
  running = on;
  if (!on && untranslated) translate();
  for (const id of ['run', 'bar-verify', 'menu-verify']) $(id).disabled = on;
}

/** Only builds it, and says how that went */
async function verify() {
  $('menu').hidePopover();
  if (running || !versions.includes(program.core)) return;
  clearTimeout(checkTimer);
  setRunning(true);
  failed = null;
  report = null;
  started = true;
  onStep = showStep;
  showStep();
  const key = keyOf(program);
  const result = await build();
  onStep = null;
  setRunning(false);
  report = { result, more: '' };
  verified = result.code === 0 ? { key, usage: result.usage } : null;
  if (result.code !== 0) cannotBuild(result, verify);
  showAll();
}
$('bar-verify').onclick = $('menu-verify').onclick = verify;

async function run() {
  if (running || !versions.includes(program.core)) return;
  clearTimeout(checkTimer);
  setRunning(true);
  failed = null;
  report = null;
  const { id } = program;
  try {
    // Before the build: the browser lets a click open its list only for a few seconds
    if (!boardHere) guide('busy', say('guide.choosing'));
    const { serialNumber: serial } = await chooseBoard();
    boardHere = true;
    showBoard();
    started = true;
    onStep = showStep;
    showStep();
    const key = keyOf(program);
    const result = await build();
    onStep = null;
    report = { result, more: '' };
    if (result.code !== 0) { cannotBuild(result, run); return; }
    guide('busy', say('guide.writing'), say('guide.writingDetail')); // a line that comes and goes would move the output
    progress(0, null);
    showPart(say('guide.connect'));
    await listenAhead();
    let first = true;
    const since = performance.now();
    const took = await writeSketch({
      elf: result.files[`${program.name}.ino.elf`],
      serial,
      onProgress(operation, done, total) {
        if (first) { first = false; clearTalk(); } // the old program has stopped
        showWriting(operation, done, total);
      },
    });
    const parts = Object.entries({ connect: took.connect, erase: took.erase, write: took.program, check: took.verify });
    report.more = say('output.written', { time: seconds(performance.now() - since), parts: list(parts.map(([what, s]) => say('output.partTime', { part: say(`guide.${what}`), n: s.toFixed(1) }))) });
    onBoard = { id, key, usage: result.usage };
    ranBefore = id;
    localStorage.setItem('mcx-web-ide.ran', id);
    takeAdvice();
  } catch (error) {
    fail(() => cancelled(error) ? {
      text: say('guide.notChosen'), detail: say('guide.notChosenDetail'),
    } : { // What the page has no words for is only for the output
      text: say('guide.notWritten'), detail: error instanceof Told ? error.message : say('guide.notWrittenDetail'), ways: [[say('bar.chooseBoard'), chooseAgain]], log: `${error.kind ?? ''} ${error.stack ?? error}` });
    if (failed.log) report = { result: report?.result ?? null, more: failed.log };
  } finally {
    setRunning(false);
    onStep = null;
    await lookForBoard();
  }
}

/** @param {() => void} again what to do once a setting has been changed */
function cannotBuild(result, again) {
  if (result.step === 'prepare') { fail(() => ({ text: say('guide.noLibrary'), detail: result.says, ways: [[say('guide.seeLibraries'), () => libraries.open()]] })); return; }
  if (result.step === 'crash') {
    fail(() => ({ text: say('guide.noTools'), detail: result.says ?? say('guide.noToolsDetail'), log: result.log }));
    return;
  }
  mistake = mistakeIn(result);
  showMistake();
  fail(() => told(result, again));
  if (mistake.file) lookAt(mistake);
}
function lookAt({ file, place }) { showFile(file); editors[file].select(place[1], place[1]); editors[file].reveal(...place); }
function told(result, again) {
  const wrong = mistakeIn(result);
  return {
    text: wrong.file ? say(wrong.file === mainFile() ? 'guide.mistake' : 'guide.mistakeIn', wrong) : say('guide.notBuilt'),
    detail: wrong.says || say('guide.notBuiltDetail'),
    ways: [
      ...(wrong.mend ? [[wrong.mend.label, () => mendNow(wrong)]] : []),
      ...(wrong.header ? [[findLibrary(), () => libraries.open(wrong.header)]] : []),
      ...(wrong.setting ? [[wrong.setting[2], () => { setOption(...wrong.setting); again(); }]] : []),
      ...(wrong.file ? [[say('guide.goThere'), () => lookAt(wrong)]] : []),
    ],
    log: wrong.known ? null : result.log,
  };
}

async function chooseAgain() {
  $('menu').hidePopover();
  try {
    await chooseBoard({ again: true });
    failed = null;
  } catch (error) {
    if (!cancelled(error)) fail(() => ({ text: say('guide.wrongBoard'), detail: error.message }));
  }
  lookForBoard();
}
$('run').onclick = run;
$('choose').onclick = $('bar-state').onclick = chooseAgain;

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
/** The lists of speeds: where the text is garbled, in the settings, and in the monitor for those who have it there */
let speedShown = null;
function showSpeeds() {
  const now = chosenSpeed();
  speedShown = speedInCode();
  for (const select of [$('baud'), $('speed'), $('talk-speed')]) {
    const all = [...new Set([...SPEEDS, now ?? SPEEDS[0]])].sort((a, b) => a - b);
    select.replaceChildren(new Option(say(select.id === 'talk-speed' ? 'talk.auto' : 'talk.asInCode', { speed: speedInCode() }), ''), ...all.map((n) => new Option(n, n)));
    select.value = now ?? '';
    select.onchange = async () => {
      chosen = select.value ? { speed: Number(select.value), instead: speedInCode() } : null;
      showSpeeds();
      if (listening !== null) { clearTalk(); await listen().catch(() => {}); }
      showTalk();
    };
  }
  for (const id of ['listening', 'port']) {
    $(id).textContent = say(listening !== null ? 'talk.stop' : 'talk.start');
    $(id).disabled = !('serial' in navigator);
  }
  $('port').dataset.icon = listening !== null ? 'unplug' : 'plug';
}
$('listening').onclick = $('port').onclick = async () => {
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
    put(stamped(text.replaceAll('\r', '')));
    lately = (lately + text).slice(-400);
    const lines = (lineStart + text).split(/\r?\n/);
    lineStart = lines.pop().slice(-1000);
    for (const line of lines) if (line.trim()) numbers = parseLine(line) ? numbers + 1 : 0;
    showTalk();
    toEnd();
  },
  onClose() { listening = null; showSpeeds(); showTalk(); },
});

let kept = 0; // characters in the monitor
let lately = ''; // the last ones from the board
/** Adds to what is there, so that a selection in it stays; the oldest goes when there is too much */
function put(text, sent = false) {
  if (!text) return;
  const box = $('heard');
  if (sent) box.append(Object.assign(document.createElement('span'), { className: 'sent', textContent: text }));
  else if (box.lastChild?.nodeType === Node.TEXT_NODE) box.lastChild.appendData(text);
  else box.append(text);
  kept += text.length;
  while (kept > LIMIT) {
    const first = box.firstChild;
    const length = first.textContent.length;
    const cut = first.nodeType === Node.TEXT_NODE ? Math.min(kept - LIMIT, length) : length;
    if (cut === length) first.remove();
    else first.deleteData(0, cut);
    kept -= cut;
  }
}

const time = () => (view.serial && $('stamp').checked ? new Date().toTimeString().slice(0, 8) + `.${String(Date.now() % 1000).padStart(3, '0')}  ` : '');
let atStart = true; // whether the next character begins a line
/** With the time at the start of each line, for those who want it */
function stamped(text) {
  const now = time();
  return text.split('\n').map((piece, i) => {
    if (i) atStart = true;
    if (!piece) return '';
    const start = atStart ? now : '';
    atStart = false;
    return start + piece;
  }).join('\n');
}

// The newest is kept in view, until somebody scrolls away from it
let following = true;
const toEnd = () => { if (view.serial ? $('follow').checked : following) $('monitor').scrollTop = $('monitor').scrollHeight; };
$('monitor').onscroll = () => { const box = $('monitor'); following = box.scrollHeight - box.scrollTop - box.clientHeight < 20; };
new ResizeObserver(toEnd).observe($('monitor'));

function clearTalk() {
  following = true;
  atStart = true;
  $('heard').replaceChildren();
  kept = 0;
  lately = '';
  lineStart = '';
  numbers = 0;
  plotter.clear();
  plotter.begin();
  showTalk();
}

function showTalk() {
  if (!program) return;
  const text = kept > 0;
  const ran = onBoard?.id === program.id;
  const canListen = 'serial' in navigator && listening === null && boardHere && (ran || portKnown);
  // Before the first run there is nothing to see in it
  const needed = text || listening !== null || (talks() && (ran || running || (canListen && ranBefore === program.id)));
  $('talk').hidden = !(view.talk ?? (view.monitor || needed));
  $('board-grip').hidden = $('talk').hidden || view.below || !view.board;
  $('talk-grip').hidden = $('talk').hidden;
  if (view.serial && speedShown !== speedInCode()) showSpeeds();
  $('bar-monitor').setAttribute('aria-pressed', !$('talk').hidden);
  $('talk').classList.toggle('live', listening !== null);
  $('clear').hidden = !text && !view.serial; // with more buttons beside it, it keeps its place
  $('clear').disabled = !text;
  const graph = numbers >= 3 ? graphWanted ?? view.graph : graphWanted === true && !$('plot').hidden;
  $('plot').hidden = !graph;
  $('graph').hidden = numbers < 3 && !graph;
  $('graph').textContent = say(graph ? 'talk.text' : 'talk.graph');
  $('graph').dataset.icon = graph ? 'text' : 'graph';
  $('plot-pause').textContent = say(plotter.paused ? 'talk.resume' : 'talk.pause');
  $('plot-pause').dataset.icon = plotter.paused ? 'resume' : 'pause';
  $('listen').hidden = !canListen;
  $('port').hidden = !view.serial || canListen; // one of the two is enough
  $('talk-note').hidden = text && !canListen;
  $('talk-note').firstElementChild.textContent = say(listening !== null ? 'talk.waiting'
    : !('serial' in navigator) ? 'talk.notHere' : resting ? 'talk.resting' : wanted ? 'talk.lost' : ran && !portKnown ? 'talk.choosePort' : 'talk.nothing');
  $('send').hidden = !(listening !== null ? view.serial || hears() : view.serial && !view.inside);
  $('monitor').hidden = !text && !(view.inside && !$('send').hidden);
  for (const e of $('send').elements) e.disabled = listening === null;
  const strange = (lately.match(/[\ufffd\0-\x08\x0e-\x1f]/g) ?? []).length;
  const garbled = strange > 20 || (listening !== null && chosenSpeed() !== null);
  if (garbled && $('garbled').hidden) showSpeeds();
  $('garbled').hidden = !garbled || (view.serial && strange <= 20);
  $('garbled').firstElementChild.textContent = say(strange > 20 ? 'talk.garbled' : 'talk.byHand');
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
  showSpeeds();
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
    if (!cancelled(error)) note(say('note.notReceived', { error: error.message }), 20);
  }
  showTalk();
}
$('listen').onclick = listenNow;

/** As others have it: opening the monitor takes the port, and closing it leaves the port to other apps */
async function toggleTalk() {
  $('menu').hidePopover();
  const open = $('talk').hidden;
  setTalk(open);
  resting = !open;
  if (!open) wanted = false;
  if (open && listening === null && boardHere && 'serial' in navigator) await listenNow();
  if (!open) await monitor.close();
}
$('bar-monitor').onclick = $('menu-monitor').onclick = toggleTalk;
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
  showTalk();
};
$('send').onsubmit = async (event) => {
  event.preventDefault();
  if (listening === null) return;
  const line = $('input').value;
  $('input').value = '';
  if (view.inside) { // it stays among the board's words, in another colour
    put(time() + line || ' ', true);
    showTalk();
    toEnd();
  }
  await monitor.send(`${line}${view.serial ? $('ending').value : '\n'}`).catch((error) => note(say('note.notSent', { error: error.message }), 20));
};
// In the monitor itself: a click anywhere, or just typing, goes to its last line
$('monitor').onclick = () => { if (view.inside && getSelection().isCollapsed) $('input').focus({ preventScroll: true }); };
$('monitor').onkeydown = (e) => {
  if (view.inside && e.target === $('monitor') && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) $('input').focus({ preventScroll: true });
};

// ---- the shelf: what somebody has made, and the examples

const titleOf = (name) => (knows() || !(name in LESSONS) ? name : say(`lessons.${name}.title`));
const openLesson = async (name) => {
  try {
    openProgram(programs.make({ title: titleOf(name), name, files: await lessonFiles(name), from: name }));
  } catch (error) {
    note(error.message);
  }
};
function newProgram() {
  $('menu').hidePopover();
  if (knows()) {
    const name = programs.freeName();
    openProgram(programs.make({ title: name, name, files: { [`${name}.ino`]: empty() } }));
    return;
  }
  openProgram(programs.make({ title: programs.freeTitle(say('shelf.newTitle')), name: 'program', files: { 'program.ino': empty() } }));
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
  $('open-wrong').textContent = '';
  $('github-sketches').hidden = true;
  const mine = await Promise.all(programs.list().map(inThisLanguage));
  $('mine').hidden = !mine.length;
  $('none').hidden = mine.length > 0 || !$('first-examples').hidden;
  $('mine').querySelector('.cards').replaceChildren(...mine.map((p) => {
    const one = card(p.files, p.title, p.id === program.id ? say('shelf.now') : programs.whenText(p.updated), () => { if (p.id !== program.id) openProgram(p); $('shelf').close(); });
    if (p.id === program.id) return one;
    const remove = button(say('shelf.remove'), () => {
      programs.remove(p.id);
      const gone = document.createElement('div');
      gone.className = 'card gone';
      gone.append(say('shelf.removed', { title: p.title }), button(say('shelf.back'), () => { programs.restore(p); gone.replaceWith(one); }));
      one.replaceWith(gone);
    });
    remove.className = 'remove';
    remove.setAttribute('aria-label', say('shelf.removeOne', { title: p.title }));
    one.append(remove);
    return one;
  }));
  $('shelf').showModal();
  if ($('first-examples').hidden) return;
  $('lessons').replaceChildren(...await Promise.all(Object.keys(LESSONS).map(async (name) =>
    card(await lessonFiles(name).catch(() => ({})), say(`lessons.${name}.title`), say(`lessons.${name}.about`), () => openLesson(name)))));
}
$('rail-toggle').onclick = toggleRail;
$('verbose').onclick = toggleVerbose;
$('open').onclick = showShelf;
$('menu-open').onclick = () => { $('menu').hidePopover(); showShelf(); };
$('new').onclick = $('bar-new').onclick = $('menu-new').onclick = newProgram;
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.onclick = (e) => { if (e.target === dialog) dialog.close(); }; // beside it
}

const exampleList = new ExampleList(async (open) => {
  const { name, files, libraries = [] } = await open();
  openProgram(programs.make({ title: titleOf(name), name, files, libraries, from: name in LESSONS ? name : null }));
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
    $('example-status').textContent = say('examples.notLoaded', { error: error.message });
  }
}
$('more-examples').onclick = () => showExamples();
$('bar-examples').onclick = $('menu-examples').onclick = () => { $('menu').hidePopover(); showExamples(); };

// ---- libraries, and what hardly anybody needs

const findLibrary = () => say(LIBRARY_LIST ? 'guide.findLibrary' : 'guide.addLibrary');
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
  change({ options: value === MENUS[menu][0] ? rest : { ...rest, [menu]: value } });
}

const settings = new SettingsDialog({
  program: () => program,
  change,
  async build() {
    const key = keyOf(program);
    return { result: await build(), current: () => key === keyOf(program) };
  },
});

$('add-library').onclick = $('bar-libraries').onclick = () => { $('menu').hidePopover(); libraries.open(); };
$('open-view').onclick = () => { $('menu').hidePopover(); openView(); };
$('open-settings').onclick = $('made-with').onclick = () => { $('menu').hidePopover(); showSpeeds(); settings.open(); };
$('menu').onbeforetoggle = () => {
  const names = program.libraries.filter((l) => !l.dependency).map((l) => l.name);
  $('add-library').querySelector('small').textContent = names.length > 1 ? say('menu.andMore', { name: names[0], n: names.length - 1 }) : names[0] ?? say('menu.librariesFor');
  $('open-settings').querySelector('small').textContent = unusual(program);
  $('open-view').querySelector('small').textContent = modeTitle();
};

// ---- to and from the computer, GitHub and links

/** @param {object} opened of readSketch() @returns {Promise<programs.Program>} */
const programOf = async ({ name, files, project, projectFile, folder }) => programs.make({
  title: programs.freeTitle(name), name, files, project, projectFile, kept: true, core: coreOf(project, BOARD_ID),
  options: Object.fromEntries(Object.entries(optionsOf(project, BOARD_ID)).filter(([menu]) => menu in MENUS)),
  libraries: await readLibraries({ project, folder }),
});
/** What has not been read of a folder, or '' */
function notRead(left) {
  if (!left.length) return '';
  const names = list(left.slice(0, 5).map((name) => say('note.fileName', { name })));
  return say('note.notRead', { files: left.length > 5 ? say('note.notReadMore', { files: names, n: left.length - 5 }) : names });
}

$('open-folder').onclick = async () => {
  $('open-wrong').textContent = '';
  try {
    const opened = await openSketch();
    openProgram({ ...await programOf(opened), folder: opened.folder });
    if (opened.left.length) note(notRead(opened.left), 30);
  } catch (error) {
    if (!cancelled(error)) $('open-wrong').textContent = error.message;
  }
};

/** Opens what an address on GitHub leads to; of several sketches, the one that is chosen in the shelf */
async function openFromGitHub(address) {
  const { mains, open } = await sketchesAt(address);
  const take = async (main) => {
    const { folder, alone, library, gist } = open(main);
    const opened = await readSketch(folder);
    if (alone) for (const [f, text] of Object.entries(opened.files)) if (f.endsWith('.ino') && f !== `${opened.name}.ino` && hasSetup(text)) delete opened.files[f];
    const next = await programOf(opened);
    next.gist = gist;
    let without = '';
    // As with those in the list of examples: it is there with its library. A gist says where those from GitHub are
    const places = gist ? placesIn(next.project).filter(isPlace).slice(0, 20).map((place) => {
      const [, repo, path, at] = /^([^/]+\/[^/@]+)\/?(.*)@([0-9a-f]{40})$/.exec(place);
      return { repo, path, at };
    }) : [];
    if (gist) next.project = withPlaces(next.project, []);
    for (const place of [library, ...places].filter(Boolean)) {
      await ask('addRepository', place).then((l) => next.libraries.push(l), (error) => { without = say('library.notAdded', { error: error.message }); });
    }
    openProgram(next);
    note(together(say('github.opened', { name: opened.name }), without, notRead(opened.left)), 30);
  };
  if (mains.length === 1) { await take(mains[0]); return; }
  if (!$('shelf').open) await showShelf();
  $('github-sketches').hidden = false;
  $('github-sketches').querySelector('h3').textContent = say('github.choose', { n: mains.length });
  $('github-sketches').querySelector('.list').replaceChildren(...mains.map((main) =>
    button(main.replace(/^(.*\/)?([^/]+)\/\2\.ino$/, '$1$2'), () => reading(() => take(main)))));
}
/** Does it, and says in the shelf that it is going on, and what goes wrong */
async function reading(what) {
  const all = $('shelf').querySelectorAll('#github button, #github-sketches button');
  for (const b of all) b.disabled = true;
  $('open-wrong').textContent = '';
  $('github').querySelector('button').textContent = say('github.reading');
  try {
    await what();
  } catch (error) {
    $('open-wrong').textContent = error.message;
  } finally {
    for (const b of all) b.disabled = false;
    $('github').querySelector('button').textContent = say('shelf.githubOpen');
  }
}
$('github').onsubmit = (e) => {
  e.preventDefault();
  $('github-sketches').hidden = true;
  const address = addressOf($('github-address').value);
  if (!address) { $('open-wrong').textContent = $('github-address').value.trim() && say('github.notAddress'); return; }
  reading(() => openFromGitHub(address));
};

/** The text of its sketch.yaml, with what has been chosen here */
function projectOf({ project, core, options, libraries }) {
  if (coreOf(project, BOARD_ID) !== core) project = withCore(project, BOARD_ID, core);
  return withLibraries(withOptions(project, BOARD_ID, Object.keys(MENUS), options), BOARD_ID, libraries);
}

$('save').onclick = $('bar-save').onclick = async () => {
  $('menu').hidePopover();
  let saving = program;
  if (!saving.folder) {
    const name = NAME.test(program.title) ? program.title : await askName({
      title: say('menu.save'), label: say('name.folder'), does: say('name.folderChoose'), hint: say('name.folderHint', { letters: say('name.letters') }), name: program.name, wrong: wrongName,
    });
    if (!name) return;
    if (name !== program.name) { saving = renamed(program, name); openProgram(saving); saving = program; }
  }
  const { libraries: added, projectFile } = saving;
  const files = { ...saving.files }; // typing may go on meanwhile
  let { project } = saving;
  let left = '';
  try {
    project = projectOf(saving);
  } catch (error) {
    ({ project } = saving);
    left = say('note.notInProject', { file: projectFile, error: error.message });
  }
  try {
    if (project !== null) files[projectFile] = project;
    for (const { dir, key } of added) {
      const copy = dir && await ask('files', key);
      for (const [f, data] of Object.entries(copy || {})) files[`${dir}/${f}`] = data;
    }
    const folder = await saveSketch({ ...saving, files }, (name) => confirm(say('folder.replace', { name })));
    if (!folder) return;
    Object.assign(saving, { folder, project });
    note(together(say('note.saved', { name: folder.name }), left), left ? 30 : 8);
  } catch (error) {
    if (!cancelled(error)) note(say('note.notSaved', { error: error.message }), 20);
  }
};

$('share').onclick = async () => {
  $('menu').hidePopover();
  try {
    const link = await linkTo(program);
    await navigator.clipboard.writeText(link);
    const here = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    const left = program.libraries.filter((l) => l.dir && !l.github).map((l) => l.name);
    note(together(
      say('note.linkCopied'),
      say(here ? 'note.linkHere' : 'note.linkCopy'),
      left.length ? say('note.linkWithout', { names: list(left) }) : '',
      link.length > 8000 ? say('note.linkLong') : '',
    ), 12);
  } catch (error) {
    note(say('note.linkFailed', { error: error.message }));
  }
};

new PublishDialog({
  program: () => program, projectOf,
  changed: ({ id, gist }) => {
    if (program.id === id) { program.gist = gist; keep(); return; }
    const other = programs.list().find((p) => p.id === id); // another one has been opened meanwhile
    if (other) programs.restore({ ...other, gist });
  },
});

async function openLink() {
  try {
    const shared = await sketchInLink();
    if (!shared) return false;
    openProgram(programs.make({ ...shared, title: programs.freeTitle(shared.name), kept: true }));
    note(say('note.linkOpened'), 20);
    return true;
  } catch (error) {
    note(error.message, 20);
    return false;
  }
}

/** #github=<owner>/<repository>/tree/<branch>/<folder> and #gist=<number>, for a link in somebody's README */
async function openLinkToGitHub() {
  const [, where, rest] = /^#(github|gist)=(.+)$/.exec(location.hash) ?? [];
  if (!where) return;
  history.replaceState(null, '', location.pathname + location.search); // else a reload would bring it back
  const address = addressOf(`https://${where === 'gist' ? 'gist.' : ''}github.com/${rest}`);
  note(say('github.reading'), 60);
  try {
    if (!address) throw new Error(say('github.notFound'));
    await openFromGitHub(address);
    if ($('github-sketches').offsetParent) showKept(); // they are to be chosen from
  } catch (error) {
    note(error.message, 30);
  }
}
window.addEventListener('hashchange', async () => { if (!await openLink()) openLinkToGitHub(); });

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

function stepFile(by) {
  const files = Object.keys(program.files);
  showFile(files[(files.indexOf(shown) + by + files.length) % files.length]);
  editors[shown].select(...editors[shown].selection);
}
const DOES = {
  run, verify, tidy, open: showShelf, new: newProgram, addFile, monitor: toggleTalk, rail: toggleRail,
  save: () => $('save').click(), libraries: () => $('add-library').click(), settings: () => $('open-settings').click(), view: () => $('open-view').click(),
  find: () => find.show(), findSelected: () => find.show(), findNext: () => find.go(1), findPrevious: () => find.go(-1),
  nextFile: () => stepFile(1), previousFile: () => stepFile(-1),
};
document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  const name = pressed(e, view.keys);
  if (!name) return;
  // Elsewhere in the page the browser's own search is of more use to a beginner
  if (name === 'find' && !view.keys && !$('editor').contains(document.activeElement) && !$('find').contains(document.activeElement)) return;
  e.preventDefault();
  if (!e.repeat || name.startsWith('findN') || name.startsWith('findP')) DOES[name]();
}, { capture: true });

// In a window of its own, all of these reach the page. The browser says when it can make one
let offer = null;
const showOffer = () => { $('own-window').hidden = !offer || !view.keys || inOwnWindow(); };
addEventListener('beforeinstallprompt', (e) => { offer = e; showOffer(); });
addEventListener('appinstalled', () => { offer = null; showOffer(); });
$('own-window').onclick = async () => {
  $('menu').hidePopover();
  const asked = offer;
  offer = null; // it can ask only once
  showOffer();
  await asked.prompt();
};

const SIZES = 'mcx-web-ide.sizes';
let sizes = {};
try { sizes = JSON.parse(localStorage.getItem(SIZES)) ?? {}; } catch { /* damaged: as at first */ }

/**
 * A grip to drag, or to move with the arrow keys; a double click brings the usual size back
 * @param {string} name of the variable in style.css
 * @param {{ of: string, least: number, most: () => number, across?: boolean, after?: boolean }} job of: what gets larger;
 * across: its width; after: it is below the grip, or right of it
 */
function grip(id, name, { of, least, most, across = false, after = across }) {
  const set = (size) => {
    if (size === null) { delete sizes[name]; document.documentElement.style.removeProperty(`--${name}`); return; }
    sizes[name] = Math.round(Math.min(Math.max(least, size), most()));
    document.documentElement.style.setProperty(`--${name}`, `${sizes[name]}px`);
  };
  const keepSizes = () => { try { localStorage.setItem(SIZES, JSON.stringify(sizes)); } catch { /* only for the next time */ } };
  const now = () => (across ? $(of).offsetWidth : $(of).offsetHeight);
  const at = (e) => (across ? e.pageX : e.pageY) * (after ? -1 : 1);
  const [less, more] = across ? ['ArrowRight', 'ArrowLeft'] : after ? ['ArrowDown', 'ArrowUp'] : ['ArrowUp', 'ArrowDown'];
  const handle = $(id);
  handle.dataset.across = across;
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
grip('dock-grip', 'dock', { of: 'dock', least: 90, most: () => window.innerHeight * 0.7, after: true });
grip('talk-grip', 'talk', { of: 'talk', least: 240, most: () => window.innerWidth * 0.75, across: true });
grip('editor-grip', 'editor', { of: 'editor', least: 160, most: () => window.innerHeight * 3 });

// ---- start

/** What the view does not say by itself, as it stays there all the time */
function showFixed() {
  for (const handle of document.querySelectorAll('.grip')) handle.title = say(handle.dataset.across === 'true' ? 'grip.width' : 'grip.height');
  for (const option of $('plot-points').options) option.textContent = say('plot.lines', { count: option.value });
  $('own-window').lastElementChild.textContent = say('menu.windowKeys', { a: key('T'), b: key('N') });
}

let untranslated = false;
/** A lesson is there in every language. What somebody has changed in it stays */
async function translate() {
  untranslated = running; // it is being written to the board
  if (running) return;
  const now = await inThisLanguage(program);
  if (now === program || now.id !== program.id) return;
  program = now;
  showTitle();
  editFiles(shown);
  keep();
  showAll();
  if (started) checkSoon(0);
}

let spoken = language();
/** What has been said in the other language is not kept: it is found out once more */
function inAnotherLanguage() {
  if (spoken === language()) return;
  spoken = language();
  built = building = report = failed = mistake = null;
  for (const editor of Object.values(editors)) { editor.mark([]); editor.showNotes([]); }
  plotter.repaint();
  translate();
}

startView(() => {
  showFixed();
  showRelease();
  if (!program) return;
  inAnotherLanguage();
  if (failed) fail(failed.tell);
  showTitle();
  showFile(shown);
  editors[shown].resized();
  if (!view.check && mistake) { mistake = null; showMistake(); editors[shown].mark([]); editors[shown].showNotes([]); }
  else if (started) checkSoon(0);
  showKept();
  showSpeeds();
  showAll();
  showOffer();
  toEnd();
  if (running && view.output) showLog(output());
}, () => plotter.repaint());
showFixed();
takeDraft();
startRelease(() => running);
await lookForPort();
if (!await openLink()) {
  const last = programs.current();
  if (last) openProgram(await inThisLanguage(last));
  else await openLesson('BlinkSerial');
  openLinkToGitHub(); // over that, as it may take a while
}
lookForBoard();
