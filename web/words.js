// What the code at the cursor does, in one line of plain words, for those who read a program for
// the first time
import { bare, forPin, givenNames, plainName } from './board.js';
import { say } from './lang.js';

const number = (n) => (/^\d+(\.\d+)?$/.test(n) ? Number(n) : null);

/** So many thousandths of a second */
function time(ms) {
  if (ms >= 60000 && ms % 60000 === 0) return say('words.minutes', { n: ms / 60000 });
  return ms >= 100 ? say('words.seconds', { n: +(ms / 1000).toFixed(3) }) : say('words.milliseconds', { s: ms / 1000, n: ms });
}

/** 'pin "x"', or what it is on the board */
const thing = (name, given) => plainName(name) ?? (given[name] && plainName(given[name]) ? say('words.thing', { part: plainName(given[name]), name }) : say('words.pin', { name }));
const isLed = (name, given) => /^(LED_BUILTIN|LED[RGB])$/.test(given[name] ?? name);
const isButton = (name, given) => /^SW[23]$/.test(given[name] ?? name);
const call = (name, values) => say(`words.call.${name}`, values);

/** By name; each is given what is between the parentheses, and the names that the program has given */
const CALLS = {
  pinMode: ([pin, mode], given) => call(/^(OUTPUT|INPUT(_PULLUP|_PULLDOWN)?)$/.test(mode) ? mode : 'pinMode', { pin: thing(pin, given) }),
  digitalWrite([pin, level = '…'], given) {
    const which = { LOW: isLed(pin, given) ? 'ledOn' : 'writeLow', HIGH: isLed(pin, given) ? 'ledOff' : 'writeHigh' }[level];
    return call(which ?? 'write', { pin: thing(pin, given), level });
  },
  digitalRead: ([pin], given) => call(isButton(pin, given) ? 'readButton' : 'read', { pin: thing(pin, given) }),
  analogRead: ([pin], given) => call('analogRead', { pin: thing(pin, given) }),
  analogWrite: ([pin, value], given) => (number(value) === null ? call('analogWrite', { pin: thing(pin, given) })
    : call('analogWritePercent', { pin: thing(pin, given), value, percent: Math.round(number(value) / 2.55) })),
  delay([ms = '…'], given) { const n = number(given[ms] ?? ms); return n === null ? call('delayName', { name: ms }) : call('delay', { time: time(n) }); },
  delayMicroseconds: ([us]) => call('delayMicroseconds', { us }),
  millis: () => call('millis'),
  micros: () => call('micros'),
  'Serial.begin': ([speed]) => call('begin', { speed }),
  'Serial.print': ([what = '']) => sent('print', what),
  'Serial.println': ([what]) => (what ? sent('println', what) : call('println')),
  'Serial.available': () => call('available'),
  'Serial.read': () => call('readSerial'),
  'Serial.readStringUntil': () => call('readStringUntil'),
  'Serial.parseInt': () => call('parseInt'),
  random: (a) => call('random', { from: a.length > 1 ? a[0] : 0, to: (a.length > 1 ? a[1] : a[0]) ?? '…' }),
  map: ([value, a, b, c, d]) => call('map', { value, a, b, c, d }),
  constrain: ([value, a, b]) => call('constrain', { value, a, b }),
  tone: ([pin, hz], given) => call('tone', { pin: thing(pin, given), hz }),
  noTone: ([pin], given) => call('noTone', { pin: thing(pin, given) }),
  attachInterrupt: () => call('attachInterrupt'),
  'Wire.begin': () => call('wireBegin'),
  'Wire1.begin': () => call('wire1Begin'),
  beginTransmission: ([address]) => call('beginTransmission', { address }),
  endTransmission: () => call('endTransmission'),
  'Wire.write': ([value]) => call('wireWrite', { value }),
  'Wire1.write': ([value]) => call('wireWrite', { value }),
  'Wire.read': () => call('wireRead'),
  'Wire1.read': () => call('wireRead'),
  requestFrom: ([address, bytes]) => call('requestFrom', { address, bytes }),
};
/** A text as it is, or what something stands for */
const sent = (how, what) => call(`${how}${/^"/.test(what) ? 'Text' : 'Value'}`, { text: what.replace(/^"|"$/g, '') });

const WORDS = ['setup', 'loop', 'HIGH', 'LOW', 'OUTPUT', 'INPUT', 'INPUT_PULLUP', 'true', 'false', 'return', 'break'];
const TYPES = ['int', 'long', 'byte', 'float', 'double', 'bool', 'char', 'String'];
const IS = { '==': 'same', '!=': 'different', '>': 'more', '<': 'less', '>=': 'atLeast', '<=': 'atMost' };

