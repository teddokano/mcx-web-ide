// The page: the code, the board, and one button for those who have never programmed a board. The rest is
// done without being asked (saving, checking, connecting), or shown when it is needed. view.js has it
// look another way for those who know more; lang.js has all that it says
import { AgentLink, copiesOf } from './agent.js';
import { Trouble } from './cli.js';
import { pause } from './clock.js';
import { AiDialog } from './ai.js';
import { askName } from './ask.js';
import { packAll, unpackAll } from './backup.js';
import { isKept } from './assets.js';
import { BOARDS, USUAL_BOARD } from './boards.js';
import { BoardView, bare, givenNames, partsIn, placesOn, smallBoard } from './board.js';
import { LIBRARY_LIST } from './config.js';
import { count } from './count.js';
import { MENUS, boards, coreInfo, newestOf, optionsFor, versionsOf } from './cores.js';
import { eraseAll } from './dap.js';
import { Editor } from './editor.js';
import { ExampleList, about, askBoard, forBoards, isCoreGroup } from './examples.js';
import { characterAt, explain, misplaced, repair } from './explain.js';
import { NAME, openSketch, readSketch, saveSketch, withKind, wrongFile, wrongName, writeFiles } from './files.js';
import { FindBar } from './find.js';
import { boardIn, boardOfDevice, boardsHere, chooseBoard, deviceWith, nudge, restart, writeSketch } from './flash.js';
import { format } from './format.js';
import { addressOf, hasSetup, sketchesAt } from './github.js';
import { inOwnWindow, key, mac, pressed, walk } from './keys.js';
import { isC, isCode, isLeftOut } from './kinds.js';
import { Told, amount, language, list, say, together, tongue } from './lang.js';
import { LESSONS, empty, filesFor, inThisLanguage, lessonFiles, lessonsElsewhere } from './lessons.js';
import { LibraryDialog, ask, readLibraries } from './libraries.js';
import { Plotter, parseLine } from './plotter.js';
import { canHave, chosenPlace, openPlace, placeShort, placeText, setPlace, startPlace, usePlace } from './place.js';
import * as programs from './programs.js';
import { boardOf, coreOf, optionsOf, placesIn, withBoard, withCore, withLibraries, withOptions, withPlaces } from './project.js';
import { PublishDialog } from './publish.js';
import { Record, download } from './record.js';
import { releaseNow, showRelease, startRelease } from './release.js';
import { slowEdge } from './slow.js';
import { ReportDialog } from './report.js';
import { forgetPort, givePortBack, keepPort, portFor, portsHere, SerialMonitor, someLeft } from './serial.js';
import { SettingsDialog, unusual } from './settings.js';
import { hasSketch, isPlace, linkTo, onlyHere, sketchIn, sketchInLink } from './share.js';
import { Stops } from './stop.js';
import { knows, modeTitle, offerTheme, openView, setTalk, showsOrder, startView, toggleRail, toggleVerbose, view, viewMode } from './view.js';
import * as screens from './screen.js';
import { Trace } from './trace.js';
import { flashEnd, hasLevel, levelOf, partsOf, textOfLevel, textOfNumber, variablesOf } from './variables.js';
import { Watcher } from './watch.js';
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
/** @param {[string, () => void]} [way] a button: what it is called, and what it does */
function note(text, seconds = 8, way = null) {
  $('note').textContent = text;
  if (way) $('note').append(' ', button(...way));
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
  return JSON.stringify([p.board, p.core, p.options, p.name, files, p.libraries.map((l) => l.key)]);
};

function edited() {
  if (!taking) {
    if (!program.kept) {
      navigator.storage?.persist?.(); // so that the browser does not clear it by itself when room is short
      program.title = programs.freeTitle(program.title);
      $('title').value = program.title;
      program.kept = true;
    }
    program.updated = Date.now();
    keep();
  }
  mistake = null;
  failed = null;
  showAll();
  checkSoon();
}

let taking = false; // while what comes in is from another tab: it is kept already
/**
 * The same program is in another tab too, as a new one begins with the last: what has been changed there is so here as
 * well. Else whoever goes on here would undo it. Nothing is written for it, or that could undo what has been typed there since
 */
function takeFromOtherTab() {
  const other = program && programs.stored(program.id);
  if (!other || running || !(other.updated > program.updated)) return;
  const { folder, disk, name, board, files } = program;
  if (other.name !== name || (other.board ?? USUAL_BOARD) !== board) {
    openProgram({ ...other, ...(other.name === name ? { folder, disk } : {}) });
  } else {
    const names = new Set([...Object.keys(files), ...Object.keys(other.files)]);
    const texts = Object.fromEntries([...names].filter((f) => files[f] !== other.files[f]).map((f) => [f, other.files[f] ?? null]));
    const { files: _, ...rest } = other;
    Object.assign(program, rest, { board });
    taking = true;
    try {
      if (Object.keys(texts).length) putFiles(texts, { quietly: true });
      else showAll();
    } finally { taking = false; }
  }
  showTitle();
  note(say('note.otherTab'));
}
addEventListener('storage', (e) => { if (e.key === programs.KEY) takeFromOtherTab(); });
for (const event of ['focus', 'pageshow']) addEventListener(event, takeFromOtherTab); // it may have slept meanwhile

function openProgram(next) {
  const before = program?.board;
  const board = next.board ?? USUAL_BOARD;
  program = { ...next, board, core: next.core ?? newestOf(board) };
  showTitle();
  editFiles(mainFile());
  mistake = null;
  failed = null;
  advice = null;
  graphWanted = null;
  chosen = null;
  report = null;
  verified = null;
  lookAsBefore();
  clearTalk();
  keep();
  showKept();
  if (before && before !== board) otherBoard();
  showAll();
  for (const dialog of document.querySelectorAll('dialog[open]:not(#view, #theme-dialog, #welcome)')) dialog.close(); // those have nothing to do with it
  if (started) checkSoon(0);
  agent.opened();
}

function editFiles(first) {
  editors = {};
  $('editor').replaceChildren();
  Object.keys(program.files).forEach(addEditor);
  showFile(first);
}

/** In the list of tabs, where somebody sees it who has another page or app in front */
function showAsks() {
  const title = say('page.title', { board: BOARDS[program.board].name });
  document.title = agent.asks ? `● ${say('agent.asksTitle')} — ${title}` : title;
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

function dropFile(file) {
  delete program.files[file];
  editors[file].element.remove();
  delete editors[file];
}

/**
 * Has those files be as they are given, null being none; the others stay
 * @param {Record<string, string | null>} texts
 * @param {{ quietly?: boolean }} [how] quietly: nobody has asked for it just now, so whoever is at something else goes on with that
 */
function putFiles(texts, { quietly = false } = {}) {
  const names = Object.keys(texts);
  for (const file of names.filter((f) => texts[f] === null)) dropFile(file);
  for (const file of names.filter((f) => texts[f] !== null && !(f in program.files))) { program.files[file] = texts[file]; addEditor(file); }
  const there = names.filter((f) => texts[f] !== null);
  if (quietly) {
    const at = document.activeElement;
    const seen = shown in program.files ? shown : mainFile();
    const places = there.map((file) => { editors[file].element.hidden = false; return editors[file].absorb(texts[file]); });
    if (at === document.body || !at) document.activeElement?.blur();
    else at.focus({ preventScroll: true });
    // When nobody is here, and has left nothing half done, they are to see it when they come
    const next = document.hasFocus() || !there.length || taking || agent.unsaved.includes(seen) ? seen : there[0];
    showFile(next);
    if (next === there[0] && !document.hasFocus()) editors[next].reveal(places[0], places[0]);
    edited();
    return;
  }
  showFile(shown in program.files ? shown : mainFile());
  for (const file of [...there].reverse()) { // the first is the one to be seen
    showFile(file); // or its editor could not have the cursor, which it needs to do it
    const at = editors[file].rewrite(texts[file]);
    editors[file].select(at, at);
    editors[file].reveal(at, at);
  }
  edited();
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
    dropFile(file);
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
}, showBoards);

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
const places = []; // the same, for those of whereIs()
let built = null; // the last result, with its key
let outcome = null; // the same, also when it did not come to a build
let building = null;
let fetched = null; // how much of the tools: [done, total]
let onStep = null;
let saying = ''; // what the build that is going on has said so far

builder.onmessage = ({ data }) => {
  if (data.type === 'where') { places.shift()(data.places); return; }
  if (data.type === 'download') fetched = [data.done, data.total];
  if (data.type === 'done') { fetched = null; saying = ''; waiting.shift().resolve(data); }
  else if (data.type === 'said') { saying += data.text; if (running && view.output) showLog(output()); }
  else onStep?.(data);
};
/** Of an address in the program: see where() in builder.js */
const whereIs = (elf, address) => new Promise((resolve) => { places.push(resolve); builder.postMessage({ where: { elf, address } }); });
builder.onerror = (e) => waiting.shift()?.resolve({ step: 'crash', code: -1, log: e.message, files: {} });

function build() {
  const key = keyOf(program);
  if (built?.key === key) return Promise.resolve(built);
  if (building?.key === key) return building.result;
  const { board, name, core, options, libraries } = program;
  const files = { ...program.files }; // typing may go on meanwhile
  const result = (async () => {
    const usable = {};
    try {
      if (Object.keys(options).length) {
        const { options: menus } = await coreInfo(core, board); // another version may not have them
        for (const [menu, value] of Object.entries(options)) if (value in (menus[menu] ?? {})) usable[menu] = value;
      }
      if (libraries.length) {
        onStep?.({ type: 'step', label: 'library', detail: '' });
        await ask('fetch', libraries);
      }
    } catch (error) {
      return { step: 'prepare', code: -1, log: '', says: error.message, files: {}, key, at: Date.now() };
    }
    const r = await new Promise((resolve) => {
      waiting.push({ resolve, key });
      builder.postMessage({ board, core, options: usable, name, files, libraries: libraries.map((l) => l.key), tongue: tongue() });
    });
    // One that failed for the lack of the tools may go well the next time
    const all = { ...r, key, at: Date.now() };
    if (r.step !== 'crash') built = all;
    return all;
  })();
  building = { key, result };
  const late = setTimeout(tellSlow, 5000);
  result.then((r) => { clearTimeout(late); if (building?.key === key) building = null; outcome = r; agent.tell(); });
  return result;
}

let toldSlow = false;
/** A build takes long, and somebody can do something about it: told once. The output says it each time */
function tellSlow() {
  if (toldSlow || document.querySelector('dialog[open], :popover-open') || !slowEdge()) return;
  toldSlow = true;
  $('slow-site').textContent = location.origin;
  $('slow').showPopover();
}
$('slow-close').onclick = () => $('slow').hidePopover();

/** Of the program as it is now, for an AI; null while it is not known */
function outcomeNow() {
  if (!hasCore()) return { code: -1, log: together(say('guide.otherCore', { core: program.core }), say('guide.otherCoreDetail', { newest: newestOf(program.board) })) };
  const now = [built, outcome].find((r) => r?.key === keyOf(program));
  return now ? { code: now.code, at: now.at, usage: now.usage, log: [['crash', 'prepare'].includes(now.step) ? now.says ?? say('guide.noTools') : '', messagesIn(now)].filter(Boolean).join('\n') } : null;
}

const MESSAGE = /^([^:\n]+):(\d+):(\d+): (?:fatal )?error: (.*)$/gm;

/** What is wrong, when it is no place in the code. setting: the one that may help: [menu, value, what to say of it] */
function troubleIn({ log, step, full }) {
  if (full === 'ram') return { says: say('trouble.ram'), known: true };
  if (full) {
    const { opt, eeprom = BOARDS[program.board].menus.includes('eeprom') ? 'on' : 'off' } = program.options;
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
  if (running || !(view.check || agent.on)) return;
  checkTimer = setTimeout(check, wait);
}

async function check() {
  if (!hasCore()) return;
  started = true;
  const key = keyOf(program);
  const result = await build();
  if (key !== keyOf(program) || running || !view.check) return; // without that it was only for an AI
  const wrong = ['crash', 'prepare'].includes(result.step) ? null : mistakeIn(result);
  if (!wrong && mistake?.stop) return; // it can be built, and yet there it has stopped
  mistake = wrong;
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

/** What somebody has left half done is looked at when they come back, if the tools are here already */
async function checkKept() {
  if (!started && view.check && program.kept && hasCore() && await isKept((path) => path.startsWith('toolchain/') || path === `sdk/${program.board}/${program.core}.pack.gz`) && !started) checkSoon(300);
}

// ---- the guide under the button: always one thing, what is so now and what comes next

let running = false;
let boardHere = false;
let units = []; // { board, serial, product } of all that are plugged in, as far as the browser tells
let unit = null; // the serial number of the one that is used: there may be two of the same board
const UNITS = 'mcx-web-ide.units';
let usedUnits = {}; // board -> the one of them that was used last
try { usedUnits = { ...JSON.parse(localStorage.getItem(UNITS)) }; } catch { /* then the first one */ }
function useUnit(board, serial) {
  usedUnits[board] = serial;
  try { localStorage.setItem(UNITS, JSON.stringify(usedUnits)); } catch { /* only for the next time */ }
}
/** What serial.js knows it by */
const placeNow = () => (unit === null ? program.board : `${program.board}/${unit}`);
/** With the end of its serial number, when there are several of this board */
function nameOf(board, serial) {
  const { name } = BOARDS[board];
  const all = units.filter((u) => u.board === board).map((u) => u.serial);
  if (all.length < 2 || !all.includes(serial)) return name;
  let n = 4;
  while (n < serial.length && new Set(all.map((s) => s.slice(-n))).size < all.length) n++;
  return `${name} #${serial.slice(-n)}`;
}
let otherHere = null; // the one that is, when it is not the program's: then the program goes there
let picked = null; // the board that has been set by hand, for which that does not hold
let failed = null; // why the last try to run came to nothing
/** @param {() => object} tell called again when other words are in use */
function fail(tell) { failed = { ...tell(), tell }; }
let advice = null; // from a lesson, after it has run: its key in lang/
let look = null; // what there is to see on the board now, as far as the lesson knows: its key
let onBoard = null; // { id, board, serial, key, usage } of the program that this page has written last
let ranBefore = localStorage.getItem('mcx-web-ide.ran'); // the id of the last program, or null
let report = null; // of the last build that was asked for: { result, more }, more being what came after it
let verified = null; // { key, usage } of a build that went well and was only that

/** @param {string} [where] the board that it has been written to */
function guide(kind, text, detail = '', ways = [], where = '') {
  $('guide-board').textContent = where;
  $('guide-board').hidden = !where;
  $('guide').dataset.kind = kind;
  if ($('guide-text').textContent !== text) $('guide-text').textContent = text; // or a screen reader says it again
  $('guide-detail').textContent = detail;
  $('ways').replaceChildren(...ways.map(([label, does]) => button(label, does)));
  const mark = $('mark'); // of what has come of it; while it goes on, progress() shows how far it is
  mark.hidden = kind !== 'ok' && kind !== 'bad';
  mark.ariaHidden = String(kind !== 'busy'); // the text says it
  mark.classList.remove('turning');
  $('result').dataset.kind = kind;
  $('result').lastElementChild.textContent = text;
  $('result').firstElementChild.hidden = mark.hidden;
  $('result').firstElementChild.classList.remove('turning');
  showResult();
  showPanes();
  $('part').hidden = true;
  showLog(view.output ? output() : kind === 'bad' ? failed?.log ?? '' : '');
  $('try').hidden = !(view.tries && advice && (kind === 'ok' || kind === 'changed'));
  $('try').replaceChildren(Object.assign(document.createElement('b'), { textContent: say('guide.try') }), advice ? say(advice, placesOn(program.board)) : '');
  $('no-board').hidden = !(kind === 'rest' && !boardHere && !otherHere && !ranBefore) && 'usb' in navigator; // for those who may have none
  $('desk').classList.toggle('first', kind === 'rest' && showsOrder() && !ranBefore && !boardHere && !otherHere && 'usb' in navigator); // 1, 2, 3
}

// In a narrow window the guide may be out of sight: then its heading is above the button too, and leads there
let guideSeen = true;
const showResult = () => { $('result').hidden = guideSeen || $('result').dataset.kind === 'rest'; };
new IntersectionObserver(([{ isIntersecting }]) => { guideSeen = isIntersecting; showResult(); }, { rootMargin: '0px 0px -110px' }).observe($('guide-text')); // the button is over the end of the page
$('result').onclick = () => $('guide').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });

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

