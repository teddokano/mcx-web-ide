// An AI on the computer (Claude Code, Cursor and such) that works on the files of the sketch's folder. The page takes
// over what changes there, builds it, and writes what has come of it into a folder of its own in there, for the AI to
// read. As in the Arduino IDE, what somebody types here is built and run without being saved, and goes into the folder
// only when they save it. notes/AI.md
import { element, factsOf, lines, picture, usedBy } from './ai.js';
import { merge } from './answer.js';
import { CALL_ON_WINDOWS, Commands, SCRIPT, SCRIPT_FOR_WINDOWS, Trouble } from './cli.js';
import { pause } from './clock.js';
import { readSketch, writeFiles } from './files.js';
import { folderAt, folderOf, forgetDesks, knownDesks } from './desk.js';
import { PLACE as OTHER, folders } from './folders.js';
import { list, say } from './lang.js';
import { foldersIn } from './project.js';
import { releaseNow } from './release.js';
import { browser } from './report.js';

const $ = (id) => document.getElementById(id);

const PLACE = '.mcx-web-ide'; // Arduino's tools leave alone what begins with a dot, and so does files.js
const LAST = 20_000; // letters of what the board has sent
const DESK = './desk.py'; // what shows a folder on another computer: desk.js
const SOON = 250; // ms after something has changed there: there may be more to come
const SLOWLY = 3000; // while the board goes on sending
const TRIES = 4; // a program may take a file away for a moment to put another one in its place

const plain = (text) => text?.replace(/\r\n?/g, '\n');
/** With the ends of lines that the file has */
const asIn = (old, text) => (old?.includes('\r\n') ? plain(text).replaceAll('\n', '\r\n') : text);
const clock = (time) => { const d = new Date(time); return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':'); };
const write = { mode: 'readwrite' };

const hashes = new Map(); // text -> the start of its SHA-256
async function hashOf(text) {
  if (!hashes.has(text)) {
    if (hashes.size > 500) hashes.clear();
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
    hashes.set(text, [...bytes.slice(0, 6)].map((b) => b.toString(16).padStart(2, '0')).join(''));
  }
  return hashes.get(text);
}

/** Whether the folder is no longer where it was: somebody has moved it, given it another name or deleted it */
async function gone(folder) {
  try { await folder.keys().next(); return false; } catch (error) { return error.name === 'NotFoundError'; }
}

/** Commands are called in another way there. platform: of a folder on another computer, see desk.js */
const onWindows = (folder) => (folder?.platform ? folder.platform === 'windows' : /win/i.test(navigator.userAgentData?.platform ?? navigator.platform));

export class AgentLink {
  #page;
  #state = 'off'; // 'on', or 'lost': somebody has to press a button
  #id = null; // the program's
  #turn = 0; // which time it has been connected: what an earlier one still had to do is dropped
  #why = ''; // what is wrong, to be told
  #tries = 0;
  #both = new Map(); // the files that have been changed here and there: name -> what is there, undefined being none
  #took = null; // { files, at } that have come from there last
  #composing = false;
  #libraries = false; // whether something in the copies of libraries has changed
  #observer = null;
  #polling = null;
  #soonTimer = null;
  #tellTimer = null;
  #tellAt = 0;
  #free = null; // lets another tab have it
  #going = Promise.resolve(); // one reading after the other
  #writing = Promise.resolve();
  #written = {};
  #does = null;
  #commands;