/** @param {'if' | 'while'} how the sentence that it is for goes on */
function condition(how, text, given) {
  const as = (name, values) => say(`words.${how}.${name}`, values);
  const pressed = /^\s*digitalRead\s*\(\s*(\w+)\s*\)\s*==\s*(LOW|HIGH)\s*$/.exec(text);
  if (pressed && isButton(pressed[1], given)) return as(pressed[2] === 'LOW' ? 'pressed' : 'released', { pin: thing(pressed[1], given) });
  const arrived = /^\s*Serial\s*\.\s*available\s*\(\s*\)\s*(?:(==)\s*0|>\s*0|!=\s*0)?\s*$/.exec(text);
  if (arrived) return as(arrived[1] ? 'nothing' : 'arrived');
  const m = /^\s*([^=!<>&|]+?)\s*(==|!=|>=|<=|>|<)\s*([^=!<>&|]+?)\s*$/.exec(text);
  return m ? as(IS[m[2]], { a: m[1], b: m[3] }) : as('true', { a: text.trim() });
}
const line = (name, values) => say(`words.line.${name}`, values);
const result = (value) => line(/^\w+(?:\.\w+)*\(.*\)$/.test(value) ? 'result' : 'value', { value });

/** Whole lines, when the cursor is on nothing that has an entry of its own */
const LINES = [
  [/^#\s*include\s*[<"]([\w./]+?)(?:\.h(?:pp)?)?[>"]/, (name) => line('include', { name })],
  [/^#\s*define\s+(\w+)\s+(.+)$/, (name, value) => line('define', { name, value })],
  [/^(?:static\s+)?(const\s+|constexpr\s+)?(?:unsigned\s+)?(?:int|long|byte|float|double|bool|char|u?int(?:8|16|32)_t|String)\s+(\w+)\s*=\s*(.+);/, (fixed, name, value) => line(fixed ? 'makeConst' : 'make', { name, value: result(value) })],
  [/^(?:static\s+)?(?:unsigned\s+)?(int|long|byte|float|double|bool|char|u?int(?:8|16|32)_t|String)\s+(\w+)\s*;/, (type, name) => line('declare', { name, type: say(`words.type.${TYPES.includes(type) ? type : 'int'}`) })],
  [/^(\w+)\s*\+\+\s*;|^\+\+\s*(\w+)\s*;/, (a, b) => line('plusOne', { name: a ?? b })],
  [/^(\w+)\s*--\s*;|^--\s*(\w+)\s*;/, (a, b) => line('minusOne', { name: a ?? b })],
  [/^(\w+)\s*\+=\s*(.+);/, (name, by) => line('plus', { name, by })],
  [/^(\w+)\s*-=\s*(.+);/, (name, by) => line('minus', { name, by })],
  [/^(\w+(?:\[.+?\])?)\s*=\s*([^=].*);/, (name, value) => line('put', { name, value: result(value) })],
  [/^\}?\s*else\b(?!\s*if)/, () => line('else')],
  [/^(?:void|int)\s+(setup|loop)\s*\(/, (name) => say(`words.word.${name}`)],
  [/^(?:void|int|float|bool|long)\s+(\w+)\s*\([^;]*\)\s*\{?/, (name) => line('function', { name })],
];

/** if (...), while (...) and for (...), with what is between their parentheses */
function control(text, given) {
  const m = /^(?:\}\s*)?(else\s+)?(if|while|for)\s*\(/.exec(text);
  if (!m) return null;
  let depth = 0;
  let end = m[0].length - 1;
  const plain = bare(text);
  for (; end < text.length; end++) {
    if (plain[end] === '(') depth++;
    else if (plain[end] === ')' && --depth === 0) break;
  }
  const inside = text.slice(m[0].length, end);
  const what = line(/^\)\s*[^\s{]/.test(text.slice(end)) ? 'command' : 'block');
  if (m[2] === 'if') return line(m[1] ? 'elseIf' : 'if', { condition: condition('if', inside, given), what });
  const during = (text) => line('while', { condition: condition('while', text, given), what });
  if (m[2] === 'while') return during(inside);
  const [, name, times] = /^\s*(?:\w+\s+)?(\w+)\s*=\s*0\s*;\s*\1\s*<\s*([^;]+?)\s*;\s*(?:\1\s*\+\+|\+\+\s*\1)\s*$/.exec(inside) ?? [];
  if (name) return line('times', { what, times, name });
  const until = inside.split(';')[1];
  return until?.trim() ? during(until) : line('forever', { what });
}

/** The parts of f(a, g(b, c)): between the parentheses that open at, split at its own commas */
function argumentsOf(plain, code, open) {
  const list = [];
  let depth = 0;
  let from = open + 1;
  for (let i = open; i < plain.length; i++) {
    if ('([{'.includes(plain[i])) depth++;
    else if (')]}'.includes(plain[i])) depth--;
    if (depth === 0 || (depth === 1 && plain[i] === ',') || plain[i] === '\n') {
      const text = code.slice(from, i).trim();
      if (text || list.length) list.push(text);
      if (depth === 0 || plain[i] === '\n') return { list, end: i };
      from = i + 1;
    }
  }
  return { list, end: plain.length };
}

/** Where the { that this } closes is */
function openingOf(plain, at) {
  let depth = 0;
  for (let i = at; i >= 0; i--) {
    if (plain[i] === '}') depth++;
    else if (plain[i] === '{' && --depth === 0) return i;
  }
  return -1;
}

/**
 * @param {string} code @param {number} at the cursor
 * @returns {{ code: string, says: string, words: string[] } | null} words: the one at the cursor, then what it is given
 */
export function wordsFor(code, at) {
  const start = code.lastIndexOf('\n', at - 1) + 1;
  const stop = code.indexOf('\n', at) < 0 ? code.length : code.indexOf('\n', at);
  const all = code.slice(start, stop);
  if (!all.trim()) return null;
  const plain = bare(code);
  const plainLine = plain.slice(start, stop);
  const given = givenNames(plain);
  const comment = all.search(/\S/) >= 0 && !plainLine.trim() ? all.search(/\S/) : all.slice(plainLine.trimEnd().length).search(/\/\/|\/\*/) + plainLine.trimEnd().length;
  // At the very end of a line that has both, the code is meant
  if (!plainLine.trim() || (at > start + comment && at < stop && comment >= plainLine.trimEnd().length && /^\s*\/[/*]/.test(all.slice(comment))))
    return { code: '//', says: say('words.comment'), words: [] };

  const tokens = [...plainLine.matchAll(/[A-Za-z_]\w*(?:\s*\.\s*[A-Za-z_]\w*)?/g)].map((m) => {
    const from = start + m.index;
    const name = m[0].replace(/\s/g, '');
    const after = /^\s*\(/.exec(plain.slice(from + m[0].length));
    const known = CALLS[name] ?? CALLS[name.split('.').at(-1)];
    const call = after && known ? argumentsOf(plain, code, from + m[0].length + after[0].length - 1) : null;
    return { name, from, to: from + m[0].length, end: call?.end ?? from + m[0].length, call, known };
  });
  const under = tokens.find((t) => at >= t.from && at <= t.to) ?? null;
  const words = under ? [under.name.split('.')[0]] : [];
  const of = (t) => ({ code: code.slice(t.from, t.end + 1).trim(), says: t.known(t.call.list, given), words: [...words, ...t.call.list, t.name.split('.')[0]] });
  if (under?.call) return of(under);
  if (under) {
    // A name for a number is one for a pin only if it is used as such
    const named = given[under.name];
    const isPin = named && (!/^\d+$/.test(named) || forPin(under.name) || new RegExp(`\\b(?:pinMode|digitalWrite|digitalRead|analogWrite)\\s*\\(\\s*${under.name}\\b`).test(plain));
    const part = plainName(under.name) ?? (isPin ? plainName(named) : null);
    const says = WORDS.includes(under.name) ? say(`words.word.${under.name}`) : part ? say('words.onBoard', { part }) : null;
    if (says) return { code: under.name, says, words };
  }
  const around = tokens.filter((t) => t.call && at > t.to && at <= t.end + 1).at(-1);
  if (around) return of(around);
  const text = code.slice(start, start + plainLine.trimEnd().length).trim();
  if (/^\}\s*;?$/.test(text)) {
    const open = openingOf(plain, start + plainLine.indexOf('}'));
    if (open >= 0) {
      const head = code.slice(code.lastIndexOf('\n', open) + 1, open).trim().replace(/^\}\s*/, '');
      return { code: '}', says: head ? say('words.endOf', { head }) : say('words.end'), words };
    }
  }
  const controls = control(text, given);
  if (controls) return { code: text, says: controls, words };
  const own = /^(\w+)\s*\(/.exec(text)?.[1];
  if (own && !CALLS[own] && new RegExp(`^[ \\t]*\\w[\\w \\t]*[ \\t]${own}\\s*\\([^;{]*\\)\\s*\\{`, 'm').test(plain)) return { code: text, says: say('words.own', { name: own }), words };
  for (const [pattern, says] of LINES) {
    const m = pattern.exec(text);
    if (m) return { code: text, says: says(...m.slice(1)), words };
  }
  const first = tokens.find((t) => t.call);
  return first ? of(first) : null;
}

/** Names that a misspelt one may stand for */
export const KNOWN = [...new Set([...Object.keys(CALLS), ...WORDS, 'LED_BUILTIN', 'LEDR', 'LEDG', 'LEDB', 'SW2', 'SW3',
  ...TYPES, 'void', 'const', 'unsigned', 'else', 'while'])];