/** What the tools say but for the table of sizes */
const messagesIn = ({ log = '' }) => log.replace(/^.*\.elf\s*:\n(?:section\s|\s*\n)[\s\S]*/m, '').trim();

/** For the output: what the tools say but for the table of sizes, the libraries, and the sizes in short. Or all that was done */
function reportOf({ result, more }) {
  const { step, log = '', said, libraries: used = [], hidden = [], says, times = {} } = result ?? {};
  const parts = view.verbose ? Object.entries({ compile: 'sketch', library: 'library', link: 'link' }).filter(([k]) => times[k]).map(([k, name]) => say('output.partSeconds', { part: say(`output.${name}`), n: (times[k] / 1000).toFixed(2) })) : [];
  return [
    ...hidden.map((name) => say('output.hidden', { name })),
    view.verbose && said ? `${said.trim()}\n` : messagesIn({ log }),
    step === 'prepare' ? says : '', // else it is in the log
    used.length ? say('output.libraries', { names: list(used) }) : '',
    result?.code === 0 ? `${sizesOf(result)}${times.total ? `\n${say(parts.length ? 'output.builtParts' : 'output.built', { time: seconds(times.total), parts: list(parts) })}` : ''}${times.total > 5000 && slowEdge() ? `\n${say('output.slow')}` : ''}` : '',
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
  for (const one of [mark, $('result').firstElementChild]) {
    one.hidden = false;
    one.classList.toggle('turning', !total);
    one.style.setProperty('--done', share);
  }
  mark.ariaValueNow = total ? String(Math.round(100 * share)) : null;
}

function showGuide() {
  if (running) return;
  if (failed) { guide('bad', failed.text, failed.detail, failed.ways); return; }
  const newest = newestOf(program.board);
  if (!newest) { guide('bad', say('guide.noParts'), say('guide.noPartsDetail')); return; }
  if (!hasCore()) {
    guide('bad', say('guide.otherCore', { core: program.core }), say('guide.otherCoreDetail', { newest }), [[say('guide.otherCoreChange', { newest }), () => change({ core: newest })]]);
    return;
  }
  if (!('usb' in navigator)) { guide('bad', say('guide.noUsb'), say('guide.noUsbDetail')); return; }
  if (onBoard?.id === program.id && boardHere && onBoard.serial === unit) {
    if (onBoard.key === keyOf(program)) { guide('ok', say('guide.written'), view.tries && look ? say(look, placesOn(program.board)) : sizesHere(onBoard), nextWays(), nameOf(onBoard.board, onBoard.serial)); return; }
    if (verified?.key !== keyOf(program)) { guide('changed', say('guide.changed')); return; }
  }
  if (verified?.key === keyOf(program)) { guide('ok', say('guide.verified'), sizesHere(verified), [], BOARDS[program.board].name); return; }
  if (boardHere) guide('rest', say('guide.here'), say('guide.hereDetail'), [], units.filter((u) => u.board === program.board).length > 1 ? nameOf(program.board, unit) : '');
  else if (otherHere) guide('rest', say('guide.otherHere', { board: BOARDS[otherHere].name }), say('guide.otherHereDetail', { board: BOARDS[otherHere].name }));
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
  const { lessons } = BOARDS[program.board];
  const next = lessons[lessons.indexOf(program.from) + 1];
  return next ? [[say('guide.nextLesson', { title: titleOf(next) }), () => openLesson(next)]] : [[say('guide.nextOwn'), newProgram]];
}

function showBoard() {
  const first = showsOrder() && !boardHere && !ranBefore && 'usb' in navigator;
  board.show({ board: program.board, files: program.files, first, plug: boardHere ? null : say(first ? 'board.plugFirst' : 'board.plug') });
  showAsks();
  const words = (tag, textContent) => Object.assign(document.createElement(tag), { textContent });
  $('bar-state').replaceChildren(words('span', nameOf(program.board, unit)), ' ', words('small', say(boardHere ? 'bar.connected' : 'bar.unconnected')));
  $('bar-state').classList.toggle('connected', boardHere);
}

function showAll() {
  showBoard();
  const { core, options } = program;
  const [opt, eeprom] = BOARDS[program.board].menus.map((menu) => options[menu] ?? MENUS[menu][0]);
  $('made-with').textContent = say('bar.madeWith', { board: BOARDS[program.board].name, core, opt: opt === 'os' ? 'Os' : 'O2', eeprom: eeprom ? say(eeprom === 'off' ? 'bar.eepromOff' : 'bar.eepromOn') : '' });
  showGuide();
  showTalk();
  if (!mistake) showMistake();
  agent.show();
  agent.tell();
}

const hasCore = () => versionsOf(program.board).includes(program.core);

/** @param {string | null} [plugged] the board that has just been plugged in */
async function lookForBoard(plugged = null) {
  if (!program) return; // plugged in before there is one: it is looked for at the end of the start
  const { board } = program;
  const all = (await boardsHere().catch(() => [])).filter((u) => versionsOf(u.board).length);
  if (board !== program.board) return; // it is being looked for already
  units = all;
  const here = [...new Set(units.map((u) => u.board))];
  const mine = units.filter((u) => u.board === board).map((u) => u.serial);
  const next = [usedUnits[board], unit].find((serial) => mine.includes(serial)) ?? mine[0] ?? null;
  if (next !== null && unit !== null && next !== unit) leavePort();
  unit = next;
  boardHere = unit !== null;
  if (!boardHere) { tuned = false; forgetStop(); watchSure = null; if (!watcher) watching = { state: 'wait' }; }
  otherHere = boardHere || board === picked ? null : here.includes(plugged) ? plugged : here.length === 1 ? here[0] : null;
  if (otherHere && !running && (otherHere === plugged || (!knows() && !program.kept)) && await follow(otherHere)) return;
  showAll();
}

/** Has the program be for the board that is plugged in or chosen @returns {Promise<boolean>} whether it has: not if something else has been opened meanwhile */
async function follow(board, { asked = false } = {}) {
  const { id, from } = program;
  const { lessons } = BOARDS[board];
  if (!program.kept && from in LESSONS && !lessons.includes(from)) await openLesson(lessons.find((name) => name.endsWith('Graph')), board); // of the sensor that it has
  else if (id === program.id) setBoard(board, { asked: asked && (knows() || program.kept) });
  if (asked && program.board === board) picked = board; // so it stays, though another one may be plugged in
  return program.board === board;
}

/** The program is for another one than what was here until now */
function otherBoard() {
  boardHere = false;
  otherHere = null;
  unit = null;
  leavePort();
  looking = lookForBoard(); // and then showTalk() goes on with the port of this one
}

function leavePort() {
  if ($('invite').matches(':popover-open')) $('invite').hidePopover();
  portKnown = false;
  wanted = false;
  tuned = false;
  trouble = null;
  leaving = stopSearch().then(() => monitor.close());
  clearTalk();
  agent.fresh();
}

/** Has the program be for another board, with the version of the core that it had if there is that */
function setBoard(board, { asked = true } = {}) {
  if (board === program.board) return;
  const { core, options } = program;
  const files = filesFor(program, board);
  const changed = files !== program.files && JSON.stringify(files) !== JSON.stringify(program.files);
  Object.assign(program, { board, files, core: versionsOf(board).includes(core) ? core : newestOf(board), options: optionsFor(board, options) });
  verified = null;
  failed = null;
  picked = asked ? board : null;
  if (changed) editFiles(shown);
  otherBoard();
  if (asked) { edited(); return; }
  keep();
  showAll();
  if (started) checkSoon(0);
}
navigator.usb?.addEventListener('connect', ({ device }) => lookForBoard(boardOfDevice(device)));
navigator.usb?.addEventListener('disconnect', () => lookForBoard());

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
  if (!on) { tellStop(); takeFromOtherTab(); }
  if (!on && !watcher) watching = { state: 'wait' }; // what did not go may go now
  followWatch();
  if (!on && agent.on) checkSoon(0); // something may have come in the meantime
  for (const id of ['run', 'bar-verify', 'menu-verify']) $(id).disabled = on;
  $('again').disabled = $('menu-again').disabled = on || !boardHere;
}

/** Only builds it, and says how that went */
async function verify() {
  $('menu').hidePopover();
  if (running || !hasCore()) return;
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

async function run({ again = false } = {}) {
  if (running || !hasCore()) return;
  clearTimeout(checkTimer);
  setRunning(true);
  forgetStop();
  failed = null;
  report = null;
  tuned = false;
  const { id, board } = program;
  let instead = null;
  try {
    if (!again && otherHere) { instead = otherHere; return; }
    // Before the build: the browser lets a click open its list only for a few seconds
    if (!boardHere) guide('busy', say('guide.choosing'));
    const { serialNumber: serial } = await chooseBoard({ board: BOARDS[board], serial: unit });
    useUnit(board, serial);
    await lookForBoard(); // it may have been allowed just now
    boardHere = true;
    showBoard();
    started = true;
    onStep = showStep;
    showStep();
    const key = keyOf(program);
    const files = codeFiles();
    const result = await build();
    onStep = null;
    report = { result, more: '' };
    if (result.code !== 0) { cannotBuild(result, () => run()); return; }
    guide('busy', say('guide.writing'), say('guide.writingDetail')); // a line that comes and goes would move the output
    progress(0, null);
    showPart(say('guide.connect'));
    await tuning; // it uses the board too
    await followWatch();
    const place = placeNow();
    const search = await listenAhead();
    let first = true;
    let quietFrom = Infinity; // from when on the board, being stopped, says nothing
    let wrongPort = false;
    const since = performance.now();
    const took = await writeSketch({
      elf: result.files[`${program.name}.ino.elf`],
      serial,
      board: BOARDS[board],
      onProgress(operation, done, total) {
        if (first) { first = false; quietFrom = performance.now() + 300; clearTalk(); search?.stopped(); } // the old program has stopped
        search?.still();
        if (operation === 'Verify') agent.fresh(); // it is still stopped: what comes from now on is from this one
        if (heardAt > quietFrom) wrongPort = listening !== null; // it cannot be this board's
        showWriting(operation, done, total);
      },
      onRetry() { first = true; quietFrom = Infinity; wrongPort = false; search?.again(); },
    });
    const parts = Object.entries({ connect: took.connect, erase: took.erase, write: took.program, check: took.verify });
    report.more = say('output.written', { time: seconds(performance.now() - since), parts: list(parts.map(([what, s]) => say('output.partTime', { part: say(`guide.${what}`), n: s.toFixed(1) }))) });
    onBoard = { id, board, serial, key, usage: result.usage, at: Date.now(), elf: result.files[`${program.name}.ino.elf`], files };
    ranBefore = id;
    localStorage.setItem('mcx-web-ide.ran', id);
    takeAdvice();
    if (wrongPort) { forgetPort(place); portKnown = false; wanted = false; await monitor.close(); clearTalk(); agent.fresh(); } // the next time it is looked for
    if (search) findPort(search, place);
  } catch (error) {
    stopSearch();
    if (!again && versionsOf(boardIn(error)).length) {
      instead = boardIn(error);
      if (error.serial) useUnit(instead, error.serial);
    }
    else if (error.locked) fail(() => ({ text: say('guide.locked'), detail: say('flash.locked'), ways: [[say('guide.eraseAll'), () => eraseLocked(unit)]] }));
    else fail(() => cancelled(error) ? {
      text: say('guide.notChosen'), detail: say('guide.notChosenDetail'),
    } : { // What the page has no words for is only for the output
      text: say('guide.notWritten'), detail: error instanceof Told ? error.message : say('guide.notWrittenDetail'), ways: [[say('bar.chooseBoard'), () => showBoards($('ways').querySelector('button') ?? $('run'))], [say('report.title'), () => helper.open()]], log: `${error.kind ?? ''} ${error.stack ?? error}` });
    if (failed?.log) report = { result: report?.result ?? null, more: failed.log };
  } finally {
    setRunning(false);
    onStep = null;
    if (instead) follow(instead).then((done) => { if (done) run({ again: true }); }); // what has been chosen counts
    else await lookForBoard();
  }
}

/** Opens a chip that has locked itself, by erasing all of it, and writes the program again @param {string} serial of the MCU-Link */
async function eraseLocked(serial) {
  if (running) return;
  setRunning(true);
  failed = null;
  guide('busy', say('guide.erasing'));
  progress(0, null);
  let state = null;
  try {
    await followWatch();
    state = await eraseAll(await deviceWith(serial));
    if (state !== 'open') fail(() => ({ text: say('guide.notWritten'), detail: say(state === 'closed' ? 'flash.closed' : 'flash.stillLocked') }));
  } catch (error) {
    fail(() => ({ text: say('guide.notWritten'), detail: say('guide.notWrittenDetail'), log: String(error.stack ?? error) }));
  } finally {
    setRunning(false);
    showAll();
  }
  if (state === 'open') run();
}

/** @param {() => void} again what to do once a setting has been changed */
function cannotBuild(result, again) {
  if (result.step === 'prepare') { fail(() => ({ text: say('guide.noLibrary'), detail: result.says, ways: [[say('guide.seeLibraries'), () => libraries.open()]] })); return; }
  if (result.step === 'crash') {
    fail(() => ({ text: say('guide.noTools'), detail: result.says ?? say('guide.noToolsDetail'), ways: [[say('report.title'), () => helper.open()]], log: result.log }));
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
      [say('bar.ai'), () => ai.open()],
    ],
    log: wrong.known ? null : result.log,
  };
}

