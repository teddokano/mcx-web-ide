// The list of examples to open: those for a first try, then those of the libraries and the core

import { BOARDS, USUAL_BOARD } from './boards.js';
import { list, say } from './lang.js';
import { lessonFiles, lessonsElsewhere } from './lessons.js';

const $ = (id) => document.getElementById(id);

/** The folders of the core's examples. The rest of its groups are its libraries */
const CORE = ['Arduino_incompatible_API', 'Arduino_compatible_API', 'release_check'];

export const isCoreGroup = (name) => CORE.includes(name);

export const FIRST_SKETCH = 'BlinkSerial';

export const firstSketch = async (name, board) => ({ name, files: await lessonFiles(name, board) });

/** What a sketch says of itself at its start: the first paragraph of its first comment, or ''. Its file's name and a line for Emacs say nothing */
export function about(code) {
  const comment = /^\s*(?:#include[^\n]*\n\s*)*(?:\/\*+([\s\S]*?)\*\/|((?:\/\/[^\n]*\n)+))/.exec(code);
  if (!comment) return '';
  const lines = (comment[1] ?? comment[2]).split('\n').map((l) => l.replace(/^\s*(?:\*|\/\/)?\s*/, '').trim())
    .map((l) => l.replace(/^\S+\.(?:pde|ino)$|^-\*-.*-\*-$/, ''));
  const text = lines.join('\n').trim().split(/\n\s*\n/)[0].replace(/\s+/g, ' ');
  return /^(@|copyright|spdx|released under)/i.test(text) ? '' : text;
}

export const forBoards = (boards) => say('shelf.for', { boards: list(boards.map((b) => BOARDS[b].name)) });

/** Asks for which of the boards an example is to be opened @param {(board: string) => void} choose */
export function askBoard(boards, choose) {
  const box = document.createElement('div');
  box.className = 'which';
  box.append(Object.assign(document.createElement('span'), { textContent: say('shelf.forWhich') }), ...boards.map((board) =>
    Object.assign(document.createElement('button'), { textContent: BOARDS[board].name, onclick: () => choose(board) })));
  return box;
}

export class ExampleList {
  #groups = [];
  #choose;

  /** @param {(open: () => Promise<{ name: string, files: Record<string, string>, libraries?: object[], board?: string }>) => Promise<boolean>} choose whether it was opened */
  constructor(choose) {
    this.#choose = choose;
    $('example-query').oninput = () => this.#show();
    $('example-close').onclick = () => $('example-dialog').close();
  }

  /** @param {{ core: Record<string, object>, added: { name: string, sketches: object, libraries: object[] }[], board?: string, boards?: string[] }} examples by name of the group, then of the sketch: its files. boards: all that there are */
  set({ core, added, board = USUAL_BOARD, boards = [] }) {
    const items = (sketches, { libraries = [], of = '' } = {}) => Object.entries(sketches).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).map(([name, files]) =>
      ({ name, of, about: about(files[`${name}.ino`] ?? ''), open: async () => ({ name, files, libraries }) }));
    const bundled = Object.keys(core).filter((name) => !CORE.includes(name));
    this.#groups = [
      { label: () => say('examples.firstGroup'), first: true, items: [
        ...BOARDS[board].lessons.map((name) => ({ name, get about() { return say(`examples.first.${name}`); }, open: () => firstSketch(name, board) })),
        ...lessonsElsewhere(board, boards).map(({ name, boards: having }) => ({ name, get about() { return `${say(`examples.first.${name}`)}${say('examples.with', { boards: forBoards(having) })}`; }, boards: having, open: async (b) => ({ ...await firstSketch(name, b), board: b }) })),
      ] },
      ...added.map(({ name, sketches, libraries }) => ({ label: () => say('examples.added', { name }), first: true, items: items(sketches, { libraries }) })),
      { label: () => say('examples.bundled'), items: bundled.flatMap((name) => items(core[name], { of: name })) },
      ...CORE.filter((name) => name in core).map((name) => ({ label: () => say(`examples.core.${name}`), items: items(core[name]) })),
    ];
    if ($('example-dialog').open) this.#show();
  }

  /** @param {string} [text] to begin with */
  show(text = '') {
    $('example-query').value = text;
    $('example-status').textContent = '';
    this.#show();
    $('example-dialog').showModal();
  }

  #show() {
    const words = $('example-query').value.toLowerCase().split(/\s+/).filter(Boolean);
    let count = 0;
    $('example-list').replaceChildren(...this.#groups.flatMap(({ label: called, first, items }) => {
      const label = called();
      const found = items.filter((i) => words.every((w) => `${label} ${i.of ?? ''} ${i.name} ${i.about}`.toLowerCase().includes(w)));
      if (!found.length) return [];
      count += found.length;
      const group = document.createElement('details');
      group.open = Boolean(first || words.length);
      const summary = document.createElement('summary');
      summary.append(label, Object.assign(document.createElement('span'), { className: 'quiet', textContent: `　${say('examples.count', { n: found.length })}` }));
      group.append(summary, ...found.flatMap((i) => this.#item(i)));
      return [group];
    }));
    $('example-status').textContent = !words.length ? '' : count ? say('examples.count', { n: count }) : say('examples.none');
  }

  #item({ name, of, about, open, boards }) {
    const button = document.createElement('button');
    button.className = 'item';
    button.append(
      Object.assign(document.createElement('strong'), { textContent: of ? `${of} / ${name}` : name }),
      Object.assign(document.createElement('span'), { className: 'quiet', textContent: about }));
    const choose = async (board) => {
      try {
        if (await this.#choose(() => open(board))) $('example-dialog').close();
      } catch (error) {
        $('example-status').textContent = error.message;
      }
    };
    if (!boards) { button.onclick = () => choose(); return [button]; }
    const which = askBoard(boards, choose);
    which.hidden = true;
    button.setAttribute('aria-expanded', false);
    button.onclick = () => { which.hidden = !which.hidden; button.setAttribute('aria-expanded', !which.hidden); };
    return [button, which];
  }
}
