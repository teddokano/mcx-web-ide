// What an AI has answered, made into changes to the files of a sketch. Nothing is asked of the AI here and nothing
// is changed: ai.js shows what comes out of this, and somebody decides. notes/AI.md has the shapes that answers come in
import { bare } from './board.js';
import { KINDS, isCode } from './kinds.js';

const NAMES = new RegExp(`[\\w][\\w./-]*\\.(?:${KINDS.join('|')})(?![\\w.])`, 'g');
const C = /^(c|h|cc|cpp|cxx|c\+\+|hpp|ino|arduino|arduino-?c(pp|\+\+)?)$/i;
const looksLikeC = (code) => /^\s*#\s*(include|define|pragma|if)|^[^\n]*[;{}]\s*(\/\/.*)?$/m.test(code);

/** Pages put other spaces and letters without a width in what is copied from them */
const cleaned = (text) => text.replace(/\r\n?/g, '\n').replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/[\u200b\u2060\ufeff]/g, '');

/** What is copied off a page has its blocks of code in the HTML, and not in the text: the same as Markdown, or null without any */
export function markdownIn(html) {
  if (!/<pre[\s>]/i.test(html)) return null;
  const { body } = new DOMParser().parseFromString(html, 'text/html'); // nothing in it is run or loaded
  for (const e of body.querySelectorAll('button, style, script')) e.remove();
  for (const e of body.querySelectorAll('br')) e.replaceWith('\n');
  const blocks = [];
  for (const pre of body.querySelectorAll('pre')) {
    const code = pre.querySelector('code') ?? pre;
    const language = /\blang(?:uage)?-([\w+-]+)/.exec(`${code.className} ${pre.className}`)?.[1] ?? '';
    blocks.push(fenced(code.textContent.replace(/\n+$/, ''), language));
    pre.replaceWith(`\n\n\ue000${blocks.length - 1}\ue001\n\n`);
  }
  for (const e of body.querySelectorAll('p, div, li, tr, h1, h2, h3, h4, h5, h6')) { e.prepend('\n'); e.append('\n'); }
  return body.textContent.replace(/[ \t]*\n[ \t]*(\n[ \t]*)+/g, '\n\n').replace(/\ue000(\d+)\ue001/g, (_, i) => blocks[i]).trim();
}