// ---- when it has stopped by itself: see stop.js

const stops = new Stops();
let stopTold = false; // since the program has begun

/** Shows where that is in the code, and what it means */
async function tellStop() {
  const stop = stops.found;
  if (!stop || stopTold || running || !boardHere) return;
  const of = onBoard?.id === program.id && onBoard.serial === unit ? onBoard : null;
  if (!of && ranBefore !== program.id) return; // it is some other program's
  stopTold = true;
  const { id } = program;
  const frames = of && stop.address !== null ? await whereIs(of.elf, stop.address) : [];
  if (running || program.id !== id || (of && onBoard !== of)) return;
  const place = frames.find(({ file }) => of.files.includes(file));
  const same = of?.key === keyOf(program); // else the lines are others by now
  const inside = !place && frames[0]?.name !== '??' ? frames[0]?.name : null;
  if (place && same) {
    const { file, line } = place;
    const lines = program.files[file].split('\n');
    const start = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0);
    const text = lines[line - 1] ?? '';
    mistake = { stop: true, file, line, says: say('stop.here'), place: [start + text.search(/\S|$/), start + Math.max(1, text.replace(/\s*(?:\/\/.*)?$/, '').length)] };
    showFile(file);
    showMistake();
  }
  const wrong = mistake;
  fail(() => {
    if (wrong?.stop) wrong.says = say('stop.here');
    return {
      stop: [`The program has stopped: ${stop.message}`, place ? `It was in ${stop.about ? 'or a little before ' : ''}line ${place.line} of ${place.file}${same ? '' : ', as it was when it was written to the board'}.` : inside ? `It was in ${inside}, which is not in the sketch.` : !of && stop.address !== null ? 'To know the line, write it to the board again.' : 'The board does not tell where in the sketch it was.'].filter(Boolean).join('\n'),
      text: !place ? say('stop.somewhere') : place.file === mainFile() ? say(stop.about ? 'stop.near' : 'stop.at', place) : say(stop.about ? 'stop.nearIn' : 'stop.atIn', place),
      detail: together(say(`stop.${stop.kind}`, { message: stop.message }), inside ? say('stop.inside', { name: inside }) : of && !place ? say('stop.nowhere') : '', place && !same ? say('stop.before') : '', !of && stop.address !== null ? say('stop.again') : ''),
      ways: [...(place && same ? [[say('guide.goThere'), () => lookAt(wrong)]] : []), [say('bar.ai'), () => ai.open()], [say('talk.again'), () => $('again').click()]],
    };
  });
  showGuide();
  // After that, which may take some of the editor's room. The cursor stays: it may be long after the start, and somebody at it
  if (place && same) editors[place.file].reveal(...wrong.place);
}

/** It begins anew, or something else does */
function forgetStop() {
  stopTold = false;
  if (failed?.stop) failed = null;
  if (mistake?.stop) { mistake = null; showMistake(); }
}

/** What is chosen in the browser's list is the board from then on, for all of the page */
async function chooseAgain() {
  $('menu').hidePopover();
  try {
    const { serialNumber } = await chooseBoard({ again: true, board: BOARDS[program.board] });
    useUnit(program.board, serialNumber);
    failed = null;
    looking = lookForBoard();
    invite();
    return;
  } catch (error) {
    const board = boardIn(error);
    if (board && error.serial) useUnit(board, error.serial);
    if (versionsOf(board).length && await follow(board)) { if (board === program.board) invite(); return; }
    if (!cancelled(error)) fail(() => ({ text: say('guide.wrongBoard'), detail: error.message }));
  }
  lookForBoard();
}
$('run').onclick = () => run();

// The boards are in a menu of the page. The browser's own list is only for one that it has not been allowed yet

$('bar-state').onclick = () => boardsFrom($('bar-state')); // and then the menu opens by itself
$('choose').onclick = () => { $('menu').hidePopover(); showBoards($('menu-button')); };
function boardsFrom(button) {
  for (const e of document.querySelectorAll('.boards-from')) e.classList.remove('boards-from');
  button.classList.add('boards-from');
}
function showBoards(button) {
  boardsFrom(button);
  $('boards').showPopover();
}
$('boards').onbeforetoggle = ({ newState }) => {
  if (newState !== 'open') return;
  const entry = (role, onclick, ...parts) => {
    const button = document.createElement('button');
    button.setAttribute('role', role);
    button.append(...parts);
    button.disabled = running;
    button.onclick = () => { $('boards').hidePopover(); onclick(); };
    return button;
  };
  const text = (tag, textContent) => Object.assign(document.createElement(tag), { textContent });
  const all = boards.flatMap((id) => {
    const here = units.filter((u) => u.board === id).map((u) => u.serial).sort();
    return (here.length ? here : [null]).map((serial) => {
      const now = id === program.board && serial === unit;
      const button = entry('menuitemradio', () => {
        if (now) return;
        if (serial !== null) useUnit(id, serial);
        if (id !== program.board) follow(id, { asked: true });
        else lookForBoard();
      }, text('span', nameOf(id, serial)), text('small', serial === null ? '' : say('bar.connected')));
      button.setAttribute('aria-checked', now);
      button.autofocus = now;
      return button;
    });
  });
  $('boards').replaceChildren(...all, document.createElement('hr'), entry('menuitem', chooseAgain, text('span', say('bar.newBoard'))));
};
walk($('boards'));

// ---- what the board says: it comes by itself once the browser has been told of the port

const LIMIT = 100_000; // characters kept
const plotter = new Plotter({ canvas: $('plot-canvas'), legend: $('plot-legend'), tip: $('plot-tip') });
let portKnown = false;
let listening = null; // the speed that the port is open with
let wanted = false; // whether it should be: it is opened again after the cable has been out
let lineStart = '';
let numbers = 0; // lines in a row that are numbers
let graphWanted = null; // null: whenever there are numbers
let chosen = null; // { speed, instead } of the port, by hand, until the program has another
let searching = null; // for the port of the board that has just been written to: see serial.js
let tuned = false; // whether the port has been looked for since something has changed
let tuning = Promise.resolve();
let seeking = false; // while that goes on
let trouble = null; // why there is none: its key in lang/
let looking = Promise.resolve(); // for the board, after the program has been given another one
let leaving = Promise.resolve(); // the port of the one before
let allowedNow = null; // the port that has just been chosen in the browser's list, as allow() in serial.js gives it
let invited = null; // the board that has just been chosen in the browser's list, while its port is looked for
let notIts = null; // the board, with its unit, whose port that was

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
      if (listening !== null) { clearTalk(); tuned = false; await monitor.close(); }
      showTalk();
    };
  }
}

const record = new Record();
/** The first line that comes now may lack its start */
const begins = () => { plotter.begin(); record.begin(); stops.clear(); };
const monitor = new SerialMonitor({
  onText(text) {
    heardAt = performance.now();
    plotter.feed(text);
    record.feed(text);
    if (stops.feed(text)) tellStop();
    arrived += stamped(text.replaceAll('\r', ''));
    lately = (lately + text).slice(-400);
    const lines = (lineStart + text).split(/\r?\n/);
    lineStart = lines.pop().slice(-1000);
    for (const line of lines) if (line.trim()) numbers = parseLine(line) ? numbers + 1 : 0;
    agent.heard(text);
    if (pace === null) showHeard();
  },
  onClose() { putArrived(); listening = null; showSpeeds(); showTalk(); },
});

// A board can send hundreds of pieces a second, and to show each by itself would take all the time that there is:
// the first is shown at once, those that follow together
let arrived = ''; // not in the monitor yet
let pace = null; // the timer, while there may be more
function putArrived() {
  const text = arrived;
  arrived = '';
  put(text);
}
function showHeard() {
  const began = performance.now();
  putArrived();
  showTalk();
  toEnd();
  const took = performance.now() - began;
  pace = setTimeout(() => { pace = null; if (arrived) showHeard(); }, Math.max(50, took * 4)); // most of the time is left for the rest of the page
}

let heardAt = 0;
let kept = 0; // characters in the monitor
let lately = ''; // the last ones from the board
/** Adds to what is there, so that a selection in it stays; the oldest goes when there is too much */
function put(text, sent = false) {
  if (arrived) putArrived(); // it came before
  if (!text) return;
  const box = $('heard');
  if (sent) box.append(Object.assign(document.createElement('span'), { className: 'sent', textContent: text }));
  else if (box.lastChild?.nodeType === Node.TEXT_NODE) box.lastChild.appendData(text);
  else box.append(text);
  kept += text.length;
  if (kept > LIMIT * 1.1) while (kept > LIMIT) { // not a little each time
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
  arrived = '';
  kept = 0;
  lately = '';
  lineStart = '';
  numbers = 0;
  plotter.clear();
  record.clear();
  begins();
  showTalk();
}

/** What a button says. Not anew each time: where its text is put in again between press and release, there is no click */
const letter = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };

function showTalk() {
  if (!program) return;
  const text = kept > 0;
  const ran = onBoard?.id === program.id;
  // Before the first run there is nothing to see in it
  const needed = text || listening !== null || (talks() && (ran || running || (boardHere && ranBefore === program.id)));
  $('talk').hidden = !(view.talk ?? (view.monitor || needed));
  $('panes').hidden = $('talk').hidden && !watchOn;
  $('board-grip').hidden = $('panes').hidden || view.below || !view.board;
  if (view.serial && speedShown !== speedInCode()) showSpeeds();
  $('bar-monitor').setAttribute('aria-pressed', !$('talk').hidden);
  $('talk').classList.toggle('live', listening !== null);
  $('clear').hidden = !text && !view.serial; // with more buttons beside it, it keeps its place
  $('clear').disabled = !text;
  $('record').hidden = $('clear').hidden;
  $('record').disabled = !text;
  $('again').hidden = !view.bar.includes('again') && !(boardHere && (ran || !$('panes').hidden)); // for a beginner once there is something to begin anew
  $('again').disabled = $('menu-again').disabled = !boardHere || running;
  showWatch();
  showPanes();
  followWatch();
  const graph = numbers >= 3 ? graphWanted ?? view.graph : graphWanted === true && !$('plot').hidden;
  $('plot').hidden = !graph;
  $('graph').hidden = numbers < 3 && !graph;
  letter('graph', say(graph ? 'talk.text' : 'talk.graph'));
  $('graph').dataset.icon = graph ? 'text' : 'graph';
  letter('plot-pause', say(plotter.paused ? 'talk.resume' : 'talk.pause'));
  $('plot-pause').dataset.icon = plotter.paused ? 'resume' : 'pause';
  const waiting = listening !== null || searching || seeking;
  $('listen').hidden = waiting || !boardHere || !['choosePort', 'notItsPort', 'busy'].includes(trouble) || portKnown;
  $('talk-note').hidden = text && $('listen').hidden && (waiting || trouble !== 'busy');
  $('talk-note').firstElementChild.textContent = !('serial' in navigator) ? say('talk.notHere') : waiting ? say('talk.waiting')
    : (boardHere && whyNoPort()) || say(wanted && !boardHere ? 'talk.lost' : 'talk.nothing');
  const named = $('listen').hidden ? null : nameOfPort();
  $('port-name').hidden = !named;
  if (named) $('port-name').replaceChildren(say('talk.portName'), el('code', ...named));
  $('send').hidden = !(listening !== null ? view.serial || hears() : view.serial && !view.inside);
  $('monitor').hidden = !text && !(view.inside && !$('send').hidden);
  for (const e of $('send').elements) e.disabled = listening === null;
  const strange = (lately.match(/[\ufffd\0-\x08\x0e-\x1f]/g) ?? []).length;
  const garbled = strange > 20 || (listening !== null && chosenSpeed() !== null);
  if (garbled && $('garbled').hidden) showSpeeds();
  $('garbled').hidden = !garbled || (view.serial && strange <= 20);
  $('garbled').firstElementChild.textContent = say(strange > 20 ? 'talk.garbled' : 'talk.byHand');
  tune();
}

async function lookForPort() {
  const place = placeNow();
  const port = await portFor(place).catch(() => null);
  if (place === placeNow()) portKnown = port !== null;
}

async function listen() {
  const now = chosenSpeed() ?? speedInCode();
  if (listening === now) return;
  if (listening !== null) await monitor.close();
  const place = placeNow();
  await monitor.open(now, { board: place });
  if (place !== placeNow()) { await monitor.close(); return; } // another one has been opened meanwhile
  listensAt(now);
}
function listensAt(speed) {
  listening = speed;
  wanted = true;
  portKnown = true;
  trouble = null;
  showSpeeds();
}

