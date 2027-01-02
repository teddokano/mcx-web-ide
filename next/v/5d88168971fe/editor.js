// A small code editor: an ordinary textarea, with its text drawn in colour underneath. The
// textarea keeps undo, input methods and screen readers working as the browser has them.

import { compare } from './answer.js';

const KEYWORDS = new Set(`alignas alignof asm auto break case catch class const constexpr const_cast continue
  decltype default delete do dynamic_cast else enum explicit extern false final for friend goto if inline
  mutable namespace new noexcept nullptr operator override private protected public register reinterpret_cast
  return sizeof static static_assert static_cast struct switch template this throw true try typedef typename
  union using virtual volatile while`.split(/\s+/));
const TYPES = new Set(`bool boolean byte char double float int long short signed size_t String unsigned void
  word wchar_t int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t`.split(/\s+/));
const TOKENS = /(\/\*[\s\S]*?(?:\*\/|(?![\s\S]))|\/\/[^\n]*)|(R"([^()\\\s]*)\([\s\S]*?(?:\)\3"|(?![\s\S]))|"(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?)|(^[ \t]*#[ \t]*\w+)|(\b(?:0[xX][\da-fA-F']+|0[bB][01']+|\d[\d']*\.?\d*(?:[eE][+-]?\d+)?)[uUlLfF]*)|([A-Za-z_]\w*)(?=(\s*\()?)/gm;

const escape = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export function highlight(code) {
  let html = '';
  let at = 0;
  for (const m of code.matchAll(TOKENS)) {
    const [text, comment, string, , directive, number, word, call] = m;
    const kind = comment ? 'comment' : string ? 'string' : directive ? 'directive' : number ? 'number'
      : KEYWORDS.has(word) ? 'keyword' : TYPES.has(word) ? 'type'
        : /^[A-Z][A-Z0-9_]+$/.test(word) ? 'constant' : call ? 'call' : null;
    html += escape(code.slice(at, m.index));
    html += kind ? `<span class="t-${kind}">${escape(text)}</span>` : escape(text);
    at = m.index + text.length;
  }
  return html + escape(code.slice(at));
}

export class Editor {
  #text;
  #paint;
  #gutter;
  #marks = new Set();
  #leaving = false;
  #notes = [];
  #plain;
  #changed;
  #told = null; // while #insert() is at it: whether the browser has told of it

  /** @param {(at: number) => void} [job.onCursor] when the cursor has moved @param {boolean} [job.plain] it is no code */
  constructor({ value, label, onInput, onCursor, plain = false }) {
    this.#plain = plain;
    this.element = document.createElement('div');
    this.element.className = 'editor';
    this.element.innerHTML = '<div class="gutter" aria-hidden="true"></div><div class="code"><pre aria-hidden="true"></pre><textarea spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off"></textarea></div>';
    this.#gutter = this.element.querySelector('.gutter');
    this.#paint = this.element.querySelector('pre');
    this.#text = this.element.querySelector('textarea');
    this.#text.setAttribute('aria-label', label);
    this.#text.value = value;
    this.#text.setSelectionRange(0, 0); // not at the end, where the browser has it
    this.#changed = () => {
      this.#marks.clear(); // the lines have moved
      this.#draw();
      onInput(this.value);
    };
    this.#text.addEventListener('input', () => { if (this.#told === null) this.#changed(); else this.#told = true; });
    this.#text.addEventListener('keydown', (e) => this.#key(e));
    this.#text.addEventListener('beforeinput', (e) => this.#closeBrace(e));
    this.#text.addEventListener('blur', () => { this.#leaving = false; });
    if (onCursor) this.#text.addEventListener('selectionchange', () => onCursor(this.#text.selectionEnd));
    new ResizeObserver(() => this.#placeNotes()).observe(this.element);
    this.#draw();
  }

