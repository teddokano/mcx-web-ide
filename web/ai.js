// To ask an AI about the sketch, and to take what it answers. The page itself has nothing to do with any AI: it copies
// a text that somebody pastes to the one they use, and reads the answer that they paste here. notes/AI.md
import { changesIn, compare, fenced, markdownIn } from './answer.js';
import { BOARDS } from './boards.js';
import { isCode } from './kinds.js';
import { amount, list, say, together } from './lang.js';

const $ = (id) => document.getElementById(id);
export const element = (tag, properties, ...children) => { const e = Object.assign(document.createElement(tag), properties); e.append(...children); return e; };

const LONG = 4000; // letters of a file that is no code
const MUCH = 6000; // of what the build said, from the start: the first error counts
const LAST = 3000; // of what the board sent, to the end

const CORE = 'https://github.com/teddokano/mcx-arduino-core/tree/';

/** What an AI cannot know of the board, or takes to be as on an UNO */
export function factsOf(board) {
  const { sensor, thermometer = 'Wire1', facts } = BOARDS[board];
  const { adc, adcAfter, pwm, pwmOne, serial1, spiAfter, shared } = facts;
  const pins = (all) => list(all.split(', '));
  const after = ([its, parts]) => ({ pins: pins(its), parts: pins(parts) });
  return [
    say('ai.fact.volt'), say('ai.fact.led'), say('ai.fact.buttons'), say(`ai.fact.${sensor}`, { bus: thermometer }), say('ai.fact.wire'),
    say('ai.fact.adc', { pins: pins(adc) }), ...(adcAfter ? [say('ai.fact.adcAfter', after(adcAfter))] : []),
    say('ai.fact.pwm', { pins: pins(pwm) }), ...(pwmOne ? [say('ai.fact.pwmOne', { pins: pins(pwmOne) })] : []),
    spiAfter ? say('ai.fact.spiAfter', after(spiAfter)) : say('ai.fact.spi'),
    serial1 ? say('ai.fact.serial', { pins: pins(serial1) }) : say('ai.fact.serialAlone'), ...(shared ? [say('ai.fact.shared', shared)] : []),
    say('ai.fact.sizes'), say('ai.fact.names'), say('ai.fact.plot'),
  ];
}

/** What the program is made for and with */
export function usedBy({ board, core, options, libraries }) {
  const { name, facts } = BOARDS[board];
  return [
    say('ai.text.board', { name, cpu: facts.cpu ?? 'Cortex-M33', mhz: facts.mhz, flash: options.eeprom === 'off' ? facts.flash + 16 : facts.flash, ram: facts.ram }),
    say('ai.text.core', { core, link: CORE + core }), say('ai.text.build'),
    libraries.length ? say('ai.text.libraries', { names: list(libraries.map((l) => `${l.name} ${l.version}`)) }) : say('ai.text.noLibraries'),
  ];
}

/** As a list in Markdown */
export const lines = (...all) => all.map((l) => `- ${l}`).join('\n');

/**
 * All that an AI needs to know, in Markdown
 * @param {{ program: object, main: string, question: string, built: { wrong: boolean, log: string } | null, heard: string }} about
 */
export function textFor({ program, main, question, built, heard }) {
  const { board, files, title } = program;
  const part = (heading, ...text) => `## ${heading}\n\n${text.join('\n\n')}`;
  const inFile = ([file, text]) => `${file}\n${isCode(file) || text.length <= LONG ? fenced(text.replace(/\n+$/, ''), isCode(file) ? 'cpp' : '') : say('ai.text.long', { n: amount(text.length) })}`;
  const log = built?.log.length > MUCH ? `${built.log.slice(0, MUCH)}\n…` : built?.log;
  return `${[
    question,
    part(say('ai.text.used'), lines(...usedBy(program))),
    part(say('ai.text.facts'), lines(...factsOf(board))),
    part(say('ai.text.sketch', { title }), ...Object.entries(files).map(inFile)),
    part(say('ai.text.result'), !built ? say('ai.text.notBuilt') : built.wrong ? fenced(log || '?') : say('ai.text.noError'), ...(built && !built.wrong && log ? [fenced(log)] : [])),
    ...(heard ? [part(say('ai.text.heard'), fenced(heard))] : []),
    part(say('ai.text.how'), lines(say('ai.text.words'), say('ai.text.whole'), say('ai.text.names', { file: main }), say('ai.text.sure'))),
  ].join('\n\n')}\n`;
}

const lastOf = (heard) => { const text = heard.trimEnd(); return text.length > LAST ? text.slice(-LAST).replace(/^[^\n]*\n/, '') : text; };

/** Where something is that looks as if nobody else should have it */
const SECRET = /\b\w*(?:password|passwd|passphrase|secret|token|api_?key)\w*(?:\[\w*\])?\s*(?:=\s*|\s)"[^"\n]{4,}"/i;
const secretsIn = (files) => Object.entries(files).flatMap(([file, text]) => text.split('\n').flatMap((line, i) => (SECRET.test(line) ? [say('ai.line', { file, line: i + 1 })] : [])));

const AROUND = 3; // lines before and after what is different

