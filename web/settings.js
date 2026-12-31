// The dialog with what hardly anybody needs: how the program is built, what has come of it, and
// the port. The page works without a look at it
import { BOARDS } from './boards.js';
import { MENUS, coreInfo, newestOf, versionsOf } from './cores.js';
import { amount, list, say } from './lang.js';
import { compareVersions } from './library.js';
import { knows, view } from './view.js';

const $ = (id) => document.getElementById(id);

function element(tag, properties, ...children) {
  const e = Object.assign(document.createElement(tag), properties);
  e.append(...children);
  return e;
}

/** What is not as usual in a program's settings, in words; '' when all is */
export function unusual({ board, core, options }) {
  return list([
    ...(core === newestOf(board) ? [] : [say('settings.coreShort', { version: core })]),
    ...Object.entries(options).map(([menu, value]) => (MENUS[menu]?.includes(value) ? `${say(`settings.${menu}.term`)}: ${say(`settings.${menu}.${value}`).replace(/\s*[（(].*/, '')}` : `${menu}: ${value}`)),
  ]);
}

export class SettingsDialog {
  #page;
  #links = [];

  /**
   * @param {object} page
   * @param {() => import('./programs.js').Program} page.program
   * @param {(change: { core?: string, options?: Record<string, string> }) => void} page.change
   * @param {() => Promise<object>} page.build with the result of builder.js
   */
  constructor(page) {
    this.#page = page;
    $('usual').onclick = () => this.#set({ core: newestOf(this.#page.program().board), options: {} });
  }

  open() {
    $('settings').showModal();
    $('receiving').hidden = view.serial; // the monitor has them
    $('made-log').hidden = view.output; // it is there
    this.#showResult({});
    this.#show();
  }

  #set(change) {
    this.#page.change(change);
    this.#show();
  }

  /** A line with something to choose; for those who do not know the word, also what it is and when to change it */
  #choice(what, control) {
    const row = element('label', { className: 'choice' });
    const term = say(`settings.${what}.term`);
    if (knows()) row.append(element('span', { textContent: term }), control);
    else row.append(element('span', {}, say(`settings.${what}.label`), ' ', element('small', { textContent: term })), element('small', { textContent: say(`settings.${what}.note`) }), control);
    return row;
  }

  /** @param {'board' | 'core' | 'opt' | 'eeprom'} what */
  #select(what, value, values, onchange) {
    const select = element('select', { ariaLabel: say(`settings.${what}.${knows() ? 'term' : 'label'}`), ariaDescription: knows() ? '' : say(`settings.${what}.note`) }, ...values.map(([v, name]) => new Option(name, v)));
    select.value = value;
    select.onchange = () => onchange(select.value);
    return this.#choice(what, select);
  }

  async #show() {
    const { board, core, options } = this.#page.program();
    const versions = versionsOf(board);
    const newest = newestOf(board);
    const cores = versions.map((v) => [v, v === newest ? say('settings.coreUsual', { version: v }) : v]);
    if (!versions.includes(core)) cores.unshift([core ?? '', core ? say('settings.coreAbsent', { version: core }) : say('settings.coreNone')]);
    const rows = [this.#select('core', core ?? '', cores, (v) => this.#set({ core: v }))];
    const { options: menus } = await coreInfo(versions.includes(core) ? core : newest, board).catch(() => ({ options: {} }));
    for (const [menu, values] of Object.entries(MENUS)) {
      const choices = Object.keys(menus[menu] ?? {});
      if (!choices.length) continue;
      const now = choices.includes(options[menu]) ? options[menu] : choices[0];
      rows.push(this.#select(menu, now, choices.map((v) => [v, values.includes(v) ? say(`settings.${menu}.${v}`) : menus[menu][v]]), (v) => {
        const { [menu]: old, ...rest } = this.#page.program().options;
        this.#set({ options: v === choices[0] ? rest : { ...rest, [menu]: v } });
      }));
    }
    if (this.#page.program().board !== board) return; // another has been chosen meanwhile
    const at = [...$('choices').querySelectorAll('select')].indexOf(document.activeElement);
    $('choices').replaceChildren(...rows);
    if (at >= 0) $('choices').querySelectorAll('select')[at]?.focus(); // the one that has just been used
    $('usual').hidden = !unusual({ board, core, options });
    $('choices-note').textContent = core && newest && compareVersions(newest, core) > 0 ? say('settings.newer', { version: newest }) : say('settings.note');
    // Elsewhere there is only what probe-rs knows by itself
    const { name, chip, own } = BOARDS[board];
    $('flasher').hidden = Boolean(own);
    const link = $('flasher').querySelector('a');
    link.href = link.href.replace(/MCX[A-Z]\d+/, chip);
    link.nextElementSibling.textContent = say('settings.flasherOpenNote', { board: name });
    await this.#showMade();
  }

  /** What has come of the build: the sizes, the files, and all that the tools say. While it goes on, the last ones stay there, faded */
  async #showMade() {
    const { board, core } = this.#page.program();
    if (!versionsOf(board).includes(core)) { this.#showResult({ says: say('settings.noParts') }); return; }
    $('made-text').textContent = say('settings.building');
    for (const link of $('downloads').children) link.removeAttribute('href');
    $('usage').classList.add('old');
    const { result, current } = await this.#page.build();
    if (!current()) return; // something else has been chosen meanwhile
    this.#showResult({ ...result, says: result.code === 0 ? '' : result.says ?? say('settings.failed') });
  }

  #showResult({ usage, files = {}, log = '', says = '', hidden = [], libraries = [] }) {
    $('made-text').textContent = says;
    $('usage').classList.remove('old');
    $('usage').replaceChildren(...Object.entries({ flash: say('output.flash'), ram: 'RAM' }).flatMap(([kind, term]) => {
      const { used, size } = usage?.[kind] ?? { used: 0, size: 1 };
      const name = knows() ? term : say(`settings.${kind}`);
      return [
        element('span', {}, name, ...(knows() ? [] : [' ', element('small', { textContent: term })])),
        element('meter', { max: size, high: 0.9 * size, optimum: 0, value: used, ariaLabel: name }),
        element('span', { textContent: usage ? `${Math.round(100 * used / size)}%` : '–' }),
        element('small', { textContent: usage ? say('settings.size', { used: amount(used), size: amount(size) }) : '' }),
      ];
    }));
    for (const link of this.#links.splice(0)) URL.revokeObjectURL(link);
    $('downloads').replaceChildren(...['.elf', '.bin'].map((kind) => {
      const link = element('a', { textContent: kind });
      const file = Object.keys(files).find((name) => name.endsWith(kind));
      if (!file) return link; // without an address it cannot be pressed
      this.#links.push(URL.createObjectURL(new Blob([files[file]])));
      return Object.assign(link, { href: this.#links.at(-1), download: file, title: file, ariaLabel: say('settings.downloadOne', { file }) });
    }));
    $('made-libraries').hidden = !libraries.length;
    $('made-libraries').textContent = say('output.libraries', { names: list(libraries) });
    const text = [...hidden.map((name) => `${say('output.hidden', { name })}\n`), log ?? ''].join('').trim();
    const warnings = (text.match(/^[\w.-]+:\d+:\d+: warning: /gm) ?? []).length;
    $('made-log').querySelector('summary').textContent = warnings ? say('settings.logWarnings', { n: warnings }) : say('settings.log');
    $('made-log').querySelector('pre').textContent = text || say('settings.logEmpty');
  }
}