/** Before the program starts, so that its first words are not missed. @returns what is to find the port, when it is not known */
async function listenAhead() {
  await stopSearch();
  await lookForPort();
  if (!('serial' in navigator) || !(view.talk ?? (view.monitor || talks()))) return null;
  if (!portKnown) searching = await monitor.search(chosenSpeed() ?? speedInCode()).catch(() => null);
  else await listen().catch(() => {}); // another program may have it: tune() says so
  return searching;
}

// While the monitor is open, it has the port of the board that the program is for. Nobody has to ask for it

const el = (name, ...children) => { const e = document.createElement(name); e.append(...children); return e; };
/** In words, or null */
const whyNoPort = () => (!trouble ? null : trouble === 'notItsPort' && notIts ? say('talk.portOf', { board: nameOf(...notIts.split('/')) }) : say(`talk.${trouble}`));
/** What the browser's list calls it: the system makes that up, so only where it is known. The end of it may be cut off there, and one of a kind is told from another by the first letters of the number */
function nameOfPort() {
  const product = units.find((u) => u.board === program.board && u.serial === unit)?.product;
  const system = navigator.userAgentData?.platform ?? navigator.platform;
  if (!product || !/mac|linux/i.test(system)) return null;
  const short = product.replace(/ \(.*/, '');
  return /mac/i.test(system) ? [`${short} … (cu.usbmodem`, el('b', unit), '…'] : [`${short} …`];
}

const wantsPort = () => 'serial' in navigator && boardHere && !running && listening === null && !searching && (!$('talk').hidden || invited === placeNow());

function tune() {
  if (tuned || !wantsPort()) return;
  tuned = true;
  seeking = true;
  tuning = tuning.then(tuneNow).catch((error) => console.warn('no port:', error)).then(() => { seeking = false; showTalk(); });
}

async function tuneNow() {
  const { board } = program;
  const serial = unit;
  const place = placeNow();
  const picked = allowedNow;
  allowedNow = null;
  trouble = null;
  showTalk();
  const useless = () => place !== placeNow() || !wantsPort();
  if (useless()) { tuned = false; return; }
  await lookForPort();
  if (!portKnown) {
    if (!picked && !await someLeft()) { trouble = 'choosePort'; return; }
    const speed = chosenSpeed() ?? speedInCode();
    nudging = true;
    await followWatch();
    const { found, rate, sent, busy } = await monitor.find((ready) => nudge({ board: BOARDS[board], serial, listen: ready }))
      .catch((error) => { console.warn('the board has not been asked:', error); return { found: null, sent: null, busy: false }; })
      .finally(() => { nudging = false; followWatch(); });
    if (useless()) { await found?.line.close(); tuned = false; return; }
    if (found && rate === speed && !$('talk').hidden) {
      listensAt(speed);
      begins();
      monitor.take(found, place);
      return;
    }
    if (found) {
      await found.line.close();
      keepPort(place, found.line.port);
      portKnown = true;
    } else if (picked && !sent) keepPort(place, picked.port); // it cannot be checked
    else {
      if (picked) givePortBack(picked);
      notIts = picked?.of ?? null;
      trouble = busy ? 'busy' : picked ? 'notItsPort' : sent === false ? null : 'choosePort'; // false: the sketch sends nothing at all
      return;
    }
  }
  if ($('talk').hidden) { tuned = false; return; } // it is known from now on, and that is all
  try {
    await listen();
    begins();
  } catch (error) {
    console.warn('the port cannot be opened:', error);
    trouble = 'busy';
  }
}
// Another app may have left the port meanwhile
addEventListener('focus', () => { if (trouble === 'busy' && !seeking) { tuned = false; showTalk(); } });

async function stopSearch() {
  const search = searching;
  searching = null;
  await search?.stop();
}

/** The program has started: now its port can be told from the others */
async function findPort(search, place) {
  const speed = chosenSpeed() ?? speedInCode();
  const found = await search.result(4000); // for one that says nothing for longer there is tune()
  if (searching !== search) { await found?.line.close(); return; } // something else is going on already
  searching = null;
  if (found) {
    listensAt(speed);
    monitor.take(found, place);
    begins();
  }
  showTalk();
}

/**
 * A board has been chosen in the browser's list. That was for writing to it: its port has to be chosen as well, in another
 * list, so that is best done now too. Whoever does not finds the button in the monitor, when it is needed
 */
async function invite() {
  if (!('serial' in navigator)) return;
  await looking;
  if (!boardHere) return;
  const place = placeNow();
  if (!await settlePort(place)) return;
  // One whose program has no Serial cannot be asked which port it has: then there is one missing if there are fewer of them than boards
  if (trouble !== 'choosePort' && !(trouble === null && await portsHere() < units.length)) return;
  if (place !== placeNow() || running) return;
  $('invite-title').textContent = say('talk.invite', { board: nameOf(program.board, unit) });
  $('invite-about').textContent = say('talk.inviteAbout');
  const named = nameOfPort();
  $('invite-name').hidden = !named;
  if (named) $('invite-name').replaceChildren(say('talk.portName'), el('code', ...named));
  $('invite').showPopover();
}
/** @returns {Promise<boolean>} whether it still has none */
async function settlePort(place) {
  await leaving; // the port of the board before is closed
  invited = place;
  tuned = false;
  await tuning;
  showTalk();
  tune();
  await tuning;
  invited = null;
  return place === placeNow() && !portKnown && listening === null;
}
$('invite-later').onclick = () => $('invite').hidePopover();
$('invite-choose').onclick = async () => {
  const place = placeNow();
  try {
    allowedNow = await monitor.allow();
  } catch (error) {
    if (!cancelled(error)) $('invite-about').textContent = say('note.notReceived', { error: error.message });
    return;
  }
  if (await settlePort(place)) $('invite-about').textContent = whyNoPort() ?? say('talk.inviteAbout');
  else if ($('invite').matches(':popover-open')) { $('invite').hidePopover(); note(say('talk.invited', { board: nameOf(program.board, unit) }), 6); }
  showTalk();
};

$('listen').onclick = async () => {
  try {
    allowedNow = await monitor.allow();
  } catch (error) {
    if (!cancelled(error)) note(say('note.notReceived', { error: error.message }), 20);
    return;
  }
  tuned = false;
  showTalk();
};

/** As others have it: opening the monitor takes the port, and closing it leaves the port to other apps */
async function openTalk(open) {
  tuned = false;
  setTalk(open);
  showTalk();
  if (open) return;
  wanted = false;
  showTalk();
  await stopSearch();
  await monitor.close();
}
function toggleTalk() {
  $('menu').hidePopover();
  const done = openTalk($('talk').hidden);
  keepScreen();
  return done;
}
$('bar-monitor').onclick = $('menu-monitor').onclick = toggleTalk;
navigator.serial?.addEventListener('connect', () => {
  if (listening !== null) return;
  tuned = false;
  showTalk();
});
$('clear').onclick = clearTalk;

/** The program on the board begins anew. @param {() => void} [before] once it has been stopped */
async function resetBoard(before = () => {}) {
  const serial = unit;
  setRunning(true);
  try {
    await tuning; // it uses the board too
    await followWatch();
    await lookForPort();
    if (portKnown && !$('talk').hidden) await listen().catch(() => {});
    await restart({ board: BOARDS[program.board], serial }, () => { before(); stops.clear(); forgetStop(); });
  } finally {
    setRunning(false);
    showGuide();
    showTalk();
  }
}
$('again').onclick = $('menu-again').onclick = async () => {
  $('menu').hidePopover();
  if (running || !boardHere) return;
  try {
    // What has come before stays, as with the button on the board. The new begins on a line of its own
    await resetBoard(() => { if (kept && !atStart) put('\n'); atStart = true; lineStart = ''; begins(); agent.fresh(); });
    note(say('note.boardReset'), 5);
  } catch (error) {
    note(say('note.notReset', { error: error.message }), 20);
  }
};

$('records').onbeforetoggle = ({ newState }) => {
  if (newState !== 'open') return;
  const { rows } = record;
  $('record-table').disabled = !rows;
  $('record-table').querySelector('small').textContent = rows ? say('record.tableAbout', { n: amount(rows) }) : say('record.tableNone');
  $('record-text').querySelector('small').textContent = say('record.textAbout', { n: amount(record.count) });
  $('record-cut').hidden = !record.cut;
};
for (const [id, kind, type, text] of [
  ['record-table', 'csv', 'text/csv', () => record.table()],
  ['record-text', 'txt', 'text/plain', () => record.text({ times: view.serial && $('stamp').checked })],
]) $(id).onclick = () => { $('records').hidePopover(); download(`${program.name}-${record.since}.${kind}`, text(), type); };

// ---- the variables, while it runs: watch.js

let watchOn = false; // somebody wants to see them
let watcher = null; // while they are read: { reader, place, elf }
let watching = { state: 'wait' }; // what there is to say: wait, live, notThis, noBuild, failed
let watchSure = null; // that this is on the board, as it has been read there: { place, key, elf, files }
let nudging = false; // the board is asked for its port, which needs the same USB
let watchGoing = Promise.resolve();
const watched = () => `${program.id}/${placeNow()}`; // not the code: it would be asked for at every letter typed
const mayWatch = () => watchOn && boardHere && !running && !nudging && !document.hidden;

/** What is on the board, as far as this page knows it */
function boardHas() {
  if (onBoard?.id === program.id && onBoard.serial === unit) return onBoard;
  return watchSure?.place === placeNow() && watchSure.id === program.id ? watchSure : null;
}

/** Begins or ends, as things are now. @returns {Promise<void>} when that is done: then the board is free, if it has to be */
function followWatch() {
  return watchGoing = watchGoing.then(watchStep).catch((error) => { console.error(error); });
}
async function watchStep() {
  const ended = watcher && (!mayWatch() || watcher.place !== placeNow() || watcher.elf !== boardHas()?.elf);
  if (ended) {
    const { reader } = watcher;
    watcher = null;
    await reader.close();
    watching = { state: 'wait' };
    showWatch();
  }
  if (watcher || !mayWatch() || watching.for === watched()) return; // the last: it is known that it does not go
  const tell = (state, more = {}) => { watching = { state, ...more, ...(state === 'wait' ? {} : { for: watched() }) }; showWatch(); };
  tell('wait');
  let has = boardHas();
  const place = placeNow();
  const { id } = program;
  if (!has) {
    const files = codeFiles();
    const made = await build();
    if (!mayWatch() || place !== placeNow() || program.id !== id) return;
    if (made.code !== 0) { tell('noBuild'); return; }
    has = { id, place, key: made.key, elf: made.files[`${program.name}.ino.elf`], files };
  }
  const reader = new Watcher();
  try {
    if (!await reader.open({ board: BOARDS[program.board], serial: unit, elf: has.elf })) { // by reading: another tab or app may have written since
      watchSure = null;
      if (has !== onBoard) tell('notThis');
      else { onBoard = null; watching = { state: 'wait' }; showGuide(); showTalk(); }
      return;
    }
    if (has !== onBoard) watchSure = has;
    const { variables, ram } = variablesOf(has.elf, (path) => { const f = path.replace(/^\/?(?:work\/[^/]+\/)?/, ''); return has.files.includes(f) ? f : null; });
    const same = has.key === keyOf(program);
    const lineOf = ({ file, line }) => (program.files[file] ?? '').split('\n')[line - 1] ?? '';
    const locals = variables.filter((v) => v.mayBeLocal && !(same && /\bstatic\b/.test(lineOf(v))));
    const order = (v) => [v.file === mainFile() ? 0 : 1, v.file, v.line];
    const list = variables.filter((v) => !locals.includes(v)).sort((a, b) => { const [x, y] = [order(a), order(b)]; return x[0] - y[0] || x[1].localeCompare(y[1]) || x[2] - y[2]; });
    watcher = { reader, place, elf: has.elf };
    if (traceOf !== id) { trace.clear(); lines.clear(); traceOf = id; }
    watching = { state: 'live', list, can: drawable(list), seen: new Map(), locals: locals.length > 0 };
    if (wish) grant();
    showWatch();
    const live = watcher;
    reader.start({
      wanted: wantedNow,
      places: [ram, [0, flashEnd(has.elf)]],
      onValues(seen) { if (watcher === live) { watching.seen = seen; showValues(); } },
      onRead(v, time, bytes) { if (graphed && watcher === live && lines.has(ticksAs(v))) trace.push(ticksAs(v), time, levelOf(v.shape, bytes)); },
      onEnd(error) { console.warn('the variables:', error); if (watcher === live) { watcher = null; tell('failed', { error }); } },
    });
  } catch (error) {
    await reader.close();
    if (mayWatch()) tell('failed', { error });
  }
}

function showWatch() {
  $('bar-watch').setAttribute('aria-pressed', watchOn);
  $('watch').hidden = !watchOn;
  $('watch-grip').hidden = !watchOn || $('talk').hidden;
  if (!watchOn) return;
  const { state, error, list = [] } = watching;
  const old = state === 'live' && boardHas()?.key !== keyOf(program);
  const says = !boardHere ? say('watch.noBoard') : state === 'live' ? (!list.length ? say('watch.none') : old ? say('watch.old') : '')
    : state === 'failed' ? say(/in.use/.test(`${error?.kind} ${error?.message}`) ? 'watch.busy' : 'watch.failed') : say(`watch.${state}`);
  if ($('watch-says').textContent !== says) $('watch-says').textContent = says;
  $('watch-says').hidden = !says;
  $('watch-again').hidden = !['failed', 'notThis', 'noBuild'].includes(state) || !boardHere;
  $('watch-locals').hidden = state !== 'live' || !watching.locals || graphed;
  const more = moreNow();
  const table = $('watch').querySelector('table');
  const none = state !== 'live' || !list.some((v) => v.shape && v.address !== undefined);
  const graph = graphed && !none;
  table.hidden = state !== 'live' || !list.length || graph;
  $('watch-graph').hidden = none;
  letter('watch-graph', say(graph ? 'watch.table' : 'watch.graph'));
  $('watch-head').querySelector('label').hidden = viewMode() !== 'experienced' || graph;
  $('watch-clear').hidden = !more || table.hidden;
  $('watch-plot').hidden = !graph;
  $('watch-list').classList.toggle('only-says', graph);
  $('watch-span').hidden = $('watch-pause').hidden = $('watch-wipe').hidden = !graph;
  $('watch-pace').hidden = !graph || viewMode() !== 'experienced';
  if (!graph) $('watch-apart').hidden = true; // else: showLines()
  trace.on = graph;
  if (graph) showLines();
  const key = `${language()} ${more}`;
  if (state !== 'live' || (watching.drawn === key)) return;
  watching.drawn = key;
  watching.rows = new Map();
  inSight?.disconnect();
  watching.near = new Set(list); // until it is known which ones can be seen
  inSight = new IntersectionObserver((all) => { for (const { target, isIntersecting } of all) if (isIntersecting) watching.near?.add(target.of); else watching.near?.delete(target.of); }, { root: $('watch-list') });
  const body = el('tbody', ...list.map((v) => {
    const name = el('th');
    name.scope = 'row';
    const live = v.shape && v.address !== undefined;
    name.append(v.name);
    if (v.within) name.append(' ', el('small', say('watch.within', { name: v.within })));
    const cell = el('td');
    const ends = more ? [el('td'), el('td')] : [];
    if (v.always !== undefined) cell.append(v.always, ' ', el('small', say('watch.always')));
    else if (v.why) cell.append(el('small', say(`watch.${v.why}`)));
    const often = el('td');
    const times = el('span');
    if (live) {
      const quick = el('button', say('watch.quick'));
      quick.title = say('watch.quickWhy');
      quick.setAttribute('aria-pressed', ticks.has(ticksAs(v)));
      quick.onclick = () => { if (!ticks.delete(ticksAs(v))) ticks.add(ticksAs(v)); quick.setAttribute('aria-pressed', ticks.has(ticksAs(v))); keepScreen(); };
      often.append(times, quick);
    }
    const row = el('tr', name, cell, ...ends, ...(more ? [often] : []), el('td', v.type));
    if (live) { watching.rows.set(v, { row, cell, ends, times }); row.of = v; inSight.observe(row); }
    row.classList.toggle('still', !live);
    return row;
  }));
  const heads = more ? [el('thead', el('tr', ...['name', 'value', 'least', 'most', 'often', 'type'].map((what) => Object.assign(el('th', say(`watch.${what}`)), { scope: 'col', title: ['least', 'most'].includes(what) ? say('watch.ofRead') : '' }))))] : [];
  table.classList.toggle('more', more);
  table.replaceChildren(...heads, body);
  showValues();
}
let inSight = null;
const ticks = new Set(); // names of those that are to be read as often as it goes: they stay when it is written again
const ticksAs = (v) => `${v.file}/${v.within ?? ''}/${v.name}`;
const MORE = 'mcx-web-ide.watchMore';
$('watch-more').checked = localStorage.getItem(MORE) === 'yes';
$('watch-more').onchange = () => { try { localStorage.setItem(MORE, $('watch-more').checked ? 'yes' : 'no'); } catch { /* only for the next time */ } showWatch(); keepScreen(); };
/** The least, the most, and how often: only for somebody who has asked for it */
const moreNow = () => viewMode() === 'experienced' && $('watch-more').checked;
$('watch-clear').onclick = () => watcher?.reader.forget();

/** What to read: those in sight, and always those that are to be read often */
function wantedNow() {
  if (graphed) {
    const drawn = drawnNow();
    return { variables: drawn, quick: moreNow() ? drawn.filter((v) => ticks.has(ticksAs(v.of ?? v))) : [], even: drawn };
  }
  const all = [...watching.rows?.keys() ?? []];
  const quick = moreNow() ? all.filter((v) => ticks.has(ticksAs(v))) : [];
  return { variables: all.filter((v) => watching.near.has(v) || quick.includes(v)), quick, even: [] };
}

function showValues() {
  if (graphed) for (const chip of $('watch-legend').querySelectorAll('[aria-pressed]')) { const text = lines.has(ticksAs(chip.of)) ? watching.seen.get(chip.of)?.text ?? '' : ''; if (chip.lastChild.textContent !== text) chip.lastChild.textContent = text; keepWide(chip); }
  const rated = performance.now() - (watching.rated ?? 0) >= 500;
  if (rated) watching.rated = performance.now();
  if (rated && graphed) { const pace = paceNow(); $('watch-pace').textContent = pace ? say('watch.times', { n: amount(Math.round(pace.least)) }) : ''; }
  for (const [v, { cell, ends, times }] of watching.rows ?? []) {
    const seen = watching.seen.get(v);
    if (!seen) continue;
    const { text, least, most, rate } = seen;
    const changed = cell.textContent !== '' && cell.textContent !== text;
    if (changed) { cell.classList.add('new'); cell.changed = performance.now(); } else if (performance.now() - (cell.changed ?? 0) > 400) cell.classList.remove('new');
    if (cell.textContent !== text) { cell.textContent = text; cell.title = text; }
    ends.forEach((end, i) => { const n = [least, most][i]; const t = n === null ? '' : textOfNumber(v.shape, n); if (end.textContent !== t) { end.textContent = t; end.title = t; } });
    if (rated) times.textContent = rate ? say('watch.times', { n: amount(Math.round(rate)) }) : '';
  }
}
// As a graph, instead of the table

const trace = new Trace({ canvas: $('watch-canvas'), tip: $('watch-tip') });
let traceOf = null; // the id of the program whose variables these are
let graphed = false;
let apart = false; // each with a scale of its own
const lines = new Map(); // which are drawn: ticksAs() and the number of the colour, which stays with it
const SPAN = 'mcx-web-ide.watchSpan';

function pickLine(v, on) {
  if (!on) { lines.delete(ticksAs(v)); return; }
  const used = [...lines.values()];
  const free = Array.from({ length: Trace.most }, (_, n) => n).find((n) => !used.includes(n));
  if (free !== undefined) lines.set(ticksAs(v), free);
}

const EACH = 64; // of one array or struct, so many can be chosen
const opened = new Set(); // ticksAs() of the arrays and structs whose parts are shown to choose from
/** What a graph can show: a variable itself, or the parts of an array or a struct */
const drawable = (list) => list.filter((v) => v.address !== undefined && v.shape).flatMap((v) => {
  if (hasLevel(v.shape)) return [{ v }];
  const { parts, more } = partsOf(v, EACH);
  return parts.length ? [{ v, parts, more }] : [];
});
const drawnNow = () => (watching.can ?? []).flatMap(({ v, parts }) => parts ?? [v]).filter((v) => lines.has(ticksAs(v)));

/** How often those in the graph are really read: it depends on the board and on how many they are */
function paceNow() {
  const all = drawnNow().map((v) => watching.seen?.get(v)).filter((seen) => seen?.rate);
  const rates = all.map(({ rate }) => rate);
  return all.length ? { count: all.length, least: Math.min(...rates), most: Math.max(...rates), longest: Math.max(...all.map(({ longest }) => longest)) } : null;
}

const label = (v) => (v.within ? `${v.name} (${v.within})` : v.name);
/** The names, to press; what is drawn has its colour and its value */
const widest = new Map(); // ticksAs() and the letters of its longest value: a name must not move away from under the pointer
function keepWide({ key, lastChild: value }) {
  const { length } = value.textContent;
  if (!length) return;
  if (length > (widest.get(key) ?? 0)) widest.set(key, length);
  const width = `${widest.get(key)}ch`;
  if (value.style.minWidth !== width) value.style.minWidth = width;
}
let legendOf = []; // what they were made of: they stay while that does, also for a press that takes its time
function showLines() {
  const { can } = watching;
  const now = [can, language(), trace.key(0).style.color, apart, trace.paused, [...lines].join(), [...opened].join()];
  if (now.every((one, i) => one === legendOf[i])) return;
  legendOf = now;
  const drawn = drawnNow();
  const full = drawn.length >= Trace.most;
  const again = (key) => { const { scrollTop } = $('watch-legend'); showWatch(); $('watch-legend').scrollTop = scrollTop; [...$('watch-legend').children].find((chip) => chip.key === key)?.focus(); };
  const one = (v) => {
    const slot = lines.get(ticksAs(v));
    const key = slot === undefined ? el('i') : trace.key(slot);
    const chip = Object.assign(el('button', key, label(v), el('b', slot === undefined ? '' : watching.seen.get(v)?.text ?? '')), { of: v, key: ticksAs(v) });
    chip.setAttribute('aria-pressed', slot !== undefined);
    keepWide(chip);
    chip.disabled = full && slot === undefined;
    chip.title = chip.disabled ? say('plot.most', { count: Trace.most }) : '';
    chip.onclick = () => { pickLine(v, slot === undefined); again(ticksAs(v)); keepScreen(); };
    return chip;
  };
  $('watch-legend').replaceChildren(...can.flatMap(({ v, parts, more }) => {
    if (!parts) return [one(v)];
    const key = `${ticksAs(v)}/`;
    const open = opened.has(key);
    const group = Object.assign(el('button', label(v)), { key, className: 'group' });
    group.setAttribute('aria-expanded', open);
    group.title = say(open ? 'watch.fold' : 'watch.unfold');
    group.onclick = () => { if (!opened.delete(key)) opened.add(key); again(key); };
    return [group, ...parts.filter((part) => open || lines.has(ticksAs(part))).map(one), ...(open && more ? [el('small', say('watch.first', { n: EACH }))] : [])];
  }));
  if (!can.length) $('watch-legend').textContent = say('watch.noNumbers');
  trace.lines = drawn.map((v) => ({ name: ticksAs(v), label: label(v), slot: lines.get(ticksAs(v)), binary: v.shape.kind === 'bool', text: (level) => textOfLevel(v.shape, level) }));
  $('watch-apart').hidden = drawn.length < 2;
  letter('watch-apart', say(apart ? 'watch.together' : 'watch.apart'));
  letter('watch-pause', say(trace.paused ? 'talk.resume' : 'talk.pause'));
}
$('watch-graph').onclick = () => {
  graphed = !graphed;
  if (graphed && !drawnNow().length) pickOne();
  showWatch();
  if (!view.below) $('watch').scrollIntoView({ block: 'nearest' });
  keepScreen();
};
/** To begin with, one that changes */
function pickOne() {
  const whole = (watching.can ?? []).filter(({ parts }) => !parts).map(({ v }) => v);
  const first = whole.find((v) => { const seen = watching.seen.get(v); return seen && seen.least !== seen.most; }) ?? whole[0] ?? watching.can?.[0]?.parts[0];
  if (first) pickLine(first, true);
}
$('watch-apart').onclick = () => { apart = trace.apart = !apart; showWatch(); keepScreen(); };
$('watch-wipe').onclick = () => { trace.clear(); showWatch(); }; // one value far off makes all others flat until it has left
$('watch-pause').onclick = () => { trace.paused = !trace.paused; showWatch(); };
$('watch-span').value = localStorage.getItem(SPAN) ?? '10';
if (!$('watch-span').value) $('watch-span').value = '10';
trace.span = Number($('watch-span').value);
$('watch-span').onchange = () => { trace.span = Number($('watch-span').value); try { localStorage.setItem(SPAN, $('watch-span').value); } catch { /* only for the next time */ } keepScreen(); };

function openWatch(on) {
  watchOn = on;
  watching = { state: 'wait' };
  showTalk();
  if (on && !view.below) $('watch').scrollIntoView({ block: 'nearest' });
}
$('bar-watch').onclick = () => { openWatch(!watchOn); keepScreen(); };
$('watch-close').onclick = () => { openWatch(false); keepScreen(); };
$('menu-watch').onclick = () => { $('menu').hidePopover(); openWatch(true); keepScreen(); };

// How the serial monitor, the variables and what the build says share the room below the code

const NARROW = matchMedia('(max-width: 859px)'); // as in style.css
const arranged = { side: false, swapped: false, folded: false };
let unfolded = null; // what has gone wrong opens the build's words; true or false: what somebody has then chosen
function takePanes({ panes, first, build: words }) {
  if (panes) arranged.side = panes === 'side';
  if (first) arranged.swapped = first === 'variables';
  if (words) { arranged.folded = words === 'folded'; unfolded = null; }
}
takePanes(screens.lastPanes());
/** In the column on the right there is no room for two side by side */
const sideBySide = () => arranged.side && view.below && !NARROW.matches;
function showPanes() {
  const bad = $('guide').dataset.kind === 'bad';
  if (!bad) unfolded = null;
  const folded = view.below && (bad ? unfolded === false : arranged.folded);
  const both = !$('talk').hidden && !$('watch').hidden;
  const side = sideBySide();
  $('dock').classList.toggle('folded', folded);
  $('dock').classList.toggle('bare', folded && $('panes').hidden);
  $('dock-grip').hidden = !view.below || (folded && $('panes').hidden);
  $('talk-grip').hidden = $('panes').hidden || folded;
  $('fold').hidden = !view.below;
  letter('fold', say(folded ? 'guide.unfold' : 'guide.fold'));
  $('fold').dataset.icon = folded ? 'unfold' : 'fold';
  $('fold').setAttribute('aria-expanded', !folded);
  $('panes').classList.toggle('side', side);
  $('panes').classList.toggle('swapped', arranged.swapped);
  $('pair').classList.toggle('side', side);
  $('pair').classList.toggle('swapped', arranged.swapped);
  $('arrange').hidden = !view.below && !['watch', 'monitor'].every((name) => view.bar.includes(name));
  $('menu-swap').hidden = !both || !$('arrange').hidden;
  $('watch-grip').dataset.across = side;
  $('watch-grip').setAttribute('aria-orientation', side ? 'vertical' : 'horizontal');
  $('watch-grip').title = say(side ? 'grip.width' : 'grip.height');
}
function changePanes(next) {
  Object.assign(arranged, next);
  showPanes();
  keepScreen();
  screens.rememberPanes(screenNow());
}
$('menu-swap').onclick = () => { $('menu').hidePopover(); changePanes({ swapped: !arranged.swapped }); };
const mayBeside = () => view.below && !NARROW.matches;

// The two buttons at the top stand as the panes do. One of them dragged to a side of the other puts its pane there
for (const [id, isWatch] of [['bar-monitor', false], ['bar-watch', true]]) {
  const handle = $(id);
  handle.onpointerdown = (e) => {
    if (e.button !== 0 || $('arrange').hidden) return;
    const box = $('pair').getBoundingClientRect();
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    let next = null;
    handle.setPointerCapture(e.pointerId); // from the beginning: one quick move, and it is outside
    handle.onpointermove = (move) => {
      if (!next && Math.hypot(move.clientX - e.clientX, move.clientY - e.clientY) < 8) return;
      handle.classList.add('dragged');
      const [right, down] = [move.clientX - x, move.clientY - y];
      const side = mayBeside() && Math.abs(right) > Math.abs(down);
      next = { ...(mayBeside() && { side }), swapped: ((side ? right : down) < 0) === isWatch };
      $('pair').classList.toggle('side', side);
      $('pair').classList.toggle('swapped', next.swapped);
    };
    const end = (up) => {
      handle.onpointermove = handle.onpointerup = handle.onpointercancel = null;
      handle.classList.remove('dragged');
      if (!next) return;
      if (up.type === 'pointerup') {
        changePanes(next);
        addEventListener('click', (click) => { click.stopPropagation(); click.preventDefault(); }, { capture: true, once: true, signal: AbortSignal.timeout(50) }); // it was no click
      } else showPanes();
    };
    handle.onpointerup = handle.onpointercancel = end;
  };
}
/** The same as pictures to choose from, for the keyboard too */
$('arrangements').onbeforetoggle = (e) => {
  if (e.newState !== 'open') return;
  const words = { serial: say('bar.monitor'), variables: say('watch.heading') };
  const icon = (name) => { const i = document.createElement('i'); i.dataset.icon = name; return i; };
  $('arrangements').firstElementChild.replaceChildren(...[[false, false], [false, true], [true, false], [true, true]].map(([side, swapped]) => {
    const picture = Object.assign(document.createElement('span'), { className: `pair${side ? ' side' : ''}${swapped ? ' swapped' : ''}` });
    picture.append(icon('monitor'), icon('watch'));
    const [first, second] = swapped ? [words.variables, words.serial] : [words.serial, words.variables];
    const choice = button('', () => { $('arrangements').hidePopover(); changePanes({ side, swapped }); });
    choice.append(picture, Object.assign(document.createElement('span'), { textContent: side ? say('arrange.side', { first, second }) : say('arrange.stacked', { first, second }) }));
    choice.role = 'menuitemradio';
    choice.ariaChecked = String(sideBySide() === side && arranged.swapped === swapped);
    choice.disabled = side && !mayBeside();
    return choice;
  }));
  $('arrangements').lastElementChild.textContent = say(mayBeside() ? 'arrange.drag' : 'arrange.noRoom');
};
$('fold').onclick = () => {
  const folded = $('dock').classList.contains('folded');
  if ($('guide').dataset.kind === 'bad') { unfolded = folded; showPanes(); } else changePanes({ folded: !folded });
};
NARROW.onchange = showPanes;

// What is shown, kept for each sketch: screen.js. The names of variables wait here until it is known which there are
let wish = null; // { lines?, fast? } names, as in Screen
let unknown = []; // those of the last one that the sketch does not have

/** The name for a file and for the commands: with the file only if there are two of them */
function called(v) {
  const whole = v.of ?? v;
  const twice = watching.list.some((other) => other !== whole && label(other) === label(whole));
  return twice ? `${label(v)} [${v.file}]` : label(v);
}
const choosable = () => (watching.can ?? []).flatMap(({ v, parts }) => parts ?? [v]);
function grant() {
  const { lines: drawn, fast } = wish;
  wish = null;
  unknown = [];
  const find = (those, names) => names.flatMap((name) => { const v = those.find((one) => called(one) === name); if (!v) unknown.push(name); return v ?? []; });
  if (drawn) {
    const its = find(choosable(), drawn);
    lines.clear();
    for (const v of its) pickLine(v, true);
  } else if (graphed && !drawnNow().length) pickOne();
  if (fast) {
    const its = find(watching.list.filter((v) => v.address !== undefined && v.shape), fast);
    ticks.clear();
    for (const v of its) ticks.add(ticksAs(v));
    watching.drawn = null;
  }
}

/** @returns {screens.Screen} */
function screenNow() {
  const before = screens.remembered(program);
  const live = watching.state === 'live' && !wish;
  return {
    serial: $('talk').hidden ? 'closed' : 'open',
    plot: graphWanted === null ? 'auto' : graphWanted ? 'on' : 'off',
    variables: !watchOn ? 'closed' : graphed ? 'graph' : 'table',
    lines: live ? drawnNow().sort((a, b) => lines.get(ticksAs(a)) - lines.get(ticksAs(b))).map(called) : wish?.lines ?? before?.lines ?? [],
    scales: apart ? 'separate' : 'shared',
    span: Number($('watch-span').value),
    details: $('watch-more').checked ? 'on' : 'off',
    fast: live ? watching.list.filter((v) => ticks.has(ticksAs(v))).map(called) : wish?.fast ?? before?.fast ?? [],
    panes: arranged.side ? 'side' : 'stacked',
    first: arranged.swapped ? 'variables' : 'serial',
    build: arranged.folded ? 'folded' : 'open',
  };
}
const keepScreen = () => { if (program) screens.remember(program, screenNow()); };

/** All but the serial monitor @param {screens.Screen} next what is missing in it stays */
function lookLike(next) {
  takePanes(next);
  if (next.plot) graphWanted = { auto: null, on: true, off: false }[next.plot];
  if (next.scales) apart = trace.apart = next.scales === 'separate';
  if (next.span) { $('watch-span').value = String(next.span); trace.span = next.span; }
  if (next.details) $('watch-more').checked = next.details === 'on';
  if (next.variables) {
    graphed = next.variables === 'graph';
    const on = next.variables !== 'closed';
    if (on !== watchOn) { watchOn = on; watching = { state: 'wait' }; }
  }
  if (next.lines || next.fast || next.variables === 'graph') wish = { ...wish, ...(next.lines && { lines: next.lines }), ...(next.fast && { fast: next.fast }) };
  if (wish && watching.state === 'live') grant();
}
/** When a sketch is opened. Whether the serial monitor is open is not a matter of one sketch: view.js keeps that */
function lookAsBefore() {
  const before = screens.remembered(program);
  wish = null;
  ticks.clear();
  if (!before) return;
  if (!watcher || watcher.elf !== boardHas()?.elf) watching = { state: 'wait' };
  lookLike({ ...before, lines: before.lines ?? [] });
}
$('watch-again').onclick = () => { watching = { state: 'wait' }; showTalk(); };
document.addEventListener('visibilitychange', followWatch); // others may want the board meanwhile

$('graph').onclick = () => { graphWanted = $('plot').hidden; showTalk(); keepScreen(); };
$('plot-points').onchange = () => { plotter.shown = Number($('plot-points').value); };
$('plot-pause').onclick = () => {
  plotter.paused = !plotter.paused;
  showTalk();
};
/** In the monitor it stays among the board's words, in another colour */
function showSent(line) {
  if (!view.inside) return;
  put(time() + line || ' ', true);
  showTalk();
  toEnd();
}
$('send').onsubmit = async (event) => {
  event.preventDefault();
  if (listening === null) return;
  const line = $('input').value;
  $('input').value = '';
  showSent(line);
  await monitor.send(`${line}${view.serial ? $('ending').value : '\n'}`).catch((error) => note(say('note.notSent', { error: error.message }), 20));
};
// In the monitor itself: a click anywhere, or just typing, goes to its last line
$('monitor').onclick = () => { if (view.inside && getSelection().isCollapsed) $('input').focus({ preventScroll: true }); };
$('monitor').onkeydown = (e) => {
  if (view.inside && e.target === $('monitor') && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) $('input').focus({ preventScroll: true });
};

// ---- the shelf: what somebody has made, and the examples

const titleOf = (name) => (knows() || !(name in LESSONS) ? name : say(`lessons.${name}.title`));
/** A new program is for the board of the one before */
const forBoard = () => (program ? { board: program.board } : {});
const openLesson = async (name, board = forBoard().board, { asked = false } = {}) => {
  try {
    const files = await lessonFiles(name, board);
    if (asked) picked = board; // it stays for that one, though another one may be plugged in
    openProgram(programs.make({ board, title: titleOf(name), name, files, from: name }));
  } catch (error) {
    note(error.message);
  }
};
/** The lesson that this program was, once more. What has been in its place can be had back */
async function toFirst() {
  $('menu').hidePopover();
  const { from, board, name } = program;
  try {
    const { [`${from}.ino`]: main, ...rest } = await lessonFiles(from, board);
    if (program.from !== from || program.board !== board) return; // another one has been opened meanwhile
    const was = { ...program, files: { ...program.files } };
    const put = (files, parts) => {
      const gone = Object.keys(program.files).filter((f) => !(f in files)).map((f) => [f, null]);
      putFiles({ ...files, ...Object.fromEntries(gone) });
      Object.assign(program, parts);
      showTitle();
      edited();
    };
    put({ [`${name}.ino`]: main, ...rest }, { core: newestOf(board), options: {}, libraries: [] });
    note(say('note.first'), 60, [say('shelf.back'), () => {
      if (program.id !== was.id) { programs.restore(was); note(say('note.firstBack', { title: was.title })); return; }
      put(was.files, { core: was.core, options: was.options, libraries: was.libraries });
      showKept();
    }]);
  } catch (error) {
    note(error.message);
  }
}
$('to-first').onclick = toFirst;

/** Whether somebody has made something else of a lesson */
async function isChanged({ from, board = USUAL_BOARD, name, files }) {
  if (!(from in LESSONS)) return false;
  const first = await lessonFiles(from, board).catch(() => null);
  return Boolean(first) && (Object.keys(files).length > 1 || files[`${name}.ino`] !== first[`${from}.ino`]);
}

function newProgram() {
  $('menu').hidePopover();
  if (knows()) {
    const name = programs.freeName();
    openProgram(programs.make({ ...forBoard(), title: name, name, files: { [`${name}.ino`]: empty() } }));
    return;
  }
  openProgram(programs.make({ ...forBoard(), title: programs.freeTitle(say('shelf.newTitle')), name: 'program', files: { 'program.ino': empty() } }));
}

function card(files, board, title, about, onclick) {
  const element = document.createElement('div');
  element.className = 'card';
  const open = button('', onclick);
  const text = document.createElement('span');
  text.append(Object.assign(document.createElement('strong'), { textContent: title }), Object.assign(document.createElement('small'), { textContent: about }));
  open.append(smallBoard(files, board), text);
  element.append(open);
  return element;
}

async function showShelf() {
  $('open-wrong').textContent = '';
  $('github-sketches').hidden = true;
  const mine = await Promise.all(programs.list().map(inThisLanguage));
  const changed = await Promise.all(mine.map(isChanged));
  $('mine').hidden = $('pack').hidden = !mine.length;
  $('pack-note').textContent = '';
  $('none').hidden = mine.length > 0 || !$('first-examples').hidden;
  $('mine').querySelector('.cards').replaceChildren(...mine.map((p, i) => {
    const one = card(p.files, p.board ?? USUAL_BOARD, p.title, `${changed[i] ? `${say('shelf.changed')} · ` : ''}${p.id === program.id ? say('shelf.now') : programs.whenText(p.updated)}`, () => { if (p.id !== program.id) openProgram(p); $('shelf').close(); });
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
  if (!$('shelf').open) $('shelf').showModal();
  if ($('first-examples').hidden) return;
  $('lessons').replaceChildren(...await Promise.all(BOARDS[program.board].lessons.map(async (name) =>
    card(await lessonFiles(name, program.board).catch(() => ({})), program.board, say(`lessons.${name}.title`), say(`lessons.${name}.about`), () => openLesson(name)))));
  $('lessons').append(...await Promise.all(lessonsElsewhere(program.board, boards).map(async ({ name, boards: having }) => {
    const one = card(await lessonFiles(name, having[0]).catch(() => ({})), having[0], say(`lessons.${name}.title`), say(`lessons.${name}.about`), () => {
      const which = askBoard(having, (board) => openLesson(name, board, { asked: true }));
      one.replaceChildren(which);
      which.querySelector('button').focus();
    });
    one.querySelector('button > span').append(Object.assign(document.createElement('small'), { className: 'for', textContent: forBoards(having) }));
    return one;
  })));
}
/** All of them in one file, and back: they are only in this browser */
$('pack').onclick = async () => {
  try {
    const all = programs.list();
    download(`mcx-web-ide-${new Date().toLocaleDateString('sv')}.zip`, await packAll(all, projectNow), 'application/zip');
    const left = [...new Set(all.flatMap((p) => p.libraries.filter((l) => l.dir && !l.github).map((l) => l.name)))];
    $('pack-note').textContent = together(say('backup.packed', { n: all.length }), left.length ? say('note.linkWithout', { names: list(left) }) : '');
  } catch (error) {
    $('pack-note').textContent = say('backup.notPacked', { error: error.message });
  }
};
$('unpack').onchange = async () => {
  const [file] = $('unpack').files;
  $('unpack').value = ''; // the same one may be chosen again
  if (!file) return;
  let text;
  try {
    const textOf = ({ files }) => JSON.stringify(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)));
    const all = await unpackAll(new Uint8Array(await file.arrayBuffer()));
    const next = all.filter((p) => !programs.list().some((q) => q.title === p.title && textOf(q) === textOf(p)));
    for (const p of next) programs.restore(programs.make({ ...p, title: programs.freeTitle(p.title) }));
    text = together(say('backup.unpacked', { n: next.length }), next.length < all.length ? say('backup.same', { n: all.length - next.length }) : '');
    await showShelf();
  } catch (error) {
    text = say('backup.notUnpacked', { error: error.message });
  }
  $('pack-note').textContent = text;
};
$('rail-toggle').onclick = toggleRail;
$('verbose').onclick = toggleVerbose;
$('open').onclick = showShelf;
$('menu-open').onclick = () => { $('menu').hidePopover(); showShelf(); };
$('new').onclick = $('bar-new').onclick = $('menu-new').onclick = newProgram;
for (const dialog of document.querySelectorAll('dialog:not(#welcome)')) { // that one asks something, once: a press beside it is no answer
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.onclick = (e) => { if (e.target === dialog) dialog.close(); }; // beside it
}

const exampleList = new ExampleList(async (open) => {
  const { name, files, libraries = [], board } = await open();
  if (board) picked = board; // as in openLesson()
  openProgram(programs.make({ ...(board ? { board } : forBoard()), title: titleOf(name), name, files, libraries, from: name in LESSONS ? name : null }));
  return true;
});
/** @param {string} [text] to begin with */
async function showExamples(text = '') {
  const added = await libraries.examples();
  const { board } = program;
  exampleList.set({ core: {}, added, board, boards });
  exampleList.show(text);
  try {
    exampleList.set({ core: (await coreInfo(newestOf(board), board)).examples, added, board, boards });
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
$('prefs-settings').onclick = () => { $('prefs').hidePopover(); $('open-settings').click(); };
$('prefs-view').onclick = () => { $('prefs').hidePopover(); $('open-view').click(); };
$('open-place').onclick = $('prefs-place').onclick = () => { $('menu').hidePopover(); $('prefs').hidePopover(); openPlace(); };
$('open-place').hidden = $('prefs-place').hidden = !canHave;
$('open-settings').onclick = $('made-with').onclick = () => { $('menu').hidePopover(); showSpeeds(); settings.open(); };
$('menu').onbeforetoggle = showMenu;
function showMenu() {
  const names = program.libraries.filter((l) => !l.dependency).map((l) => l.name);
  $('add-library').querySelector('small').textContent = names.length > 1 ? say('menu.andMore', { name: names[0], n: names.length - 1 }) : names[0] ?? say('menu.librariesFor');
  $('open-settings').querySelector('small').textContent = unusual(program);
  $('open-view').querySelector('small').textContent = modeTitle();
  $('open-place').querySelector('small').textContent = placeShort();
  $('choose').querySelector('small').textContent = BOARDS[program.board].name;
  $('to-first').hidden = !(program.kept && program.from in LESSONS);
}

// ---- to and from the computer, GitHub and links

/** @param {object} opened of readSketch() @returns {Promise<programs.Program>} */
const programOf = async ({ name, files, project, projectFile, folder }) => {
  const board = boardOf(project, Object.keys(BOARDS)) ?? program?.board ?? USUAL_BOARD;
  return programs.make({
    title: programs.freeTitle(name), name, files, project, projectFile, kept: true, board, core: coreOf(project, board),
    options: optionsFor(board, optionsOf(project, board)),
    libraries: await readLibraries({ project, folder, board }),
  });
};
/** What has not been read of a folder, or '' */
function notRead(left) {
  if (!left.length) return '';
  const names = list(left.slice(0, 5).map((name) => say('note.fileName', { name })));
  return say('note.notRead', { files: left.length > 5 ? say('note.notReadMore', { files: names, n: left.length - 5 }) : names });
}

async function openOpened(opened) {
  const next = await programOf(opened);
  openProgram({ ...next, folder: opened.folder, disk: { files: opened.files, project: opened.project, mine: projectNow({ ...next, core: next.core ?? newestOf(next.board) }), copies: copiesOf(next) } });
  if (opened.left.length) note(notRead(opened.left), 30);
}

$('open-folder').onclick = async () => {
  $('open-wrong').textContent = '';
  try {
    await openOpened(await openSketch(chosenPlace()));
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
  const text = $('github-address').value.trim();
  if (hasSketch(text)) { reading(async () => openShared(await sketchIn(text))); return; }
  const address = addressOf(text) ?? addressInLink(text);
  if (!address) { $('open-wrong').textContent = text && say('shelf.notAddress'); return; }
  reading(() => openFromGitHub(address));
};

/** The text of its sketch.yaml, with what has been chosen here */
function projectOf({ project, board, core, options, libraries }) {
  if (coreOf(project, board) !== core) project = withCore(project, board, core);
  return withLibraries(withOptions(withBoard(project, board, Object.keys(BOARDS)), board, Object.keys(MENUS), options), board, libraries);
}

/** The same, or as it was if nothing can be written into it */
function projectNow(of) {
  try { return projectOf(of); } catch { return of.project; }
}

/** What an AI has written into the sketch.yaml of the folder */
async function takeProject({ project, projectFile }) {
  const { id, folder, board: before } = program;
  const board = boardOf(project, Object.keys(BOARDS)) ?? before;
  const libraries = await readLibraries({ project, folder, board });
  if (program.id !== id) return;
  const core = coreOf(project, board) ?? (board === before ? program.core : newestOf(board));
  Object.assign(program, { project, projectFile, board, core, options: optionsFor(board, optionsOf(project, board)), libraries });
  if (board !== before) otherBoard();
  edited();
}

/** @param {(text: string) => void} [tell] says what has gone wrong @returns {Promise<boolean>} whether it is saved */
async function save(tell = (text) => note(text, 20)) {
  $('menu').hidePopover();
  if ((agent.on || agent.lost) && !await agent.ready()) {
    if (agent.lost) tell(say('note.notSaved', { error: agent.why }));
    return false;
  }
  const linked = agent.on;
  let saving = program;
  if (!saving.folder) {
    const name = NAME.test(program.title) ? program.title : await askName({
      title: say('menu.save'), label: say('name.folder'), does: say(chosenPlace() ? 'bar.save' : 'name.folderChoose'), hint: say('name.folderHint', { letters: say('name.letters') }), name: program.name, wrong: wrongName,
    });
    if (!name) return false;
    if (name !== program.name) { saving = renamed(program, name); openProgram(saving); saving = program; }
  }
  let place = null;
  try {
    if (!saving.folder) place = await usePlace(); // before all that takes time: the browser asks only right after a click
  } catch (error) {
    tell(say('note.notSaved', { error: error.message }));
    return false;
  }
  let asked = null; // the folder that somebody has chosen just now
  const { libraries: added, projectFile } = saving;
  const files = { ...saving.files }; // typing may go on meanwhile
  const own = Object.keys(files);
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
      if (linked && saving.disk.copies.includes(key)) continue;
      const copy = dir && await ask('files', key);
      for (const [f, data] of Object.entries(copy || {})) files[`${dir}/${f}`] = data;
    }
    const written = linked ? agent.changed(files) : files;
    const folder = await saveSketch({ ...saving, files: written }, (name) => confirm(say('folder.replace', { name })), { place, chosen: (parent) => { asked = parent; } });
    if (!folder) return false;
    const old = folder === saving.folder ? saving.disk.files : {};
    const texts = Object.fromEntries(own.map((f) => [f, written[f] ?? old[f]]));
    Object.assign(saving, { folder, project, disk: { files: { ...old, ...texts }, project, mine: project, copies: copiesOf({ libraries: added }) } });
    const saved = place ? say('note.savedIn', { name: folder.name, place: placeText() }) : say('note.saved', { name: folder.name });
    note(together(saved, left), left ? 30 : asked ? 15 : 8, asked && [say('place.always'), async () => { await setPlace(asked); note(say('place.set', { name: asked.name })); }]);
    if (linked) agent.saved();
    else agent.show();
    return true;
  } catch (error) {
    if (!cancelled(error)) tell(say('note.notSaved', { error: error.message }));
    return false;
  }
}
$('save').onclick = $('bar-save').onclick = () => save();

$('share').onclick = async () => {
  $('menu').hidePopover();
  try {
    const link = await linkTo(program);
    await navigator.clipboard.writeText(link);
    const left = program.libraries.filter((l) => l.dir && !l.github).map((l) => l.name);
    note(together(
      say('note.linkCopied'),
      say(onlyHere() ? 'note.linkHere' : 'note.linkCopy'),
      left.length ? say('note.linkWithout', { names: list(left) }) : '',
      link.length > 8000 ? say('note.linkLong') : '',
    ), 12);
  } catch (error) {
    note(say('note.linkFailed', { error: error.message }));
  }
};

const ai = new AiDialog({
  program: () => program, main: mainFile, put: putFiles, note,
  built: () => (built?.key === keyOf(program) && !['crash', 'prepare'].includes(built.step) ? { wrong: built.code !== 0, log: messagesIn(built) } : null),
  stopped: () => (failed?.stop ? `${failed.text}: ${failed.detail}` : ''),
  heard: () => $('heard').textContent,
  wrongName: (file) => wrongFile(file, Object.keys(program.files)),
});

const helper = new ReportDialog({
  now: () => ({
    release: releaseNow(), view: viewMode(), program, board: boardHere ? 'plugged in' : otherHere ? `another one is plugged in: ${BOARDS[otherHere].name}` : 'not plugged in',
    says: [$('guide-text').textContent, $('guide-detail').textContent].filter(Boolean).join(' / '),
    output: report ? output() : failed?.log ?? '', heard: $('heard').textContent, secrets: units.map((u) => u.serial),
  }),
});
$('menu-help').onclick = () => { $('menu').hidePopover(); helper.open(); };

/** What an AI can have done by its commands: as the buttons do it, but nothing that asks the person */
const forCommands = {
  place: placeNow, name: () => nameOf(program.board, unit), sketch: () => program.title, asks: showAsks,
  places: async () => (await boardsHere().catch(() => [])).filter((u) => versionsOf(u.board).length).map((u) => `${u.board}/${u.serial}`),
  async settled() { await leaving; await looking; },
  async board(name) {
    const word = (text) => text.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const ids = Object.keys(BOARDS).filter((id) => versionsOf(id).length);
    if (name) {
      const [kind, its] = name.split('#'); // the second part, for one of several of a kind: the end of its serial number
      const found = ids.filter((id) => word(BOARDS[id].name).endsWith(word(kind) || '-'));
      if (found.length !== 1) throw new Trouble('usage', `No such board: ${name}. There are: ${ids.map((id) => BOARDS[id].name).join(', ')}`);
      const [board] = found;
      await notRunning();
      if (its !== undefined) {
        const those = (await boardsHere().catch(() => [])).filter((u) => u.board === board && word(u.serial).endsWith(word(its) || '-'));
        if (those.length !== 1) throw new Trouble('board', `There is no such ${BOARDS[board].name} (#${its}) plugged in, or more than one. See "board".`);
        useUnit(board, those[0].serial);
      }
      if (board === program.board) await lookForBoard();
      else {
        // As if the sketch.yaml in the folder said so. The files stay as they are there
        Object.assign(program, { board, core: versionsOf(board).includes(program.core) ? program.core : newestOf(board), options: optionsFor(board, program.options) });
        verified = null;
        failed = null;
        picked = board;
        otherBoard();
        edited();
      }
      await forCommands.settled();
    } else await lookForBoard();
    return [
      ...ids.flatMap((id) => {
        const its = units.filter((u) => u.board === id).map((u) => u.serial).sort();
        if (!its.length) return `${id === program.board ? '*' : ' '} ${BOARDS[id].name}: not plugged in, or not yet chosen by the person in the page`;
        return its.map((serial) => `${id === program.board && serial === unit ? '*' : ' '} ${nameOf(id, serial).replace(' #', '#')}: plugged in`);
      }),
      '(* is the one in use)',
    ].join('\n');
  },
  facts: () => [
    `sketch: ${mainFile()}`,
    `board: ${nameOf(program.board, unit)}, core ${program.core}, ${boardHere ? 'plugged in' : otherHere ? `not plugged in, but there is a ${BOARDS[otherHere].name}` : 'not plugged in, or not yet chosen by the person in the page'}`,
    ...(/^\s*fqbn:/m.test(program.project ?? '') && !boardOf(program.project, Object.keys(BOARDS)) ? [`${program.projectFile}: names no board that is known here (fqbn: nxp:mcx:...); see "board"`] : []),
    ...(failed?.stop ? [failed.stop] : []),
    `serial monitor: ${listening === null ? `not connected (${forCommands.deaf().why})` : `${listening} baud`}`,
    ...[watchOn && graphed && watching.state === 'live' ? paceNow() : null].filter(Boolean).map(({ count, least, most, longest }) => `graph of variables: ${count}, each read ${least.toFixed(1)} to ${most.toFixed(1)} times a second, at most ${longest.toFixed(0)} ms apart`),
  ],
  async build() { if (hasCore()) { started = true; await build(); } },
  async view(words) {
    const [, what, name = ''] = /^(save|load)(?:\s+(.*))?$/.exec(words.trim()) ?? [];
    if (what && !/^[\w-][\w. -]*$/.test(name)) throw new Trouble('usage', `view ${what} takes a name, for a file in the folder of the sketch`);
    const file = name.endsWith('.view') ? name : `${name}.view`; // JSON, but a .json would be a file of the sketch, with a tab
    const there = async () => {
      const handle = await program.folder.getFileHandle(file).catch((error) => { if (error.name === 'NotFoundError') return null; throw error; });
      return handle && (await handle.getFile()).text();
    };
    const read = (text) => { try { return screens.sound(JSON.parse(text)); } catch { return { screen: {}, wrong: ['It is not JSON.'] }; } };
    if (what === 'save') {
      const old = await there();
      if (old !== null && read(old).wrong.length) throw new Trouble('usage', `Not saved: there is a ${file} already, and it is something else.`);
      await writeFiles(program.folder, { [file]: `${screens.textOf(screenNow())}\n` });
      return `saved: ${file}`;
    }
    const text = what ? await there() : '';
    if (text === null) throw new Trouble('usage', `There is no ${file} in the folder of the sketch.`);
    const { screen, wrong } = what ? read(text) : words.trim() ? screens.fromWords(words) : { screen: {}, wrong: [] };
    if (wrong.length) throw new Trouble('usage', `Nothing has been changed.\n${wrong.join('\n')}`);
    const changes = Object.keys(screen).length > 0;
    const { id } = program;
    unknown = [];
    if (changes) {
      if (screen.serial && (screen.serial === 'open') === $('talk').hidden) await openTalk(screen.serial === 'open');
      lookLike(screen);
      showTalk();
    }
    const until = performance.now() + 20_000;
    const waits = () => (watchOn && mayWatch() && watching.state === 'wait') || (screen.serial === 'open' && forCommands.deaf()?.soon);
    while (waits() && performance.now() < until && program.id === id) await new Promise((done) => { setTimeout(done, 100); });
    if (changes) { keepScreen(); screens.rememberPanes(screenNow()); }
    if (watchOn && watching.state === 'live') await new Promise((done) => { setTimeout(done, 250); }); // those that have just been chosen are read by then
    const values = [...watching.seen ?? []].map(([v, { text: value }]) => `${called(v)} = ${value}`);
    const names = (watching.can ?? []).map(({ v, parts }) => (!parts ? called(v) : parts.length > 6 ? `${called(parts[0])} ... ${called(parts.at(-1))}` : parts.map(called).join(', ')));
    const why = !watchOn || watching.state === 'live' ? null : !boardHere ? 'the board is not plugged in' : document.hidden ? 'the page cannot be seen, and nothing is read then'
      : { notThis: 'the board has another program: "upload" first', noBuild: 'the code has errors: see "build"', failed: 'the board could not be read' }[watching.state] ?? 'not ready yet';
    const all = [
      screens.textOf(screenNow()),
      ...(arranged.side && !sideBySide() ? ['panes: one above the other all the same, as there is no room in this view or window'] : []),
      ...(watchOn ? [`variables: ${why ? `no values, ${why}` : 'they are read'}`] : []),
      ...(watchOn && !why && values.length ? [`values now (in the table, of those in sight):\n  ${values.join('\n  ')}`] : []),
      ...(screen.serial === 'open' && listening === null ? [`serial monitor: not connected (${forCommands.deaf().why})`] : []),
      ...(names.length && (!changes || unknown.length) ? [`for "lines" there are: ${names.join(', ')}`] : []),
    ].join('\n');
    if (unknown.length) throw new Trouble('usage', `The sketch has no such variable, or it has no number to draw: ${unknown.join(', ')}. The rest has been done.\n${all}`);
    return all;
  },
  async upload(permit) {
    const serial = await boardForCommands(permit);
    const before = onBoard;
    await run({ again: true });
    if (onBoard !== before && onBoard.serial === serial) return [report?.more, 'The program runs.'].filter(Boolean).join('\n');
    throw new Trouble('board', ['Not written.', failed?.text, failed?.detail, report?.more?.replace(/^\s+at .*\n?/gm, '').trim()].filter(Boolean).join('\n'));
  },
  async reset(permit) {
    await boardForCommands(permit);
    try {
      await resetBoard(() => { clearTalk(); agent.fresh(); });
    } catch (error) {
      throw new Trouble('board', `The board has not been reset. ${error instanceof Told ? error.message : error}`);
    }
    return 'The program has begun anew.';
  },
  async examples(words) {
    const { board } = program;
    const found = (group, sketches) => Object.entries(sketches).map(([name, files]) => ({ group, name, files, about: about(files[`${name}.ino`] ?? '') }));
    const all = [
      ...await Promise.all(BOARDS[board].lessons.map(async (name) => ({ group: 'first examples', name, files: await lessonFiles(name, board), about: say(`examples.first.${name}`) }))),
      ...(await libraries.examples()).flatMap(({ name, sketches }) => found(`library ${name}, added to this sketch`, sketches)),
      ...Object.entries((await coreInfo(program.core, board).catch((error) => { throw new Trouble('person', `The examples have not been loaded. ${error.message}`); })).examples)
        .flatMap(([group, sketches]) => found(isCoreGroup(group) ? `core, ${group}` : `library ${group}, comes with the core`, sketches)),
    ];
    const name = words.trim().toLowerCase().replace(/\.ino$/, '');
    const those = all.filter((e) => e.name.toLowerCase() === name);
    if (those.length) return those.map((e) => `${e.name} (${e.group})\n${Object.entries(e.files).map(([file, text]) => `\n==== ${file}\n${text.trimEnd()}\n`).join('')}`).join('\n');
    const asked = name.split(/\s+/).filter(Boolean);
    const has = (text) => asked.every((w) => text.toLowerCase().includes(w));
    const fit = all.filter((e) => has(`${e.group} ${e.name} ${e.about} ${Object.values(e.files).join(' ')}`));
    if (!fit.length) throw new Trouble('usage', `No example has ${JSON.stringify(words.trim())} in its name, its description or its code. "examples" alone lists all ${all.length}.`);
    return [
      `${fit.length} of ${all.length} examples${asked.length ? `, with ${JSON.stringify(words.trim())} in the name, the description or the code` : ''}. "examples NAME" gives the code of one.`,
      `The first ones need only the ${BOARDS[board].name}. Those of the core and its libraries are for all boards, and some need wires or parts: see their comments.`,
      ...[...new Set(fit.map((e) => e.group))].flatMap((group) => ['', `${group}:`, ...fit.filter((e) => e.group === group)
        .map((e) => `  ${e.name}${e.about ? `: ${e.about.length > 110 ? `${e.about.slice(0, 109)}…` : e.about}` : ''}`)]),
    ].join('\n');
  },
  async pins() {
    const { board, files } = program;
    const text = await fetch(`./pins/${board}.md`).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); })
      .catch((error) => { throw new Trouble('person', `The list of the pins has not been loaded. ${error.message}`); });
    const used = partsIn(files, board).map(({ id, names }) => (names.length === 1 && names[0] === id ? id : `${id} (${names.join(', ')})`));
    return `in use: ${BOARDS[board].name}\nnamed in the sketch now: ${used.join(', ') || 'none'}\n\n${text.trimEnd()}`;
  },
  async send(permit, text) {
    await boardForCommands(permit);
    for (let i = 0; listening === null; i++) { // right after an upload the port is still being looked for
      const { why, soon } = forCommands.deaf();
      if (!soon || i > 80) throw new Trouble('board', `Not sent. ${why}`);
      await pause(100);
    }
    try { await monitor.send(`${text}\n`); } catch (error) { throw new Trouble('board', `Not sent. ${error.message}`); }
    showSent(text);
    return `Sent: ${JSON.stringify(text)} and a line feed. What the board answers comes with "serial".`;
  },
  deaf() {
    if (listening !== null) return null;
    const soon = running || Boolean(searching) || seeking;
    return { soon, why: !('serial' in navigator) ? 'This browser cannot use serial ports.'
      : !boardHere ? 'The board is not plugged in, or the person has not yet chosen it in the page.'
        : soon ? 'The port of the board has not been found.'
          : $('talk').hidden ? 'The serial monitor of the page is closed. It opens with an upload of a sketch that uses Serial, or when the person opens it, or with "view serial=open".'
            : trouble === 'busy' ? 'Another program uses the serial port of the board.'
              : 'The page has no serial port for the board. Ask the person to choose it there, below the board.' };
  },
};

