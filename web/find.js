// Find and replace in the file that is shown
import { say } from './lang.js';

const literal = (text) => text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');

export class FindBar {
  #bar;
  #editor; // gives the editor of the shown file
  #matches = [];
  #current = -1;

  /** @param {HTMLFormElement} bar see index.html @param {() => import('./editor.js').Editor} editor */
  constructor(bar, editor) {
    this.#bar = bar;
    this.#editor = editor;
    const { query, matchCase, previous, next, one, all, close } = bar.elements;
    query.oninput = matchCase.onchange = () => { this.#search(this.#editor().selection[0]); this.#reveal(); };
    bar.onsubmit = (e) => { e.preventDefault(); this.step(1); };
    previous.onclick = () => this.step(-1);
    next.onclick = () => this.step(1);
    one.onclick = () => this.#replaceOne();
    all.onclick = () => this.#replaceAll();
    close.onclick = () => this.close();
    bar.onkeydown = (e) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') this.close();
      else if (e.key === 'Enter' && e.target === query && e.shiftKey) { e.preventDefault(); this.step(-1); }
      else if (e.key === 'Enter' && e.target === bar.elements.replacement) { e.preventDefault(); this.#replaceOne(); }
    };
  }

  get open() { return !this.#bar.hidden; }

  /** With what is selected in the editor, when that is part of a line */
  show() {
    const { query } = this.#bar.elements;
    const editor = this.#editor();
    const [start, end] = editor.selection;
    const selected = editor.value.slice(start, end);
    if (selected && !selected.includes('\n')) query.value = selected;
    this.#bar.hidden = false;
    query.focus();
    query.select();
    this.#search(start);
    this.#reveal();
  }

  close() {
    this.#bar.hidden = true;
    const editor = this.#editor();
    editor.showMatches([]);
    if (this.#current >= 0) editor.select(...this.#matches[this.#current]);
    else editor.select(...editor.selection);
    this.#matches = [];
    this.#current = -1;
  }

  /** After the text, or the shown file, has changed */
  refresh() {
    if (this.open) this.#search(this.#matches[this.#current]?.[0] ?? 0);
  }

  /** The next one, or the one before, from the cursor; the bar opens when it is closed */
  go(by) {
    if (!this.open) {
      const before = this.#editor().selection;
      this.show();
      const first = this.#matches[this.#current];
      if (by > 0 && !(first?.[0] === before[0] && first[1] === before[1])) return; // that is the next one
    }
    this.step(by);
  }

  step(by) {
    if (!this.#matches.length) return;
    this.#current = (this.#current + by + this.#matches.length) % this.#matches.length;
    this.#reveal();
  }

  /** The first match from there on becomes the current one, or else the first of all */
  #search(from) {
    const { query, matchCase } = this.#bar.elements;
    const pattern = query.value && new RegExp(literal(query.value), matchCase.checked ? 'gu' : 'giu');
    this.#matches = pattern ? [...this.#editor().value.matchAll(pattern)].map((m) => [m.index, m.index + m[0].length]) : [];
    const at = this.#matches.findIndex(([start]) => start >= from);
    this.#current = this.#matches.length ? Math.max(0, at) : -1;
    this.#say();
  }

  #say() {
    const { query, count, one, all, previous, next } = this.#bar.elements;
    count.value = !query.value ? '' : this.#matches.length ? `${this.#current + 1} / ${this.#matches.length}` : say('find.none');
    for (const button of [one, all, previous, next]) button.disabled = !this.#matches.length;
    this.#editor().showMatches(this.#matches, this.#current);
  }

  #reveal() {
    this.#say();
    if (this.#current >= 0) this.#editor().reveal(...this.#matches[this.#current]);
  }

  #replaceOne() {
    if (this.#current < 0) return;
    const { replacement } = this.#bar.elements;
    const [start, end] = this.#matches[this.#current];
    const back = document.activeElement;
    this.#editor().replace(start, end, replacement.value); // searches anew: see refresh()
    this.#search(start + replacement.value.length);
    this.#reveal();
    back.focus();
  }

  /** As one change, so that one undo takes it back */
  #replaceAll() {
    const { replacement, count } = this.#bar.elements;
    const matches = this.#matches;
    if (!matches.length) return;
    const editor = this.#editor();
    const text = editor.value;
    const [from] = matches[0];
    const [, to] = matches.at(-1);
    let changed = '';
    let at = from;
    for (const [start, end] of matches) { changed += text.slice(at, start) + replacement.value; at = end; }
    const back = document.activeElement;
    editor.replace(from, to, changed);
    this.#search(0);
    count.value = say('find.replaced', { n: matches.length });
    back.focus();
  }
}