/** What is different, with some lines around it @returns {{ shown: HTMLElement[], more: number, less: number }} */
export function picture({ before, after }) {
  const all = compare(before ?? '', after);
  const near = all.map((_, i) => all.slice(Math.max(0, i - AROUND), i + AROUND + 1).some((l) => l.kind !== ' '));
  const shown = [];
  all.forEach(({ kind, text }, i) => {
    if (near[i]) shown.push(element('span', { className: { '-': 'less', '+': 'more' }[kind] ?? '' }, `${kind === '-' ? '−' : kind} ${text}`));
    else if (i === 0 || near[i - 1]) shown.push(element('span', { className: 'gap' }, '⋯'));
  });
  const count = (kind) => all.filter((l) => l.kind === kind).length;
  return { shown, more: count('+'), less: count('-') };
}

export class AiDialog {
  #page;
  #changes = []; // of the answer that is there, each with its box
  #taken = []; // what has been taken, the last one at the end: { id, main, before, after, at, byItself }
  #about = null; // the program that the question and the answer are about

  /**
   * @param {{ program: () => object, main: () => string, built: () => { wrong: boolean, log: string } | null, stopped: () => string, heard: () => string,
   *   wrongName: (file: string) => string, put: (texts: Record<string, string | null>, how?: { quietly: boolean }) => void,
   *   note: (text: string, seconds?: number, way?: [string, () => void]) => void }} page
   * built: what the build of the program as it is now has said; stopped: where and why it has stopped on the board, or ''; put: has the files be so, null being none
   */
  constructor(page) {
    this.#page = page;
    $('menu-ai').onclick = $('bar-ai').onclick = () => { $('menu').hidePopover(); this.open(); };
    $('ai-question').oninput = $('ai-heard').onchange = () => { this.#tell('ai-copied', ''); this.#showText(); };
    $('ai-copy').onclick = () => this.#copy(this.#text(), 'ai-copied', 'ai.copied');
    $('ai-whole').onclick = () => this.#copy(`${say('ai.askWhole')}\n`, 'ai-whole-copied', 'ai.wholeCopied');
    $('ai-answer').oninput = (e) => {
      this.#read();
      // What has come out of it is of more interest than the question now
      if (this.#changes.length && e.inputType !== 'insertCompositionText') $('ai-answer').closest('section').scrollIntoView();
    };
    $('ai-answer').onpaste = (e) => {
      const plain = e.clipboardData.getData('text/plain');
      const text = /^\s*(```|~~~)/m.test(plain) ? null : markdownIn(e.clipboardData.getData('text/html'));
      if (!text) return; // the browser does it
      e.preventDefault();
      document.execCommand('insertText', false, text);
    };
    $('ai-apply').onclick = () => this.#apply();
    $('ai-undo').onclick = () => { $('ai').close(); this.undo(); };
  }

  /** @param {{ agent?: boolean }} [where] agent: at the part for an AI on the computer, which is of agent.js */
  open({ agent = false } = {}) {
    const { id } = this.#page.program();
    if (this.#about !== id) $('ai-question').value = $('ai-answer').value = '';
    this.#about = id;
    this.#tell('ai-copied', '');
    this.#showText();
    this.#read();
    const last = this.#last();
    $('ai-last').hidden = !last;
    if (last) $('ai-last').firstElementChild.textContent = say('ai.last', { files: list(Object.keys(last.after)) });
    if (!$('ai').open) $('ai').showModal();
    if (!agent) return;
    $('agent-about').open = true;
    $('agent-about').scrollIntoView({ block: 'nearest' });
  }

  /** The last one that can be undone in this program */
  #last() { const last = this.#taken.at(-1); return last?.id === this.#page.program().id ? last : null; }

  #tell(id, text, wrong = false) { $(id).textContent = text; $(id).classList.toggle('wrong', wrong); }

  #usual() {
    const stopped = this.#page.stopped();
    return this.#page.built()?.wrong ? say('ai.mend') : stopped ? say('ai.stopped', { stopped }) : say('ai.explain');
  }

  #text() {
    const heard = lastOf(this.#page.heard());
    return textFor({
      program: this.#page.program(), main: this.#page.main(), built: this.#page.built(),
      question: $('ai-question').value.trim() || this.#usual(), heard: $('ai-heard').checked ? heard : '',
    });
  }

  #showText() {
    const text = this.#text();
    const secrets = secretsIn(this.#page.program().files);
    $('ai-usual').textContent = say('ai.usual', { question: this.#usual() });
    $('ai-heard').parentElement.hidden = !this.#page.heard().trim();
    $('ai-secret').textContent = secrets.length ? say('ai.secret', { where: list(secrets) }) : '';
    $('ai-text').firstElementChild.textContent = say('ai.see', { n: amount(text.length) });
    $('ai-text').lastElementChild.textContent = text;
  }

  async #copy(text, where, done) {
    try {
      await navigator.clipboard.writeText(text);
      this.#tell(where, say(done));
    } catch (error) {
      this.#tell(where, say('ai.notCopied', { error: error.message }), true);
      if (where === 'ai-copied') $('ai-text').open = true; // to be copied by hand
    }
  }

  /** What there is in the answer */
  #read() {
    const answer = $('ai-answer').value;
    const { files } = this.#page.program();
    const { changes, pieces } = answer.trim() ? changesIn(answer, files, this.#page.main()) : { changes: [], pieces: [] };
    const same = changes.filter((c) => c.after === c.before);
    this.#changes = changes.filter((c) => c.after !== c.before).map((change) => ({
      ...change, wrong: change.before === null ? this.#page.wrongName(change.file) : '',
      box: element('input', { type: 'checkbox', onchange: () => this.#chosen(change) }),
    }));
    const good = (c) => !c.wrong && !c.doubt;
    for (const c of this.#changes) {
      c.box.disabled = Boolean(c.wrong);
      c.box.checked = good(c) && c === this.#changes.findLast((d) => d.file === c.file && good(d)); // the last one is what it has come to
    }
    $('ai-changes').replaceChildren(...this.#changes.map((c) => this.#row(c)));
    const short = pieces.length > 0 || this.#changes.some((c) => c.doubt === 'cut' || c.doubt === 'leftOut');
    this.#tell('ai-found', !answer.trim() ? '' : together(
      !changes.length && !pieces.length ? say('ai.none') : '',
      same.length ? say('ai.same', { files: list(same.map((c) => c.file)) }) : '',
      pieces.length ? say(pieces.some((p) => p.doubt === 'cut') ? 'ai.pieceCut' : 'ai.piece') : '',
    ));
    $('ai-ask-whole').hidden = !short;
    this.#tell('ai-whole-copied', '');
    $('ai-apply').hidden = !this.#changes.length;
    this.#chosen();
  }

  /** Of two for the same file only one can be taken */
  #chosen(change) {
    const now = this.#changes.find((c) => c.file === change?.file && c.after === change.after);
    if (now?.box.checked) for (const c of this.#changes) if (c !== now && c.file === now.file) c.box.checked = false;
    $('ai-apply').disabled = !this.#changes.some((c) => c.box.checked);
  }

  #row(change) {
    const { file, before, functions, doubt, wrong, box } = change;
    const { shown, more, less } = picture(change);
    const its = this.#changes.filter((c) => c.file === file);
    const about = [
      its.length > 1 ? say('ai.which', { n: its.indexOf(change) + 1, all: its.length }) : '',
      before === null ? say('ai.new') : '', functions ? say('ai.functions', { names: list(functions.map((f) => `${f}()`)) }) : '',
    ].filter(Boolean);
    return element('li', {},
      element('label', {}, box, ' ', element('b', { textContent: file }), ' ', element('small', { textContent: `+${more} −${less}` }), ...about.map((t) => element('small', { textContent: t }))),
      ...(wrong || doubt ? [element('p', { className: 'wrong', textContent: wrong || say(`ai.doubt.${doubt}`) })] : []),
      element('details', { open: before !== null }, element('summary', { textContent: say(before === null ? 'ai.inside' : 'ai.different') }), element('pre', { tabIndex: 0 }, ...shown)));
  }

  #apply() {
    const { id, files } = this.#page.program();
    const after = Object.fromEntries(this.#changes.filter((c) => c.box.checked).map((c) => [c.file, c.after]));
    const before = Object.fromEntries(Object.keys(after).map((f) => [f, files[f] ?? null]));
    $('ai').close();
    $('ai-answer').value = $('ai-question').value = '';
    this.#page.put(after);
    this.#keep({ id, before, after });
    this.#page.note(say('ai.applied'), 30, [say('ai.undo'), () => this.undo()]);
  }

  /** What has changed in the folder: see agent.js. Nobody has asked for it just now, so it does not disturb @param {Record<string, string | null>} after */
  take(after) {
    const { id, files } = this.#page.program();
    const before = Object.fromEntries(Object.keys(after).map((f) => [f, files[f] ?? null]));
    const last = this.#last();
    const goesOn = last?.byItself && Date.now() - last.at < 1000 && Object.entries(last.after).every(([f, text]) => (files[f] ?? null) === text);
    this.#page.put(after, { quietly: true });
    if (goesOn) Object.assign(last, { before: { ...before, ...last.before }, after: { ...last.after, ...after }, at: Date.now() });
    else this.#keep({ id, before, after, byItself: true });
  }

  #keep(taken) { this.#taken = [...this.#taken.filter((t) => t.id === taken.id), { ...taken, main: this.#page.main(), at: Date.now() }].slice(-20); }

  /** As it was before the last change by an AI; the one before that can be undone next. What has been typed since in those files goes too, but the editor's own undo has it */
  undo() {
    const last = this.#last();
    const { files } = this.#page.program();
    if (!last) return;
    this.#taken.pop();
    const texts = {};
    for (const [name, was] of Object.entries(last.before)) {
      const file = name === last.main ? this.#page.main() : name; // the sketch may have another name by now
      // Not what somebody has taken out or gone on with since
      if (file in files ? was !== null || files[file] === last.after[name] : last.after[name] === null) texts[file] = was;
    }
    this.#page.put(texts);
    this.#page.note(say('ai.undone'));
  }
}