async function notRunning() {
  for (let i = 0; running; i++) {
    if (i > 600) throw new Trouble('person', 'The page is busy with something else.');
    await pause(100);
  }
}

/** Waits for what somebody has begun in the page @returns {Promise<string>} the board's serial number */
async function boardForCommands(permit) {
  await notRunning();
  await forCommands.settled();
  if (!boardHere) await lookForBoard();
  if (!boardHere) throw new Trouble('board', otherHere ? `The sketch is for the ${BOARDS[program.board].name}, but the ${BOARDS[otherHere].name} is plugged in. Ask the person.` : 'The board is not plugged in, or the person has not yet chosen it in the page: they have to press the button there once.');
  await permit();
  await notRunning(); // the person may have begun something meanwhile
  await forCommands.settled();
  if (!boardHere) throw new Trouble('board', 'The board is no longer plugged in.');
  await permit();
  return unit;
}

const agent = new AgentLink({
  program: () => program, main: mainFile, projectOf: projectNow, outcome: outcomeNow, takeProject,
  heard: () => ({ text: $('heard').textContent, at: performance.timeOrigin + heardAt }),
  onBoard: () => (onBoard?.id === program.id && boardHere && onBoard.serial === unit ? { same: onBoard.key === keyOf(program), at: onBoard.at } : null),
  known: () => programs.list().map((p) => p.id),
  async save(tell) {
    if (!await save(tell)) return false;
    if (!program.kept) edited(); // an example that somebody has saved is theirs
    return true;
  },
  openFolder: async (folder) => openOpened(await readSketch(folder)),
  take: (texts) => ai.take(texts), undo: () => ai.undo(),
  check: () => checkSoon(0), open: () => ai.open({ agent: true }), board: forCommands,
});