/** A block of code in Markdown, whatever is in it */
export function fenced(text, language = '') {
  const fence = '`'.repeat(Math.max(3, ...(text.match(/`{3,}/g) ?? []).map((run) => run.length + 1)));
  return `${fence}${language}\n${text}\n${fence}`;
}

const namesIn = (text) => [...new Set((text.replace(/<[^>]*>/g, ' ').match(NAMES) ?? []).map((n) => n.replace(/^\.\//, '')))];
const HEADING = /^((new|updated|full)?file(name)?|new|updated|((新しい|新規|変更後の?|修正後の?)?(ファイル名?|コード)|新規|変更後|修正後))$/i;
/** The name, if there is nothing else but what marks it: **a.h**, ### 2. `a.h`:, ファイル名: a.h (new) */
function onlyName(line) {
  const names = namesIn(line);
  if (names.length !== 1) return null;
  const rest = line.replace(names[0], ' ').replace(/\([^)]*\)|\uff08[^\uff09]*\uff09/g, ' ').replace(/[^\p{L}]+/gu, '');
  return !rest || HEADING.test(rest) ? names[0] : null;
}

/**
 * The blocks of code in an answer
 * @returns {{ code: string, language: string, name: string | null, mentioned: string[], cut: boolean, heading?: string, mixed?: boolean }[]}
 * name: said to be its own; heading: the lines of the code that said so, which are no longer in it; mentioned: in the words before it; cut: the answer ends within it;
 * mixed: words are between the code
 */
function blocksIn(answer) {
  const lines = answer.split('\n');
  const blocks = [];
  let before = [];
  for (let i = 0; i < lines.length; i++) {
    const open = /^([ \t]*(?:[-*+][ \t]+|\d+[.)][ \t]+)?)(`{3,}|~{3,})[ \t]*([^`]*)$/.exec(lines[i]);
    if (!open) { if (lines[i].trim()) before.push(lines[i].trim()); continue; }
    const [, indent, fence, info] = open;
    const end = lines.findIndex((l, n) => n > i && new RegExp(`^[ \\t]*${fence[0]}{${fence.length},}[ \\t]*$`).test(l));
    const inside = lines.slice(i + 1, end < 0 ? undefined : end).map((l) => l.replace(new RegExp(`^[ \\t]{0,${indent.length}}`), ''));
    const language = /^[\w+#-]+(?![\w./+#-])/.exec(info.trim().replace(/^\{?\.?/, ''))?.[0] ?? '';
    // Its first line may say what it is called; that is no part of the file
    const first = /^\s*(?:\/\/+|\/\*+|#)\s*(.*?)\s*(?:\*\/)?\s*$/.exec(inside[0] ?? '');
    const inComment = first && onlyName(first[1]);
    const heading = inComment ? inside.splice(0, inside[1]?.trim() ? 1 : 2).join('\n') : '';
    blocks.push({
      code: inside.join('\n'), language, cut: end < 0, heading,
      name: namesIn(info)[0] ?? inComment ?? before.slice(-3).reverse().map(onlyName).find(Boolean) ?? null,
      mentioned: namesIn(before.at(-1) ?? ''),
    });
    before = [];
    i = end < 0 ? lines.length : end;
  }
  return blocks;
}

/** An answer without any marks around its code: from the first line that is code to the last one */
function looseIn(answer) {
  const lines = answer.split('\n');
  const from = lines.findIndex((l) => /^\s*(#\s*(include|define|pragma|if)\b|\/\/|\/\*|((static|const|constexpr|volatile|unsigned)\s+)*(void|int|bool|char|byte|float|double|long|String|u?int\d+_t|class|struct|enum)\s+[\w:*&]+.*[;{(,=)]\s*(\/\/.*)?$)/.test(l));
  const to = lines.findLastIndex((l) => /[;}]\s*(\/\/.*)?$|^\s*#\s*endif/.test(l));
  if (from < 0 || to < from) return [];
  const code = lines.slice(from, to + 1).join('\n');
  return looksLikeC(code) ? [{ code, language: '', name: null, mentioned: [], cut: false, mixed: /\p{L}{2}\u3002/u.test(bare(code)) }] : [];
}

/** The functions that a file defines, where they start and end; those of a class or a namespace are not looked for */
export function functionsIn(code) {
  // What is no code is blank, and so are the lines for the preprocessor
  const plain = bare(code).replace(/^[ \t]*#(?:[^\n]*\\\n)*[^\n]*/gm, (m) => m.replace(/[^\n]/g, ' '));
  const found = [];
  let depth = 0;
  let from = 0; // after what came before
  let name = null;
  for (let i = 0; i < plain.length; i++) {
    const c = plain[i];
    if (c === '{' && depth++ === 0) {
      const head = plain.slice(from, i).replace(/\)\s*:(?!:)[\s\S]*$/, ')');
      name = /\b(struct|class|union|enum|namespace)\s+\w+\s*$|=/.test(head) ? null : /([~\w:]+)\s*\([^()]*(?:\([^()]*\)[^()]*)*\)\s*(?:const|noexcept|override|final|\s)*$/.exec(head)?.[1] ?? null;
    } else if (c === '}') {
      if (--depth < 0) return []; // not in order
      if (depth) continue;
      if (name) found.push({ name, start: from + /^\s*/.exec(plain.slice(from))[0].length, end: i + 1 });
      from = i + 1;
    } else if (c === ';' && !depth) from = i + 1;
  }
  return depth ? [] : found;
}
const named = (code) => functionsIn(code).map((f) => f.name);

/** Where the comment starts that is right above a place, or the place itself */
function withComment(code, start) {
  let from = code.lastIndexOf('\n', start - 1) + 1;
  if (code.slice(from, start).trim()) return start;
  for (;;) {
    const above = code.lastIndexOf('\n', from - 2) + 1;
    if (!from || !/^\s*(\/\/|\/\*.*\*\/\s*$)/.test(code.slice(above, from - 1))) return from;
    from = above;
  }
}

/** Whether something has been left out: "// ... the rest as before", "// 以下省略" */
const LEFT_OUT = /^(\.{3,}|…+)|省略|既存の(コード|処理)|(以下|残り|ほか|他)[はのも、]*(同じ|同様|そのまま|変更なし)|\b(rest of (the|your) (code|sketch|program|file|functions?|setup|loop)|(existing|remaining) (code|functions?|setup|loop)|(code|setup|loop|functions?|everything|else)(\(\))? (remains?|stays?|is|are) (the same|unchanged)|(same|unchanged) as (before|above))\b/i;
const DOTS = /^[ \t]*(\.{3,}|\u2026+)[ \t]*$/gm;
const comments = (code) => [...code.matchAll(/\/\/([^\n]*)|\/\*([\s\S]*?)\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g)].map((m) => (m[1] ?? m[2] ?? '').trim());
/** old: a comment that is there too says it of something else */
const leavesOut = (code, old = '') => comments(code).some((c) => LEFT_OUT.test(c) && !old.includes(c)) || code.search(DOTS) >= 0;

/** The file with those of its functions replaced that a piece of code has too; null when that is not all there is in the piece */
function withFunctions(old, piece) {
  const [was, is] = [functionsIn(old), functionsIn(piece)];
  const places = is.map(({ name }) => was.filter((f) => f.name === name));
  let rest = bare(piece);
  for (const { start, end } of is) rest = rest.slice(0, start) + ' '.repeat(end - start) + rest.slice(end);
  rest = rest.replace(DOTS, '');
  if (rest.trim() || !places.some((p) => p.length) || places.some((p) => p.length > 1) || new Set(is.map((f) => f.name)).size < is.length) return null;
  const parts = is.map((f, i) => {
    let from = withComment(piece, f.start);
    const lead = piece.slice(from, f.start).split('\n');
    from += lead.slice(0, lead.findLastIndex((l) => leavesOut(l, old)) + 1).reduce((n, l) => n + l.length + 1, 0); // that is about what is before it
    const has = from < f.start && piece.slice(from, f.start).trim();
    const [place] = places[i];
    return { text: piece.slice(from, f.end), start: place && (has ? withComment(old, place.start) : place.start), end: place?.end };
  });
  if (parts.some((p) => leavesOut(p.text, old))) return null;
  // One that the file does not have goes before the first that it has
  const first = Math.min(...parts.filter((p) => p.end).map((p) => withComment(old, p.start)));
  let text = old;
  for (const p of parts.filter((q) => q.end).sort((a, b) => b.start - a.start)) text = text.slice(0, p.start) + p.text + text.slice(p.end);
  const more = parts.filter((p) => !p.end).map((p) => `${p.text}\n\n`).join('');
  return { text: text.slice(0, first) + more + text.slice(first), names: is.map((f) => f.name) };
}

const isSketch = (code) => ['setup', 'loop'].every((name) => new RegExp(`^\\s*void\\s+${name}\\s*\\(`, 'm').test(bare(code)));
const guarded = (code) => /^\s*#\s*(pragma\s+once|ifndef\s+\w+\s*\n\s*#\s*define)/m.test(code);
const includes = (code) => /^\s*#\s*include/m.test(code);

/** Whether it is all of the file, and not only what is different in it */
function isWhole(old, code) {
  if (!old.trim() || isSketch(code)) return true;
  if (isSketch(old)) return false;
  if (guarded(old)) return guarded(code);
  const is = named(code);
  return named(old).every((n) => is.includes(n)) || (includes(old) && includes(code));
}

/**
 * What an answer has for the files of a sketch
 * @typedef {{ file: string, before: string | null, after: string, functions: string[] | null, doubt: 'cut' | 'leftOut' | 'mixed' | null }} Change
 *   before: null for a new file; functions: those that are replaced, when the answer has only them; doubt: why it may not be the file
 *   as it should be: the answer ends within it, says that something is left out, or has words between the code
 * @param {string} answer @param {Record<string, string>} files @param {string} main its main file
 * @returns {{ changes: Change[], pieces: { code: string, doubt: Change['doubt'] }[] }} A file can be there more than once, as when there
 *   are two ways to do it. pieces: code that has no place of its own
 */
export function changesIn(answer, files, main) {
  const text = cleaned(answer);
  const marked = blocksIn(text);
  const isDiff = ({ language, code }) => /^(diff|patch)$/i.test(language) || /^@@ .* @@/m.test(code);
  const blocks = (marked.length ? marked : looseIn(text)).filter((b) => b.code.trim() && (C.test(b.language) || isDiff(b) || isSketch(b.code)
    || (b.name ? !isCode(b.name) || looksLikeC(b.code) : !b.language && looksLikeC(b.code))));
  const known = Object.keys(files);
  /** One of the sketch's files, also when it is given without its folder or with other capitals */
  const own = (name) => (known.includes(name) ? name : [(f) => f.toLowerCase() === name.toLowerCase(), (f) => f.split('/').at(-1) === name.split('/').at(-1)]
    .map((same) => known.filter(same)).find((all) => all.length === 1)?.[0] ?? null);
  /** The one that the words before it are about. What a piece of code includes is not itself */
  const meant = ({ mentioned, code, language }) => {
    const about = mentioned.filter((n) => !(C.test(language) && !isCode(n)) && !new RegExp(`#\\s*include\\s*[<"][^>"\\n]*${n.replace(/[.+/-]/g, '\\$&')}[>"]`).test(code));
    const ours = [...new Set(about.map(own).filter(Boolean))];
    if (ours.length) return ours.length === 1 ? ours[0] : null;
    return about.length === 1 && (guarded(code) || includes(code) || named(code).length) ? about[0] : null;
  };

  const changes = [];
  const add = (change) => { if (!changes.some((c) => c.file === change.file && c.after === change.after)) changes.push(change); };
  const pieces = [];
  for (const block of blocks) {
    const { name, cut, mixed, heading } = block;
    let { code } = block;
    if (isDiff(block)) { pieces.push({ code, doubt: cut ? 'cut' : null, diff: true }); continue; }
    const said = name ?? meant(block);
    let file = said && (own(said) ?? said);
    // What has setup() and loop() is the main file, whatever it is called there: sketch.ino, main.cpp
    if (isSketch(code) && !(file in files && isSketch(files[file]))) file = main;
    const old = files[file];
    if (heading && old?.startsWith(heading)) code = `${heading}\n${code}`; // the file has it too
    const doubt = cut ? 'cut' : leavesOut(code, old) ? 'leftOut' : mixed ? 'mixed' : null;
    if (!file || (old !== undefined && (!isWhole(old, code) || (doubt === 'leftOut' && withFunctions(old, code))))) { pieces.push({ code, file, doubt }); continue; }
    const open = old?.trim() && !old.endsWith('\n');
    add({ file, before: old ?? null, after: `${code.replace(/\s+$/, '')}${open ? '' : '\n'}`, functions: null, doubt });
  }

  const left = [];
  const made = {}; // from pieces, one after the other
  for (const { code, file, doubt, diff } of pieces) {
    if (changes.some((c) => c.file === (file ?? main))) continue; // all of it is there too: this is only to talk about it
    const places = diff || doubt === 'cut' ? [] : (file ? [file] : known.filter(isCode)).map((f) => [f, withFunctions(made[f]?.after ?? files[f], code)]).filter(([, done]) => done);
    if (places.length !== 1) { left.push({ code, doubt }); continue; }
    const [[f, { text: after, names }]] = places;
    made[f] = { file: f, before: files[f], after, functions: [...new Set([...made[f]?.functions ?? [], ...names])], doubt: null };
  }
  Object.values(made).forEach(add);
  // What is as it was is only of interest if there is nothing else for that file
  return { changes: changes.filter((c) => c.after !== c.before || !changes.some((d) => d.file === c.file && d !== c)), pieces: left };
}

const MUCH = 4_000_000; // comparisons

/** The lines of two texts, one below the other: { kind: ' ' | '-' | '+', text }[] */
export function compare(before, after) {
  const [a, b] = [before, after].map((t) => (t ? t.replace(/\n$/, '').split('\n') : []));
  let top = 0;
  while (top < a.length && top < b.length && a[top] === b[top]) top++;
  let end = 0;
  while (end < Math.min(a.length, b.length) - top && a.at(-1 - end) === b.at(-1 - end)) end++;
  const [x, y] = [a.slice(top, a.length - end), b.slice(top, b.length - end)];
  const lines = a.slice(0, top).map((text) => ({ kind: ' ', text }));
  if (x.length * y.length > MUCH) lines.push(...x.map((text) => ({ kind: '-', text })), ...y.map((text) => ({ kind: '+', text })));
  else {
    // The longest row of lines that both have
    const width = y.length + 1;
    const most = new Uint32Array((x.length + 1) * width);
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) most[i * width + j] = x[i] === y[j] ? most[(i + 1) * width + j + 1] + 1 : Math.max(most[(i + 1) * width + j], most[i * width + j + 1]);
    let [i, j] = [0, 0];
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) { lines.push({ kind: ' ', text: x[i++] }); j++; }
      else if (i < x.length && (j === y.length || most[(i + 1) * width + j] >= most[i * width + j + 1])) lines.push({ kind: '-', text: x[i++] });
      else lines.push({ kind: '+', text: y[j++] });
    }
  }
  return [...lines, ...a.slice(a.length - end).map((text) => ({ kind: ' ', text }))];
}

/** What has become of the lines of the first text: from and to are where they were, lines is what is there now */
function hunksOf(before, after) {
  const hunks = [];
  let at = 0;
  let last = null;
  for (const { kind, text } of compare(before, after)) {
    if (kind === ' ') { at++; last = null; continue; }
    if (!last) hunks.push(last = { from: at, to: at, lines: [] });
    if (kind === '-') last.to = ++at;
    else last.lines.push(text);
  }
  return hunks;
}

/**
 * The changes that two have made to the same text, in one
 * @returns {string | null} null when both are about the same lines, or lines next to each other
 */
export function merge(base, mine, theirs) {
  const [a, b] = [hunksOf(base, mine), hunksOf(base, theirs)];
  const same = (x, y) => x.from === y.from && x.to === y.to && x.lines.join('\n') === y.lines.join('\n');
  const added = b.filter((y) => !a.some((x) => same(x, y)));
  if (added.some((y) => a.some((x) => x.from <= y.to && y.from <= x.to))) return null;
  const lines = base ? base.replace(/\n$/, '').split('\n') : [];
  for (const { from, to, lines: now } of [...a, ...added].sort((x, y) => y.from - x.from)) lines.splice(from, to - from, ...now);
  const end = [mine, theirs].find((t) => t.endsWith('\n') !== base.endsWith('\n')) ?? base; // whoever has changed that
  return lines.join('\n') + (end.endsWith('\n') ? '\n' : '');
}
