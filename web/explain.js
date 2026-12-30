// What the compiler's most common errors mean, for those who are new to them. The wording is
// clang's and lld's (tools/fetch_toolchain.py has the version)
import { bare } from './board.js';
import { say } from './view.js';
import { KNOWN } from './words.js';

const EXPLAIN = [
  [/unexpected character <U\+(\w+)>|character <U\+(\w+)> not allowed/, (a, b) => `全角の「${String.fromCodePoint(parseInt(a ?? b, 16))}」が入っています。半角で書きます。`],
  [/expected ';'/, () => '「;」が抜けているようです。'],
  [/extraneous closing brace|expected '}'|expected unqualified-id|function definition is not allowed here/, () => '「{」と「}」の数が合っていないようです。この行の前も確かめてください。'],
  [/expected '\)'/, () => '「)」が抜けているようです。'],
  [/undeclared identifier '([^']+)'; did you mean '([^']+)'/, (name, other) => `「${name}」が見つかりません。「${other}」のことかもしれません。`],
  [/use of undeclared identifier '([^']+)'/, (name, names) => (near(name, names) ? `「${name}」が見つかりません。「${near(name, names)}」のことかもしれません。` : `「${name}」が見つかりません。つづりと、大文字・小文字を確かめてください。`)],
  [/unknown type name '([^']+)'/, (name) => `「${name}」という型が見つかりません。つづりか、必要な#includeを確かめてください。`],
  [/redefinition of '([^']+)'/, (name) => `「${name}」が2回書かれています。`],
  [/no member named '([^']+)' in '[^']+'; did you mean '([^']+)'/, (name, other) => `「${name}」はありません。「${other}」のことかもしれません。`],
  [/no member named '([^']+)' in '([^']+)'/, (name, type) => (near(name) ? `「${name}」はありません。「${near(name)}」のことかもしれません。` : `「${type}」に「${name}」はありません。つづりを確かめてください。`)],
  [/no matching (?:member )?function for call to '([^']+)'|too (?:few|many) arguments to function call/, (name) => `${name ? `「${name}」に` : '関数に'}渡している値の数か種類が合いません。`],
  [/'((?:\.|src\/)[^']*)' file not found/, (name) => misplaced(name)],
  [/'([^']+)' file not found/, (name) => `「${name}」が見つかりません。ライブラリの追加が必要かもしれません。`],
  [/expected expression/, () => 'ここの書き方が正しくないようです。前後の記号を確かめてください。'],
  [/undefined symbol: (setup|loop)\b/, (name) => `「void ${name}() { }」がありません。中が空でも必要です。`],
  [/undefined symbol: (.+)/, (name) => `「${name}」の中身がありません。`],
];

/** For a file of the sketch itself */
export const misplaced = (name) => `「${name}」が見つかりません。名前と、置いてあるフォルダーを確かめてください。`;

/**
 * @param {string} message of the error
 * @param {string} log all of the output
 * @param {string[]} names those that the program itself has
 * @returns {string} what it means, or '' when it is none of these
 */
export function explain(message, log, names = []) {
  // clang only warns of this, and then has an error for what follows from it in the same line
  const line = /^[^:]+:\d+:/.exec(message)?.[0];
  if (line && log.split('\n').some((l) => l.startsWith(line) && l.includes(`missing terminating '"' character`))) return '文字列の終わりの「"」が抜けているようです。';
  const open = /expected '\}'/.test(message) && /^[^:\n]+:(\d+):\d+: note: to match this '\{'/m.exec(log)?.[1];
  if (open) return `${open}行目の「{」に対応する「}」がありません。`;
  for (const [pattern, say] of EXPLAIN) {
    const m = pattern.exec(message);
    if (m) return say(...m.slice(1), names);
  }
  return '';
}

/** Which character of a line clang means: it counts bytes, from 1, and a Japanese character has 3 */
export function characterAt(line, column) {
  const encoder = new TextEncoder();
  let bytes = 0;
  let at = 0;
  for (const c of line) {
    if (bytes >= column - 1) break;
    bytes += encoder.encode(c).length;
    at += c.length;
  }
  return at;
}

/** The known name that a misspelt one is most likely to stand for, or null */
function near(name, more = []) {
  const names = [...new Set([...KNOWN.map((n) => n.split('.').at(-1)), ...more])].filter((n) => n !== name);
  const same = names.find((n) => n.toLowerCase() === name.toLowerCase());
  // The longest: a letter is left out more often than one is put in
  return same ?? names.filter((n) => name.length > 3 && n.length > 3 && oneOff(n.toLowerCase(), name.toLowerCase())).sort((a, b) => b.length - a.length)[0] ?? null;
}

/** Whether one letter more, less or other, or two in each other's place, make the one the other */
function oneOff(a, b) {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x.length > 1 && x[1] + x[0] + x.slice(2) === y);
}

const HALF = { '\u3000': ' ', '\u201c': '"', '\u201d': '"', '\u2018': "'", '\u2019': "'", '、': ',', '。': '.', '￥': '\\', 'ー': '-', '−': '-', '「': '[', '」': ']' };
const half = (c) => HALF[c] ?? (c >= '！' && c <= '～' ? String.fromCharCode(c.charCodeAt(0) - 0xfee0) : c);

/**
 * How to mend the line, where that is all but certain
 * @param {string} message @param {string} line the text of the line @param {number} at the character that the message is about @param {string[]} names as above
 * @returns {{ from: number, to: number, text: string, label: string } | null} what to put in place of what
 */
export function repair(message, line, at, names = []) {
  const open = /^[^"]*"[^"]*?(\)\s*;?)\s*$/.exec(line); // one " only, and then the end of the call
  if (open) return { from: line.lastIndexOf(open[1]), to: line.lastIndexOf(open[1]), text: '"', label: `「"」を${say('入れる', '挿入')}` };
  const put = (text, length = 0) => ({ from: at, to: at + length, text, label: length ? say(`${text}にする`, `${text}に変更`) : `「${text}」を${say('入れる', '挿入')}` });
  if (/character <U\+/.test(message)) {
    const plain = bare(line);
    const text = line.split('').map((c, i) => (plain[i] === ' ' && c !== '\u3000' ? c : half(c))).join('');
    return text === line ? null : { from: 0, to: line.length, text, label: say('半角にする', '半角に変換') };
  }
  if (/expected ';'/.test(message)) return put(';');
  // At the end of the line the ; is missing too, but not after if (...
  if (/expected '\)'/.test(message)) at = line.slice(0, at).trimEnd().length;
  if (/expected '\)'/.test(message)) return put(line.slice(at).trim() || /^\s*(?:\}?\s*else\s+)?(?:if|for|while|switch)\b/.test(line) ? ')' : ');');
  const [, name, other = near(name ?? '', names)] = /(?:undeclared identifier|no member named|unknown type name) '([^']+)'(?:.*did you mean '([^']+)')?/.exec(message) ?? [];
  return name && other && line.startsWith(name, at) ? put(other, name.length) : null;
}