new PublishDialog({
  program: () => program, projectOf,
  changed: ({ id, gist }) => {
    if (program.id === id) { program.gist = gist; keep(); return; }
    const other = programs.list().find((p) => p.id === id); // another one has been opened meanwhile
    if (other) programs.restore({ ...other, gist });
  },
});

/** @param {object} shared what somebody has given as a link */
function openShared(shared) {
  openProgram(programs.make({ ...shared, title: programs.freeTitle(shared.name), kept: true }));
  note(say('note.linkOpened'), 20);
}

async function openLink() {
  try {
    const shared = await sketchInLink();
    if (!shared) return false;
    openShared(shared);
    return true;
  } catch (error) {
    note(error.message, 20);
    return false;
  }
}

const TO_GITHUB = /#(github|gist)=(.+)$/;
/** Of #github=<owner>/<repository>/tree/<branch>/<folder> and #gist=<number>, for a link in somebody's README: as addressOf() */
function addressInLink(link) {
  const [, where, rest] = TO_GITHUB.exec(link) ?? [];
  return where ? addressOf(`https://${where === 'gist' ? 'gist.' : ''}github.com/${rest}`) : null;
}
async function openLinkToGitHub() {
  if (!TO_GITHUB.test(location.hash)) return;
  const address = addressInLink(location.hash);
  history.replaceState(null, '', location.pathname + location.search); // else a reload would bring it back
  note(say('github.reading'), 60);
  try {
    if (!address) throw new Error(say('github.notFound'));
    await openFromGitHub(address);
    if ($('github-sketches').offsetParent) showKept(); // they are to be chosen from
  } catch (error) {
    note(error.message, 30);
  }
}
window.addEventListener('hashchange', async () => { if (offerTheme(note)) return; if (!await openLink()) openLinkToGitHub(); });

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