  /**
   * @param {{ program: () => object, main: () => string, projectOf: (program: object) => string | null, outcome: () => object | null,
   *   heard: () => { text: string, at: number }, onBoard: () => { same: boolean, at: number } | null, known: () => string[],
   *   save: (tell: (text: string) => void) => Promise<boolean>, take: (texts: Record<string, string | null>) => void,
   *   takeProject: (read: { project: string, projectFile: string }) => Promise<void>, openFolder: (folder: object) => Promise<void>, undo: () => void, check: () => void, open: () => void,
   *   board: object }} page
   * outcome: of the build of the program as it is now; take: has the files be so, null being none; check: builds it soon;
   * board: what the commands do that need no folder, see cli.js, and facts: for "status"
   */
  constructor(page) {
    this.#page = page;
    this.#commands = new Commands({
      ...page.board,
      status: () => this.#status(),
      build: () => this.#built(),
      board: async (name) => {
        const { board } = page.program();
        const text = await page.board.board(name);
        if (page.program().board === board) return text;
        this.#writing = this.#writing.then(() => this.#write());
        await this.#writing;
        return `${text}\n${PLACE}/README.md tells of this board from now on (pins, LEDs, limits): read it again.`; // an AI has read that of the other one
      },
      upload: async (permit) => { await this.#built(); return page.board.upload(permit); },
    }, () => this.show());
    $('agent-may').onchange = () => { this.#commands.may = $('agent-may').checked; };
    $('agent-connect').onclick = () => (this.#state === 'lost' ? this.again() : this.connect());
    $('desk-form').onsubmit = (event) => { event.preventDefault(); this.#far(); };
    $('desk-about').ontoggle = () => { if ($('desk-about').open) this.#showDesks(); };
    $('desk-forget').onclick = async () => { await forgetDesks().catch(() => {}); $('desk-address').value = ''; this.#showDesks(); };
    $('desk-get').onclick = () => this.#desk().catch((error) => { $('desk-wrong').textContent = error.message; });
    $('agent-cut').onclick = () => this.cut();
    $('agent-state').onclick = () => page.open();
    $('agent-does').onclick = () => this.#does?.();
    $('agent-copy').onclick = () => navigator.clipboard.writeText(say('agent.hello')).then(
      () => { $('agent-copied').textContent = say('agent.copied'); },
      () => { $('agent-copied').textContent = say('agent.hello'); }, // to be copied by hand
    );
    // The text must not change under somebody who is choosing a word of Japanese
    document.addEventListener('compositionstart', () => { this.#composing = true; });
    document.addEventListener('compositionend', () => { this.#composing = false; this.#soon(); });
    addEventListener('focus', () => this.#soon(0));
  }

  get on() { return this.#state === 'on'; }
  /** Whether the page waits for the person's answer */
  get asks() { return this.#commands.asks; }
  get lost() { return this.#state === 'lost'; }
  get why() { return this.#why; }

  // ---- connecting

  /** @param {string} text to be told in the dialog */
  #tellThere(text) { $('agent-wrong').textContent = text; }

  async connect() {
    this.#tellThere('');
    try {
      if (!this.#page.program().folder && !await this.#page.save((text) => this.#tellThere(text))) return;
      const { folder } = this.#page.program();
      if ((await folder.requestPermission?.(write) ?? 'granted') !== 'granted') throw new Error(say('agent.notAllowed'));
      await this.#start();
      this.#page.open();
    } catch (error) {
      if (error.name !== 'AbortError') this.#tellThere(error.message);
    }
  }

  /** Once more, after the browser has taken the permission back, or another tab had it @returns {Promise<boolean>} */
  async again() {
    try {
      const { folder } = this.#page.program();
      if ((await folder.requestPermission?.(write) ?? 'granted') !== 'granted') throw new Error(say('agent.notAllowed'));
      if (await gone(folder)) throw new Error(say('agent.moved', { name: folder.name }));
      await this.#start();
    } catch (error) {
      this.#lose(error.message);
    }
    return this.on;
  }

  /** desk.py, with the commands of this release in it */
  async #desk() {
    const response = await fetch(new URL(DESK, import.meta.url));
    if (!response.ok) throw new Error(`${DESK} ${response.status}`);
    const text = (await response.text()).replace(/^SCRIPTS = \{\}$/m, () => `SCRIPTS = ${JSON.stringify({ ide: SCRIPT, 'ide.ps1': SCRIPT_FOR_WINDOWS })}`);
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'text/x-python' })), download: DESK.slice(2) });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  }

  async #showDesks() {
    const known = await knownDesks();
    $('desk-known').replaceChildren(...known.map((value) => element('option', { value })));
    $('desk-address').value ||= known[0] ?? '';
    $('desk-forget').hidden = !known.length;
  }

  /** The folder is on another computer */
  async #far() {
    $('desk-wrong').textContent = '';
    $('desk-go').disabled = true;
    $('desk-ok').textContent = say('desk.goes');
    try {
      const folder = await folderAt($('desk-address').value, $('desk-code').value);
      const program = this.#page.program();
      // The same one once more, as after a new start there: what somebody has typed here meanwhile is kept
      if (program.folder?.id && program.folder.id === folder.id) program.folder = folder;
      else await this.#page.openFolder(folder);
      $('desk-code').value = '';
      this.#showDesks();
      if (await this.again()) this.#page.open();
      else $('desk-wrong').textContent = this.#why;
    } catch (error) {
      $('desk-wrong').textContent = error.message;
      if (error.name === 'NotFoundError') $('desk-code').focus();
    } finally {
      $('desk-go').disabled = false;
      this.show();
      $('desk-form').scrollIntoView({ block: 'center' }); // what is above it has become longer
    }
  }

  async #start() {
    const { id, folder } = this.#page.program();
    this.#stop();
    const turn = this.#turn;
    this.#id = id;
    this.#state = 'on';
    // Two tabs would each write what they think: the last one that asks has it
    navigator.locks?.request(`mcx-web-ide.folder.${id}`, { steal: true }, () => new Promise((free) => { if (turn === this.#turn) this.#free = free; else free(); }))
      .catch(() => { if (turn === this.#turn) this.#lose(say('agent.otherTab')); });
    await this.#commands.start(await folder.getDirectoryHandle(PLACE, { create: true }), id);
    if (turn !== this.#turn) return;
    await this.#watch(folder);
    if (turn !== this.#turn) return;
    this.#commands.look();
    this.show();
    await this.sync();
    this.tell(0);
    this.#page.check();
  }

  /** @returns {number} the next turn */
  #stop() {
    this.#observer?.disconnect();
    clearInterval(this.#polling);
    clearTimeout(this.#soonTimer);
    clearTimeout(this.#tellTimer);
    this.#free?.();
    this.#commands.stop();
    this.#written = {};
    this.#observer = this.#polling = this.#soonTimer = this.#tellTimer = this.#free = this.#took = null;
    this.#state = 'off';
    this.#why = '';
    this.#tries = 0;
    this.#both.clear();
    return ++this.#turn;
  }

  #lose(why) {
    const id = this.#page.program().id;
    this.#stop();
    this.#id = id;
    this.#state = 'lost';
    this.#why = why;
    this.show();
  }

  /** No more, and the folder is as if it had never been */
  async cut() {
    const { id, folder } = this.#page.program();
    this.#stop();
    this.show();
    await folders('readwrite', (s) => s.delete(id)).catch(() => {});
    await this.#writing;
    try {
      const place = await folder.getDirectoryHandle(PLACE);
      await Commands.remove(place);
      for (const name of ['README.md', 'build.txt', 'serial.txt', 'ide', 'ide.ps1', '.gitignore']) await place.removeEntry(name).catch(() => {});
      await folder.removeEntry(PLACE); // not when somebody else has put something there
    } catch { /* it stays */ }
  }

  /** Another program is there, or this one once more: it is connected as it was */
  async opened() {
    const { id, folder } = this.#page.program();
    if (id === this.#id && folder && this.#state !== 'off') return;
    if (this.on && id !== this.#id) this.#leave();
    const turn = this.#stop();
    this.show();
    const known = this.#page.known();
    const here = () => turn === this.#turn && this.#page.program().id === id;
    try {
      for (const old of await folders('readonly', (s) => s.getAllKeys())) if (old !== id && old !== OTHER && !known.includes(old)) await folders('readwrite', (s) => s.delete(old));
      const kept = await folders('readonly', (s) => s.get(id));
      if (!kept || !here()) return;
      const stored = folderOf(kept.folder);
      const given = this.#page.program().folder;
      const folder = stored.id && given?.id === stored.id ? given : stored; // elsewhere, two ways to one folder would shut each other out
      Object.assign(this.#page.program(), { ...kept, folder });
      const may = await folder.queryPermission?.(write) ?? 'granted';
      if (!here()) return;
      if (may === 'granted') await this.#start();
      else this.#lose(say('agent.notNow', { name: folder.name }));
    } catch { /* without that storage it is for this time only */ }
  }

  /** The AI is not to think that somebody is still there */
  #leave() {
    const folder = this.#folder;
    this.#writing = this.#writing.then(() => writeFiles(folder, { [`${PLACE}/build.txt`]: 'result: not connected\n' })).catch(() => {});
  }
  #folder = null;

  #remember() {
    const { id, folder, disk } = this.#page.program();
    this.#folder = folder;
    return folders('readwrite', (s) => s.put({ folder: folder.kept ?? folder, disk }, id)).catch(() => {});
  }

  // ---- what changes in the folder

  async #watch(folder) {
    const turn = this.#turn;
    const poll = () => { if (turn === this.#turn) this.#polling ??= setInterval(() => { this.#soon(0); this.#commands.look(); }, SLOWLY); };
    if (!folder.observer && !('FileSystemObserver' in window)) { poll(); return; }
    const hidden = (path) => !path || path.some((part) => part.startsWith('.'));
    const tells = (records) => {
      if (turn !== this.#turn) return;
      if (records.some((r) => r.type === 'errored')) { this.#observer.disconnect(); poll(); }
      const asked = (path) => path?.[0] === PLACE && /^(?:ask|stop)-/.test(path[2] ?? '');
      if (records.some((r) => r.type === 'unknown' || asked(r.relativePathComponents))) this.#commands.look();
      const paths = records.flatMap((r) => [r.relativePathComponents, r.relativePathMovedFrom]).filter((p) => !hidden(p));
      const copies = foldersIn(this.#page.program().project);
      if (paths.some((p) => copies.some((dir) => `${p.join('/')}/`.startsWith(`${dir}/`)))) this.#libraries = true;
      if (paths.length || records.some((r) => ['errored', 'unknown'].includes(r.type))) this.#soon();
    };
    this.#observer = folder.observer?.(tells) ?? new FileSystemObserver(tells);
    await this.#observer.observe(folder, { recursive: true }).catch(poll);
  }

  #soon(wait = SOON) {
    if (this.on) this.#soonTimer ??= setTimeout(() => { this.#soonTimer = null; this.sync(); }, wait);
  }

  /** Takes over what has changed there @returns {Promise<boolean>} whether it is known now what is there */
  sync() { return this.#going = this.#going.catch(() => {}).then(() => this.#sync()); }

  async #sync() {
    const turn = this.#turn;
    if (!this.on) return false;
    let now;
    try {
      now = await readSketch(this.#page.program().folder);
    } catch (error) {
      if (turn !== this.#turn) return false;
      if (['NotAllowedError', 'SecurityError'].includes(error.name)) { this.#lose(error.told ? error.message : say('agent.notAllowed')); return false; }
      const { folder } = this.#page.program();
      if (await gone(folder)) { if (turn === this.#turn) this.#lose(say('agent.moved', { name: folder.name })); return false; }
      if (turn !== this.#turn) return false;
      if (this.#tries++ < TRIES) this.#soon(500);
      else { this.#why = say('agent.notRead', { error: error.message }); this.show(); this.tell(); }
      return false;
    }
    if (turn !== this.#turn || this.#composing) return false; // the end of that calls it again
    this.#tries = 0;
    this.#why = '';
    const program = this.#page.program(); // somebody may have gone on typing
    const { disk } = program;
    const files = { ...now.files };
    const take = {};
    this.#both.clear();
    const clash = (file, theirs) => this.#both.set(file, theirs);
    for (const file of new Set([...Object.keys(disk.files), ...Object.keys(now.files)])) {
      const [was, is, mine] = [disk.files[file], now.files[file], program.files[file]].map(plain);
      if (was === is || mine === is) continue;
      if (mine === was) take[file] = is ?? null;
      else if (mine !== undefined) { // else it has been taken out here, and stays out
        clash(file, now.files[file]);
        if (was === undefined) delete files[file];
        else files[file] = disk.files[file];
      }
    }
    const made = this.#page.projectOf(program);
    let { project } = now;
    let { mine } = disk;
    let settings = this.#libraries;
    if (project !== null && project === made) mine = made;
    else if (project !== null && project !== disk.project) {
      if (made === disk.mine) settings = true;
      else { clash(now.projectFile, project); ({ project } = disk); }
    }
    settings &&= project !== null && !this.#both.has(now.projectFile);
    program.disk = { ...disk, files, project, mine };
    const came = [...Object.keys(take), ...(settings ? [now.projectFile] : [])];
    if (came.length) this.#took = { files: came, at: Date.now() };
    if (Object.keys(take).length) this.#page.take(take);
    if (settings) await this.#settings(now);
    if (turn !== this.#turn) return false;
    this.#remember();
    this.show();
    this.tell();
    return true;
  }

  async #settings({ project, projectFile }) {
    this.#libraries = false;
    const program = this.#page.program();
    await this.#page.takeProject({ project, projectFile });
    if (program === this.#page.program()) Object.assign(program.disk, { project, mine: this.#page.projectOf(program), copies: copiesOf(program) });
  }

  // ---- the commands

  /** Builds what is in the folder now @returns {Promise<string>} what has come of it; throws Trouble when it is not good */
  async #built() {
    for (let i = 0; !await this.sync(); i++) { // somebody is in the middle of a word, or a file is being replaced
      if (i > 20 || !this.on) throw new Trouble('person', `The page cannot take over the files now. ${this.#why}`);
      await pause(250);
    }
    if (this.#both.size) throw new Trouble('person', `Changed here and in the page: ${[...this.#both.keys()].join(', ')}. The person has to choose in the page first.`);
    await this.#page.board.build();
    const text = (await this.#build({ files: false })).trimEnd();
    if (this.#page.outcome()?.code !== 0) throw new Trouble('code', text);
    return text;
  }

  async #status() {
    const known = await this.sync();
    await this.#page.board.settled();
    return [
      `page: connected${known ? '' : ', but it cannot read the files now'}`,
      `release: ${releaseNow()}`,
      `browser: ${await browser()}`, // the page may be on another computer
      ...this.#page.board.facts(),
      `upload, reset and send: ${this.#commands.may ? 'allowed for this board' : 'not allowed yet for this board (the page will ask the person)'}`,
      `last build: ${(await this.#build({ files: false })).trimEnd()}`,
    ].join('\n');
  }

  /** What the board sends */
  heard(text) { this.#commands.hears(text); this.tell(SLOWLY); }
  /** The program on the board begins anew */
  fresh() { this.#commands.fresh(); }

  // ---- saving

  /** The files that somebody has changed here since they were in the folder */
  get unsaved() {
    const program = this.#page.program();
    const { files, disk, projectFile } = program;
    const all = Object.keys(files).filter((f) => plain(files[f]) !== plain(disk.files[f]));
    return this.#page.projectOf(program) === disk.mine ? all : [...all, projectFile];
  }

  /** Before saving: nothing is to be lost that has changed there meanwhile @returns {Promise<boolean>} whether it can be saved */
  async ready() {
    if (this.lost && !await this.again()) return false;
    await this.sync();
    if (this.#both.size) this.#choose();
    return this.on && !this.#both.size;
  }

  /** Of the files to be saved, those that are not in the folder like that. The others keep their time, by which an AI sees whether somebody has changed them */
  changed(files) {
    const { files: here, disk, projectFile } = this.#page.program();
    if (this.#why) return files; // it is not known what is there
    return Object.fromEntries(Object.entries(files).flatMap(([file, data]) => {
      if (file in here) return plain(data) === plain(disk.files[file]) ? [] : [[file, asIn(disk.files[file], data)]];
      return file === projectFile && data === disk.project ? [] : [[file, data]];
    }));
  }

  saved() {
    this.#took = null;
    this.#remember();
    this.show();
    this.tell();
    this.#soon();
  }

  // ---- changed here and there

  #choose() {
    const program = this.#page.program();
    const { projectFile, disk } = program;
    $('both-files').replaceChildren(...[...this.#both].map(([file, now]) => {
      const mine = file === projectFile ? this.#page.projectOf(program) : plain(program.files[file]);
      const theirs = plain(now);
      const base = plain(disk.files[file]);
      const merged = file === projectFile || theirs === undefined || base === undefined ? null : merge(base, mine, theirs);
      const does = (key, text, primary) => element('button', { className: primary ? 'primary' : '', textContent: say(key), onclick: () => this.#chosen(file, now, text) });
      const { shown, more, less } = picture({ before: mine, after: theirs ?? '' });
      return element('li', {},
        element('div', {}, element('b', { textContent: file }), ' ', element('small', { textContent: theirs === undefined ? say('agent.removed') : `+${more} −${less}` })),
        ...(theirs === undefined ? [] : [element('pre', { tabIndex: 0 }, ...shown)]),
        element('div', { className: 'does' },
          ...(merged === null ? [] : [does('agent.useMerged', merged, true)]),
          does(theirs === undefined ? 'agent.useRemoved' : 'agent.useTheirs', theirs ?? null),
          does('agent.useMine')));
    }));
    if (!$('both').open) $('both').showModal();
  }

  /** @param {string | null} [text] what the file is to be; without it, as it is here */
  async #chosen(file, theirs, text) {
    $('both').close(); // the editor cannot be written to under it
    const program = this.#page.program();
    const { disk, projectFile } = program;
    this.#both.delete(file);
    if (file === projectFile) {
      if (text === undefined) Object.assign(disk, { project: theirs, mine: null });
      else await this.#settings({ project: theirs, projectFile });
    } else {
      if (theirs === undefined) delete disk.files[file];
      else disk.files[file] = theirs;
      if (text !== undefined) this.#page.take({ [file]: text });
    }
    this.#took = null;
    await this.sync();
    if (this.#both.size) this.#choose();
  }

  // ---- what the page shows of it

  show() {
    const program = this.#page.program();
    const off = this.#state === 'off' || this.#id !== program.id;
    $('agent').hidden = off;
    $('agent-on').hidden = off || this.lost;
    $('agent-connect').hidden = this.on && !off;
    $('agent-connect').textContent = say(this.lost ? 'agent.again' : program.folder ? 'agent.connect' : 'agent.saveAndConnect');
    const address = this.on && !off ? program.folder?.address : ''; // on another computer
    if (!$('desk-go').disabled) {
      const joined = address && !this.#why ? say('desk.joined', { address, name: program.folder.name }) : '';
      if (joined && !$('desk-ok').textContent) $('desk-wrong').textContent = ''; // it is back
      if ($('desk-ok').textContent !== joined) $('desk-ok').textContent = joined;
    }
    if (off) return;
    const { name } = program.folder;
    $('agent-first').textContent = say('agent.first', { name });
    const unsaved = this.on ? this.unsaved : [];
    const { log, may } = this.#commands;
    $('agent-may').checked = may;
    $('agent-may').parentElement.hidden = this.lost;
    $('agent-log').hidden = !log.length;
    $('agent-done').replaceChildren(...log.toReversed().map(({ at, command, state }) => element('li', { textContent: say('agent.entry', { time: clock(at), command, state: say(`agent.states.${state}`) }) })));
    const now = log.find((e) => e.state === 'goes');
    const last = log.findLast((e) => e.state === 'ok' && e.command === 'upload');
    const undo = this.#took && ['ai.undo', () => { this.#took = null; this.#page.undo(); }];
    const [kind, text, label, does] = this.lost ? ['bad', this.#why, 'agent.again', () => this.again()]
      : this.#why ? ['bad', this.#why, 'bar.save', () => this.#page.save()]
        : this.#both.size ? ['bad', say('agent.both', { files: list([...this.#both.keys()]) }), 'agent.choose', () => this.#choose()]
          : unsaved.length ? ['new', say('agent.unsaved', { files: list(unsaved) }), 'bar.save', () => this.#page.save()]
            : now ? ['', say('agent.does', { command: now.command })]
            : last && last.at > (this.#took?.at ?? 0) ? ['', say('agent.uploaded', { time: clock(last.at).slice(0, 5) }), ...(undo || [])]
            : this.#took ? ['', say('agent.took', { files: list(this.#took.files), time: clock(this.#took.at).slice(0, 5) }), ...undo]
              : ['', address ? say('desk.waiting', { address, name }) : say('agent.waiting', { name })];
    this.#does = does;
    $('agent').dataset.kind = kind;
    if ($('agent-text').textContent !== text) $('agent-text').textContent = text; // or a screen reader says it again
    $('agent-does').hidden = !label || (label === 'ai.undo' && !this.#took.files.some((f) => f !== program.projectFile));
    if (label) $('agent-does').textContent = say(label);
  }

  // ---- what the AI reads

  /** Writes it, when it is no longer so. What the board sends comes slowly, all else at once */
  tell(wait = 100) {
    if (!this.on) return;
    const at = Date.now() + wait;
    if (this.#tellTimer && this.#tellAt <= at) return;
    clearTimeout(this.#tellTimer);
    this.#tellAt = at;
    this.#tellTimer = setTimeout(() => {
      this.#tellTimer = null;
      this.#writing = this.#writing.then(() => this.#write());
    }, wait);
  }

  async #write() {
    const turn = this.#turn;
    const { id, folder } = this.#page.program();
    if (!this.on || id !== this.#id) return;
    try {
      const texts = { '.gitignore': '*\n', ide: SCRIPT, 'README.md': this.#readme(), 'build.txt': await this.#build(), 'serial.txt': this.#serial() };
      if (turn !== this.#turn) return;
      const now = Object.entries(texts).filter(([name, text]) => this.#written[name] !== text);
      if (onWindows(folder) && this.#written['ide.ps1'] !== SCRIPT_FOR_WINDOWS) {
        // By itself: a browser may refuse to write a file of this kind, and the others are of use without it
        await writeFiles(folder, { [`${PLACE}/ide.ps1`]: SCRIPT_FOR_WINDOWS }).catch((error) => console.warn('ide.ps1:', error));
        this.#written['ide.ps1'] = SCRIPT_FOR_WINDOWS;
      }
      if (!now.length) return;
      await writeFiles(folder, Object.fromEntries(now.map(([name, text]) => [`${PLACE}/${name}`, text])));
      if (turn === this.#turn) Object.assign(this.#written, Object.fromEntries(now));
    } catch (error) {
      const moved = await gone(folder);
      if (turn !== this.#turn) return;
      if (moved) this.#lose(say('agent.moved', { name: folder.name }));
      else if (['NotAllowedError', 'SecurityError'].includes(error.name)) this.#lose(error.told ? error.message : say('agent.notAllowed'));
      else { this.#why = say('agent.notWritten', { error: error.message }); this.show(); }
    }
  }

  #readme() {
    const program = this.#page.program();
    const main = this.#page.main();
    const windows = onWindows(program.folder);
    const part = (heading, ...text) => `## ${heading}\n\n${text.join('\n\n')}`;
    return `${[
      `# ${say('agent.readme.title', { title: program.title })}`,
      say('agent.readme.about'),
      part(say('agent.readme.how'), lines(
        say('agent.readme.files', { main, place: PLACE }), say('agent.readme.look'), say('agent.readme.commands'), say('agent.readme.goOn'), say('agent.readme.closed'),
        say('agent.readme.board'), say('agent.readme.serial'), say('agent.readme.stopped'), say('agent.readme.unsaved'), say('agent.readme.libraries', { file: program.projectFile }),
      ), `\`\`\`${windows ? 'powershell' : 'sh'}\n`
        + ['status', 'board', 'examples', 'examples Wire', 'examples BlinkSerial', 'pins', 'build', 'upload', 'serial 5', 'serial 3 --times', 'send "on"', 'serial 10 --until "ready"', 'reset', 'help'].map((c) => `${windows ? CALL_ON_WINDOWS : `sh ${PLACE}/ide`} ${c}\n`).join('')
        + '```', say('agent.readme.wait'), ...(windows ? [] : [say('agent.readme.example'), '```sh\n'
        + `f=${main}; for i in $(seq 40); do grep -q "$(shasum -a 256 "$f" | cut -c1-12)" ${PLACE}/build.txt && ! grep -q '^result: building' ${PLACE}/build.txt && break; sleep 1; done; cat ${PLACE}/build.txt\n`
        + '```'])),
      part(say('ai.text.used'), lines(...usedBy(program))),
      part(say('ai.text.facts'), lines(...factsOf(program.board))),
    ].join('\n\n')}\n`;
  }

  /** In English in every language: these are words to look for */
  async #build({ files: withFiles = true } = {}) {
    const { disk } = this.#page.program();
    const outcome = this.#page.outcome();
    const board = this.#page.onBoard();
    const unsaved = this.unsaved.filter((f) => !this.#both.has(f));
    const { flash, ram } = outcome?.usage ?? {};
    const files = await Promise.all(Object.entries(disk.files).map(async ([file, text]) => `${await hashOf(text)}  ${file}`));
    return `${[
      `result: ${!outcome ? 'building' : outcome.code === 0 ? 'ok' : 'error'}`,
      ...(outcome?.at ? [`built: ${clock(outcome.at)}`] : []),
      ...(this.#why ? [`cannot read the folder: ${this.#why}`] : []),
      ...(unsaved.length ? [`changed in the page and not saved yet: ${unsaved.join(', ')}`] : []),
      ...(this.#both.size ? [`changed here and in the page, not taken over until the person chooses: ${[...this.#both.keys()].join(', ')}`] : []),
      `on the board: ${!board ? 'not known' : `${board.same ? 'this code' : 'an earlier code'}, written ${clock(board.at)}`}`,
      ...(flash ? [`flash: ${flash.used} of ${flash.size} bytes`, `ram: ${ram.used} of ${ram.size} bytes`] : []),
      ...(withFiles ? ['', 'files (start of the SHA-256):', ...files] : []),
      ...(outcome?.log ? ['', 'messages:', outcome.log] : []),
    ].join('\n')}\n`;
  }

  #serial() {
    const { text, at } = this.#page.heard();
    const board = this.#page.onBoard();
    const last = text.length > LAST ? text.slice(-LAST).replace(/^[^\n]*\n/, '') : text;
    return `${text ? `last received: ${clock(at)}` : 'nothing received'}\nsent by: ${!board ? 'not known' : board.same ? 'this code' : 'an earlier code'}\n----\n${last}`;
  }
}

/** The copies of libraries that a program's folder has */
export const copiesOf = ({ libraries }) => libraries.filter((l) => l.dir).map((l) => l.key);
