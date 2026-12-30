// A small code editor: an ordinary textarea, with its text drawn in colour underneath. The
// textarea keeps undo, input methods and screen readers working as the browser has them.

const KEYWORDS = new Set(`alignas alignof asm auto break case catch class const constexpr const_cast continue
  decltype default delete do dynamic_cast else enum explicit extern false final for friend goto if inline
  mutable namespace new noexcept nullptr operator override private protected public register reinterpret_cast
  return sizeof static static_assert static_cast struct switch template this throw true try typedef typename
  union using virtual volatile while`.split(/\s+/));
const TYPES = new Set(`bool boolean byte char double float int long short signed size_t String unsigned void
  word wchar_t int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t`.split(/\s+/));
const TOKENS = /(\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*)|(R"([^()\\\s]*)\([\s\S]*?(?:\)\3"|$)|"(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?)|(^[ \t]*#[ \t]*\w+)|(\b(?:0[xX][\da-fA-F']+|0[bB][01']+|\d[\d']*\.?\d*(?:[eE][+-]?\d+)?)[uUlLfF]*)|([A-Za-z_]\w*)(?=(\s*\()?)/gm;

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

  constructor({ value, label, onInput }) {
    this.element = document.createElement('div');
    this.element.className = 'editor';
    this.element.innerHTML = '<div class="gutter" aria-hidden="true"></div><div class="code"><pre aria-hidden="true"></pre><textarea spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off"></textarea></div>';
    this.#gutter = this.element.querySelector('.gutter');
    this.#paint = this.element.querySelector('pre');
    this.#text = this.element.querySelector('textarea');
    this.#text.setAttribute('aria-label', label);
    this.#text.value = value;
    this.#text.addEventListener('input', () => {
      this.#marks.clear(); // the lines have moved
      this.#draw();
      onInput(this.value);
    });
    this.#text.addEventListener('keydown', (e) => this.#key(e));
    this.#text.addEventListener('beforeinput', (e) => this.#closeBrace(e));
    this.#text.addEventListener('blur', () => { this.#leaving = false; });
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

  #draw() {
    // The added newline: a last empty line has no height of its own
    this.#paint.innerHTML = highlight(this.value) + '\n';
    const lines = this.value.split('\n').length;
    let html = '';
    for (let i = 1; i <= lines; i++) html += this.#marks.has(i) ? `<div class="marked">${i}</div>` : `<div>${i}</div>`;
    this.#gutter.innerHTML = html;
  }

  // execCommand, for all its age, is what keeps the browser's undo working
  #insert(text) { document.execCommand('insertText', false, text); }

  /** A } that opens a line goes one step back */
  #closeBrace(e) {
    const { selectionStart: start, selectionEnd: end } = this.#text;
    if (e.data !== '}' || e.isComposing || start !== end) return;
    if (!/(^|\n)(?: {2})+$/.test(this.value.slice(0, start))) return;
    e.preventDefault();
    this.#text.setSelectionRange(start - 2, start);
    this.#insert('}');
  }

  #key(e) {
    if (e.isComposing) return;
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