// In a window of its own, all of these reach the page. The browser says when it can make one, perhaps before this runs: early.js
let offer = window.ownWindowOffer ?? null;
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
 * @param {() => object} [other] what is different just now: as `job`, and `name`
 */
function grip(id, usual, job, other = () => ({})) {
  const its = () => ({ across: false, after: other().across ?? job.across ?? false, name: usual, ...job, ...other() });
  const set = (size, { name, least, most } = its()) => {
    if (size === null) { delete sizes[name]; document.documentElement.style.removeProperty(`--${name}`); return; }
    const room = most();
    sizes[name] = Math.round(Math.max(least, room < least ? size : Math.min(size, room))); // no room: it is not shown yet
    document.documentElement.style.setProperty(`--${name}`, `${sizes[name]}px`);
  };
  const keepSizes = () => { try { localStorage.setItem(SIZES, JSON.stringify(sizes)); } catch { /* only for the next time */ } };
  const now = () => (its().across ? $(job.of).offsetWidth : $(job.of).offsetHeight);
  const at = (e) => (its().across ? e.pageX : e.pageY) * (its().after ? -1 : 1);
  const handle = $(id);
  handle.dataset.across = its().across;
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
    const { across, after } = its();
    const pair = across ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
    const [less, more] = after ? pair.reverse() : pair;
    if (e.key !== less && e.key !== more) return;
    e.preventDefault();
    set(now() + (e.key === more ? 30 : -30));
    keepSizes();
  };
  if (sizes[usual]) set(sizes[usual], { name: usual, ...job });
}
grip('divider', 'side', { of: 'desk', least: 300, most: () => window.innerWidth * 0.6, across: true });
grip('board-grip', 'board', { of: 'board', least: 120, most: () => window.innerHeight * 0.6 });
grip('dock-grip', 'dock', { of: 'dock', least: 90, most: () => window.innerHeight * 0.7, after: true });
grip('talk-grip', 'talk', { of: 'panes', least: 240, most: () => window.innerWidth * 0.75, across: true });
grip('editor-grip', 'editor', { of: 'editor', least: 160, most: () => window.innerHeight * 3 });
grip('watch-grip', 'watch', { of: 'watch', least: 80, most: () => $('panes').offsetHeight - 110 }, () => ({
  after: !arranged.swapped, ...(sideBySide() && { name: 'watch-side', across: true, least: 220, most: () => $('panes').offsetWidth - 240 }),
}));
if (sizes['watch-side']) document.documentElement.style.setProperty('--watch-side', `${sizes['watch-side']}px`);