  get value() { return this.#text.value; }

  /** Marks lines (from 1), those of the compiler's messages. */
  mark(lines) {
    this.#marks = new Set(lines);
    this.#draw();
  }

  /** Puts the cursor there and brings the line into view. */
  goTo(line, column = 1) {
    const start = this.value.split('\n').slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0);
    this.#text.focus({ preventScroll: true });
    this.#text.setSelectionRange(start + column - 1, start + column - 1);
    this.#gutter.children[line - 1]?.scrollIntoView({ block: 'nearest' });
  }

  get selection() { return [this.#text.selectionStart, this.#text.selectionEnd]; }

  select(start, end) {
    this.#text.focus({ preventScroll: true });
    this.#text.setSelectionRange(start, end);
  }

  /** Puts text there in place of what is there; the browser's undo takes it back. */
  replace(start, end, text) {
    this.select(start, end);
    if (text) this.#insert(text);
    else if (start !== end) document.execCommand('delete');
  }

  /**
   * Has another text there: only what differs is replaced, and the browser's undo takes all back at once
   * @returns {number} where the first difference is
   */
  rewrite(text) {
    const old = this.value;
    if (text === old) return 0;
    const most = Math.min(old.length, text.length);
    let same = 0;
    while (same < most && old[same] === text[same]) same++;
    let after = 0;
    while (after < most - same && old.at(-1 - after) === text.at(-1 - after)) after++;
    this.replace(same, old.length - after, text.slice(same, text.length - after));
    return same;
  }

  /**
   * Has another text there, without disturbing somebody who is at it: the cursor and what is in sight stay where they
   * are in the text. The browser's undo takes it back, unless a dialog is open, over which nothing here can be typed
   * @returns {number} where the first difference is
   */
  absorb(text) {
    const old = this.value;
    if (text === old) return 0;
    // Where a place in the old text is in the new one: in the same line, or where that has been
    const now = text.split('\n');
    const lineTo = [];
    let next = 0;
    for (const { kind } of compare(old, text)) {
      if (kind !== '+') lineTo.push(next);
      if (kind !== '-') next++;
    }
    const to = (at) => {
      const before = old.slice(0, at).split('\n');
      const line = Math.min(lineTo[before.length - 1] ?? next, now.length - 1);
      return now.slice(0, line).reduce((n, l) => n + l.length + 1, 0) + Math.min(before.at(-1).length, now[line].length);
    };
    let same = 0;
    while (old[same] === text[same]) same++; // they differ somewhere
    const [start, end] = this.selection;
    const { top } = this.element.getBoundingClientRect();
    const lines = [...this.#gutter.children];
    const first = Math.max(0, lines.findIndex((l) => l.getBoundingClientRect().bottom > top));
    const height = lines[first].getBoundingClientRect().top;
    const from = old.split('\n').slice(0, first).reduce((n, l) => n + l.length + 1, 0);
    this.#text.focus({ preventScroll: true });
    if (document.activeElement === this.#text) this.rewrite(text);
    if (this.value !== text) {
      this.#text.value = text;
      this.#text.dispatchEvent(new Event('input'));
    }
    this.#text.setSelectionRange(to(start), to(end));
    const line = this.#gutter.children[text.slice(0, to(from)).split('\n').length - 1];
    if (first) this.element.scrollTop += line.getBoundingClientRect().top - height;
    return same;
  }

  /**
   * The same text with other spaces and ends of lines. The cursor stays at its letter, and that at its height on
   * the screen; the browser's undo takes all back at once
   * @returns {boolean} whether anything was different
   */
  reshape(text) {
    const old = this.value;
    if (text === old) return false;
    const at = this.#text.selectionEnd;
    const lineOf = (s, to) => this.#gutter.children[s.slice(0, to).split('\n').length - 1].getBoundingClientRect().top;
    const top = lineOf(old, at);
    this.rewrite(text);
    const before = old.slice(0, at);
    let to = 0;
    // Not the \ that joins two lines of a macro: it comes and goes too
    for (let letters = before.replace(/\\\n|\s/g, '').length; letters; to++) if (/^(?!\\\n)\S/.test(text.slice(to, to + 2))) letters--;
    if (/\S/.test(old[at] ?? '')) while (/\s/.test(text[to])) to++;
    else for (let lines = /\s*$/.exec(before)[0].split('\n').length - 1; lines && text[to] === '\n'; lines--) to++;
    this.#text.setSelectionRange(to, to);
    this.element.scrollTop += lineOf(text, to) - top;
    return true;
  }

  /**
   * Shows something about a place in the text, at the end of its line. They go when the text changes.
   * @param {{ start: number, end: number, element: HTMLElement }[]} notes the place gets a wavy line
   */
  showNotes(notes) {
    for (const { element } of this.#notes) element.remove();
    this.#notes = notes;
    CSS.highlights?.delete('mistake');
    if (!notes.length) return;
    CSS.highlights?.set('mistake', new Highlight(...notes.map(({ start, end }) => this.#range(start, end))));
    this.element.querySelector('.code').append(...notes.map((n) => n.element));
    this.#placeNotes();
  }

  #placeNotes() {
    if (!this.#notes.length || !this.element.clientWidth) return;
    const code = this.element.querySelector('.code').getBoundingClientRect();
    const room = this.element.clientWidth - this.#gutter.offsetWidth - 12;
    for (const { start, element } of this.#notes) {
      const text = this.value;
      const from = text.lastIndexOf('\n', start - 1) + 1;
      const to = text.indexOf('\n', start) < 0 ? text.length : text.indexOf('\n', start);
      const line = this.#range(from, to).getBoundingClientRect();
      const after = Math.max(line.right - code.left, 0) + 24;
      // No room after the line: below it, though that hides some of the next one
      const below = after + element.offsetWidth > room;
      element.classList.toggle('below', below);
      element.style.left = `${below ? Math.max(8, Math.min(line.left - code.left, room - element.offsetWidth)) : after}px`;
      element.style.top = `${(below ? line.bottom : line.top + line.height / 2 - element.offsetHeight / 2) - code.top}px`;
    }
  }

  #matches = [];
  #match = -1;

  /** Marks what a search has found: [start, end] of each, and which of them is the current one */
  showMatches(matches, current = -1) {
    this.#matches = matches;
    this.#match = current;
    this.#paintMatches();
  }

  /** The drawn text from start to end */
  #range(start, end) {
    const range = document.createRange();
    const walk = document.createTreeWalker(this.#paint, NodeFilter.SHOW_TEXT);
    let at = 0;
    for (let node = walk.nextNode(); node; at += node.length, node = walk.nextNode()) {
      if (start >= at && start <= at + node.length) range.setStart(node, start - at);
      if (end <= at + node.length) { range.setEnd(node, end - at); break; }
    }
    return range;
  }

  #paintMatches() {
    CSS.highlights?.delete('match');
    CSS.highlights?.delete('current-match');
    if (!this.#matches.length || !CSS.highlights) return;
    // Those near the current one: thousands would be slow to draw
    const from = Math.max(0, this.#match - 500);
    const ranges = this.#matches.slice(from, from + 1000).map((m) => this.#range(...m));
    const [current] = ranges.splice(this.#match - from, 1);
    CSS.highlights.set('match', new Highlight(...ranges));
    CSS.highlights.set('current-match', new Highlight(current));
  }

  /** Scrolls so that it is seen, some lines away from the edge. */
  reveal(start, end) {
    const box = this.element.getBoundingClientRect();
    const at = this.#range(start, end).getBoundingClientRect();
    const left = box.left + this.#gutter.offsetWidth;
    if (at.top < box.top + 40 || at.bottom > box.bottom - 40) this.element.scrollTop += at.top - box.top - box.height / 2;
    if (at.left < left + 10 || at.right > box.right - 20) this.element.scrollLeft += at.left - left - (box.right - left) / 2;
  }

  #draw() {
    this.showNotes([]);
    // The added newline: a last empty line has no height of its own
    this.#paint.innerHTML = (this.#plain ? escape : highlight)(this.value) + '\n';
    const lines = this.value.split('\n').length;
    let html = '';
    for (let i = 1; i <= lines; i++) html += this.#marks.has(i) ? `<div class="marked">${i}</div>` : `<div>${i}</div>`;
    this.#gutter.innerHTML = html;
    if (this.#matches.length) { this.#matches = []; this.#paintMatches(); } // they are not where they were
  }

  /**
   * execCommand, for all its age, is what keeps the browser's undo working. The browser tells of every single line that it
   * puts in: all is drawn only once, at the end. With 1500 lines that took half a minute
   */
  #insert(text) {
    const inside = this.#told !== null; // from #closeBrace()
    if (!inside) this.#told = false;
    try { document.execCommand('insertText', false, text); } finally {
      if (!inside) {
        const told = this.#told;
        this.#told = null;
        if (told) this.#changed();
      }
    }
  }

  /** A } that opens a line goes one step back */
  #closeBrace(e) {
    const { selectionStart: start, selectionEnd: end } = this.#text;
    if (e.data !== '}' || e.isComposing || start !== end) return;
    if (!/(^|\n)(?: {2})+$/.test(this.value.slice(0, start))) return;
    e.preventDefault();
    this.#text.setSelectionRange(start - 2, start);
    this.#insert('}');
  }

  /** // before the lines of the selection, or away from them when all have it */
  #toggleComment() {
    const { selectionStart: start, selectionEnd: end } = this.#text;
    const text = this.value;
    const from = text.lastIndexOf('\n', start - 1) + 1;
    const next = text.indexOf('\n', Math.max(start, end - 1)); // one that ends at the start of a line leaves that line alone
    const to = next < 0 ? text.length : next;
    const lines = text.slice(from, to).split('\n');
    const full = lines.filter((l) => l.trim());
    if (!full.length) return;
    const off = full.every((l) => /^\s*\/\//.test(l));
    const indent = Math.min(...full.map((l) => /^\s*/.exec(l)[0].length));
    const changed = lines.map((l) => (off ? l.replace(/^(\s*)\/\/ ?/, '$1') : l.trim() ? `${l.slice(0, indent)}// ${l.slice(indent)}` : l));
    this.#text.setSelectionRange(from, to);
    const all = changed.join('\n');
    if (all) this.#insert(all); else document.execCommand('delete');
    if (start === end) {
      const at = Math.max(from, start + all.length - (to - from));
      this.#text.setSelectionRange(at, at);
    } else this.#text.setSelectionRange(from, from + all.length);
  }

  /** After its letters have got another size */
  resized() { this.#placeNotes(); }

  #key(e) {
    if (e.isComposing) return;
    if (e.key === '/' && (e.metaKey || e.ctrlKey) && !e.altKey && !this.#plain) { e.preventDefault(); this.#toggleComment(); return; }
    const { selectionStart: start, selectionEnd: end } = this.#text;
    const text = this.value;
    if (e.key === 'Escape') {
      this.#leaving = true; // the next Tab leaves the editor, for those who use only the keyboard
    } else if (e.key === 'Tab' && !this.#leaving) {
      e.preventDefault();
      const from = text.lastIndexOf('\n', start - 1) + 1;
      if (start === end && !e.shiftKey) { this.#insert('  '); return; }
      const old = text.slice(from, end);
      const changed = e.shiftKey ? old.replace(/^(?: {1,2}|\t)/gm, '') : old.replace(/^(?=[^\n])/gm, '  ');
      if (changed === old) return;
      this.#text.setSelectionRange(from, end);
      if (changed) this.#insert(changed); else document.execCommand('delete');
      this.#text.setSelectionRange(start === end ? Math.max(from, start + changed.length - old.length) : from, from + changed.length);
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const line = text.slice(text.lastIndexOf('\n', start - 1) + 1, start);
      const indent = /^[ \t]*/.exec(line)[0];
      this.#insert(`\n${indent}${/[{(]\s*$/.test(line) ? '  ' : ''}`);
    } else if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) {
      this.#leaving = false;
    }
  }
}
