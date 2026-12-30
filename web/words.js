// What the code at the cursor does, in one line of plain words, for those who read a program for
// the first time
import { bare, forPin, givenNames, plainName } from './board.js';

const number = (n) => (/^\d+(\.\d+)?$/.test(n) ? Number(n) : null);

function time(ms) {
  if (ms >= 60000 && ms % 60000 === 0) return `${ms / 60000}分`;
  return ms >= 100 ? `${+(ms / 1000).toFixed(3)}秒` : `${ms / 1000}秒（1000分の${ms}秒）`;
}

/** 「x」, or what it is on the board */
const thing = (name, given) => plainName(name) ?? (given[name] && plainName(given[name]) ? `${plainName(given[name])}（${name}）` : `「${name}」の端子`);
const isLed = (name, given) => /^(LED_BUILTIN|LED[RGB])$/.test(given[name] ?? name);
const isButton = (name, given) => /^SW[23]$/.test(given[name] ?? name);

/** By name; each is given what is between the parentheses, and the names that the program has given */
const CALLS = {
  pinMode: ([pin, mode], given) => ({
    OUTPUT: `${thing(pin, given)}を、出力（電気を出したり止めたりする側）として使う準備`,
    INPUT: `${thing(pin, given)}を、入力（電気が来ているかを調べる側）として使う準備`,
    INPUT_PULLUP: `${thing(pin, given)}を、入力として使う準備。何もつながっていないときはHIGHになる`,
    INPUT_PULLDOWN: `${thing(pin, given)}を、入力として使う準備。何もつながっていないときはLOWになる`,
  }[mode] ?? `${thing(pin, given)}の使い方を決める`),
  digitalWrite: ([pin, level], given) => (isLed(pin, given) && /^(LOW|HIGH)$/.test(level ?? '')
    ? `${thing(pin, given)}を${level === 'LOW' ? '光らせる' : '消す'}（このボードのLEDは、LOWで光り、HIGHで消える）`
    : `${thing(pin, given)}を${{ LOW: 'LOW（0V）', HIGH: 'HIGH（3.3V）' }[level] ?? `「${level ?? '…'}」の値（HIGHかLOW）`}にする`),
  digitalRead: ([pin], given) => (isButton(pin, given) ? `${thing(pin, given)}を調べる。押しているとLOW、離しているとHIGH（INPUT_PULLUPのとき）` : `${thing(pin, given)}がHIGHかLOWかを調べる`),
  analogRead: ([pin], given) => `${thing(pin, given)}の電圧を、0〜1023の数で読む`,
  analogWrite: ([pin, value], given) => `${thing(pin, given)}の強さを、0〜255で決める${number(value) === null ? '' : `（${value}は約${Math.round(number(value) / 2.55)}%）`}`,
  delay: ([ms], given) => { const n = number(given[ms] ?? ms); return n === null ? `「${ms ?? '…'}」の間、待つ（1000で1秒）` : `${time(n)}待つ（数字は1000で1秒）`; },
  delayMicroseconds: ([us]) => `ごく短い間、待つ（${us}は、100万分の${us}秒）`,
  millis: () => '動きはじめてからの時間（1000で1秒）',
  micros: () => '動きはじめてからの時間（100万で1秒）',
  'Serial.begin': ([speed]) => `パソコンと文字をやりとりする準備（${speed}は、送る速さ）`,
  'Serial.print': ([what]) => `${said(what)}パソコンに送る。続けて送ると、同じ行に並ぶ`,
  'Serial.println': ([what]) => (what ? `${said(what)}パソコンに送って、改行する` : '改行だけを、パソコンに送る'),
  'Serial.available': () => 'パソコンから届いて、まだ読んでいない文字の数',
  'Serial.read': () => 'パソコンから届いた文字を、1つ読む',
  'Serial.readStringUntil': () => 'パソコンから届いた文字を、区切りの文字まで読む',
  'Serial.parseInt': () => 'パソコンから届いた文字を、整数として読む',
  random: (a) => (a.length > 1 ? `${a[0]}から、${a[1]}の1つ手前までの数を、でたらめに選ぶ` : `0から、${a[0] ?? '…'}の1つ手前までの数を、でたらめに選ぶ`),
  map: ([v, a, b, c, d]) => `「${v}」を、${a}〜${b}の範囲から、${c}〜${d}の範囲に置きかえる`,
  constrain: ([v, a, b]) => `「${v}」が${a}〜${b}からはみ出さないようにする`,
  tone: ([pin, hz], given) => `${thing(pin, given)}から、高さ${hz}の音を出す`,
  noTone: ([pin], given) => `${thing(pin, given)}の音を止める`,
  attachInterrupt: () => '端子が変化した瞬間に、決めた命令を動かすようにする',
  'Wire.begin': () => 'I2C（センサーなどをつなぐ、2本の線）を使う準備',
  'Wire1.begin': () => 'ボードの温度センサーとつながる線を使う準備',
  beginTransmission: ([a]) => `「${a}」番の部品に送りはじめる`,
  endTransmission: () => 'ここまでの分を、部品に送る',
  'Wire.write': ([v]) => `部品に送る値「${v}」を用意する`,
  'Wire1.write': ([v]) => `部品に送る値「${v}」を用意する`,
  'Wire.read': () => '部品から届いた値を、1つ読む',
  'Wire1.read': () => '部品から届いた値を、1つ読む',
  requestFrom: ([a, n]) => `「${a}」番の部品から、${n}バイト受け取る`,
};
const said = (what = '') => (/^"/.test(what) ? `${what.replace(/^"|"$/g, '「').replace(/「$/, '」')}という文字を、` : `「${what}」の中身を、`);

const WORDS = {
  setup: '「void setup() { }」の中は、動きはじめに1回だけ行う',
  loop: '「void loop() { }」の中は、setupのあと、ずっとくり返す',
  HIGH: '電気が来ている状態（3.3V）',
  LOW: '電気が来ていない状態（0V）。このボードのLEDは、LOWで光る',
  OUTPUT: '出力。電気を出したり止めたりする側',
  INPUT: '入力。電気が来ているかを調べる側',
  INPUT_PULLUP: '入力。何もつながっていないときはHIGHになる',
  true: '「はい」',
  false: '「いいえ」',
  return: 'この命令のまとまりを、ここで終わる',
  break: 'くり返しを、ここでやめる',
};

const TYPES = { int: '整数', long: '大きな整数', byte: '0〜255の整数', float: '小数', double: '小数', bool: 'true（はい）かfalse（いいえ）', char: '文字1つ', String: '文字の並び' };
const IS = { '==': 'と同じ', '!=': 'と違う', '>': 'より大きい', '<': 'より小さい', '>=': '以上', '<=': '以下' };

/** To be followed by なら or 間 */
function condition(text, given) {
  const pressed = /^\s*digitalRead\s*\(\s*(\w+)\s*\)\s*==\s*(LOW|HIGH)\s*$/.exec(text);
  if (pressed && isButton(pressed[1], given)) return `${thing(pressed[1], given)}を${pressed[2] === 'LOW' ? '押している' : '離している'}`;
  const arrived = /^\s*Serial\s*\.\s*available\s*\(\s*\)\s*(?:(==)\s*0|>\s*0|!=\s*0)?\s*$/.exec(text);
  if (arrived) return `パソコンから文字が届いてい${arrived[1] ? 'ない' : 'る'}`;
  const m = /^\s*([^=!<>&|]+?)\s*(==|!=|>=|<=|>|<)\s*([^=!<>&|]+?)\s*$/.exec(text);
  return m ? `「${m[1]}」が「${m[3]}」${IS[m[2]]}` : `「${text.trim()}」が正しい`;
}
const during = (text, given) => { const c = condition(text, given); return `${c}${/以[上下]$/.test(c) ? 'の' : ''}間`; };
const result = (value) => (/^\w+(?:\.\w+)*\(.*\)$/.test(value) ? `「${value}」の結果` : `「${value}」`);

/** Whole lines, when the cursor is on nothing that has an entry of its own */
const LINES = [
  [/^#\s*include\s*[<"]([\w./]+?)(?:\.h(?:pp)?)?[>"]/, (name) => `「${name}」という部品（ライブラリ）を使えるようにする`],
  [/^#\s*define\s+(\w+)\s+(.+)$/, (name, value) => `「${name}」を、「${value}」の別の名前にする`],
  [/^(?:static\s+)?(const\s+|constexpr\s+)?(?:unsigned\s+)?(?:int|long|byte|float|double|bool|char|u?int(?:8|16|32)_t|String)\s+(\w+)\s*=\s*(.+);/, (fixed, name, value) => `「${name}」という入れものを作り、${result(value)}を入れる${fixed ? '（あとから変えない）' : ''}`],
  [/^(?:static\s+)?(?:unsigned\s+)?(int|long|byte|float|double|bool|char|u?int(?:8|16|32)_t|String)\s+(\w+)\s*;/, (type, name) => `${TYPES[type] ?? '整数'}を入れる、「${name}」という入れものを作る`],
  [/^(\w+)\s*\+\+\s*;|^\+\+\s*(\w+)\s*;/, (a, b) => `「${a ?? b}」を1ふやす`],
  [/^(\w+)\s*--\s*;|^--\s*(\w+)\s*;/, (a, b) => `「${a ?? b}」を1へらす`],
  [/^(\w+)\s*\+=\s*(.+);/, (name, by) => `「${name}」を「${by}」だけふやす`],
  [/^(\w+)\s*-=\s*(.+);/, (name, by) => `「${name}」を「${by}」だけへらす`],
  [/^(\w+(?:\[.+?\])?)\s*=\s*([^=].*);/, (name, value) => `「${name}」に、${result(value)}を入れる`],
  [/^\}?\s*else\b(?!\s*if)/, () => 'そうでなければ、次の命令を行う'],
  [/^(?:void|int)\s+(setup|loop)\s*\(/, (name) => WORDS[name]],
  [/^(?:void|int|float|bool|long)\s+(\w+)\s*\([^;]*\)\s*\{?/, (name) => `「${name}」という命令を、自分で作る。中身は次の { } の中`],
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
  const what = /^\)\s*[^\s{]/.test(text.slice(end)) ? 'うしろの命令' : '次の { } の中';
  if (m[2] === 'if') return `${m[1] ? 'そうでなく、' : ''}もし${condition(inside, given)}なら、${what}を行う`;
  if (m[2] === 'while') return `${during(inside, given)}、${what}をくり返す`;
  const [, name, times] = /^\s*(?:\w+\s+)?(\w+)\s*=\s*0\s*;\s*\1\s*<\s*([^;]+?)\s*;\s*(?:\1\s*\+\+|\+\+\s*\1)\s*$/.exec(inside) ?? [];
  if (name) return `${what}を、${times}回くり返す（「${name}」は、0から1ずつふえる）`;
  const until = inside.split(';')[1];
  return until?.trim() ? `${during(until, given)}、${what}をくり返す` : `${what}を、ずっとくり返す`;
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
  const line = code.slice(start, stop);
  if (!line.trim()) return null;
  const plain = bare(code);
  const plainLine = plain.slice(start, stop);
  const given = givenNames(plain);
  const comment = line.search(/\S/) >= 0 && !plainLine.trim() ? line.search(/\S/) : line.slice(plainLine.trimEnd().length).search(/\/\/|\/\*/) + plainLine.trimEnd().length;
  // At the very end of a line that has both, the code is meant
  if (!plainLine.trim() || (at > start + comment && at < stop && comment >= plainLine.trimEnd().length && /^\s*\/[/*]/.test(line.slice(comment))))
    return { code: '//', says: 'ここは人が読むためのメモ。プログラムの動きには関係しない', words: [] };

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
  const say = (t) => ({ code: code.slice(t.from, t.end + 1).trim(), says: t.known(t.call.list, given), words: [...words, ...t.call.list, t.name.split('.')[0]] });
  if (under?.call) return say(under);
  if (under) {
    // A name for a number is one for a pin only if it is used as such
    const named = given[under.name];
    const isPin = named && (!/^\d+$/.test(named) || forPin(under.name) || new RegExp(`\\b(?:pinMode|digitalWrite|digitalRead|analogWrite)\\s*\\(\\s*${under.name}\\b`).test(plain));
    const part = plainName(under.name) ?? (isPin ? plainName(named) : null);
    const says = WORDS[under.name] ?? (part ? `ボードの${part}` : null);
    if (says) return { code: under.name, says, words };
  }
  const around = tokens.filter((t) => t.call && at > t.to && at <= t.end + 1).at(-1);
  if (around) return say(around);
  const text = code.slice(start, start + plainLine.trimEnd().length).trim();
  if (/^\}\s*;?$/.test(text)) {
    const open = openingOf(plain, start + plainLine.indexOf('}'));
    if (open >= 0) {
      const head = code.slice(code.lastIndexOf('\n', open) + 1, open).trim().replace(/^\}\s*/, '');
      return { code: '}', says: head ? `「${head}」のまとまりの終わり` : 'まとまりの終わり', words };
    }
  }
  const controls = control(text, given);
  if (controls) return { code: text, says: controls, words };
  const own = /^(\w+)\s*\(/.exec(text)?.[1];
  if (own && !CALLS[own] && new RegExp(`^[ \\t]*\\w[\\w \\t]*[ \\t]${own}\\s*\\([^;{]*\\)\\s*\\{`, 'm').test(plain)) return { code: text, says: `自分で作った命令「${own}」を行う`, words };
  for (const [pattern, says] of LINES) {
    const m = pattern.exec(text);
    if (m) return { code: text, says: says(...m.slice(1)), words };
  }
  const first = tokens.find((t) => t.call);
  return first ? say(first) : null;
}

/** Names that a misspelt one may stand for */
export const KNOWN = [...new Set([...Object.keys(CALLS), ...Object.keys(WORDS), 'LED_BUILTIN', 'LEDR', 'LEDG', 'LEDB', 'SW2', 'SW3',
  ...Object.keys(TYPES), 'void', 'const', 'unsigned', 'else', 'while'])];