// ---- start

/** What the view does not say by itself, as it stays there all the time */
function showFixed() {
  for (const handle of document.querySelectorAll('.grip')) handle.title = say(handle.dataset.across === 'true' ? 'grip.width' : 'grip.height');
  for (const option of $('watch-span').options) option.textContent = option.value < 60 ? say('watch.spanSeconds', { n: option.value }) : say('watch.spanMinutes', { n: option.value / 60 });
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
  built = outcome = building = report = failed = mistake = null;
  for (const editor of Object.values(editors)) { editor.mark([]); editor.showNotes([]); }
  plotter.repaint();
  trace.repaint();
  translate();
  stopTold = false;
  tellStop();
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
  showMenu(); // another language may have been chosen in it
  showOffer();
  toEnd();
  if (running && view.output) showLog(output());
}, () => { plotter.repaint(); trace.repaint(); showWatch(); });
showFixed();
showOffer();
takeDraft();
startRelease(() => running);
await startPlace();
count({ language: language(), mode: viewMode() });
if (!await openLink()) {
  const last = programs.current();
  if (last) openProgram(await inThisLanguage(last));
  else await openLesson('BlinkSerial');
  openLinkToGitHub(); // over that, as it may take a while
}
offerTheme(note);
checkKept();
await lookForPort(); // of the board that it is for
lookForBoard();
