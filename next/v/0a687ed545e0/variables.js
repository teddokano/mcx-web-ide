// The variables of a sketch: where each is in the memory, and what its bytes mean. That is in the .elf, as clang has
// written it there for the sketch's own files (DWARF 5). notes/WATCH.md

const TAG = { array: 0x01, class: 0x02, enumeration: 0x04, member: 0x0d, pointer: 0x0f, reference: 0x10, structure: 0x13, typedef: 0x16, union: 0x17, inheritance: 0x1c, subrange: 0x21, base: 0x24, const: 0x26, enumerator: 0x28, subprogram: 0x2e, variable: 0x34, volatile: 0x35, rvalue: 0x42 };
const AT = { location: 0x02, name: 0x03, size: 0x0b, line: 0x10, constant: 0x1c, upper: 0x2f, origin: 0x31, count: 0x37, place: 0x38, file: 0x3a, atLine: 0x3b, encoding: 0x3e, specification: 0x47, type: 0x49, strings: 0x72, addresses: 0x73, bits: 0x0d, external: 0x3f };
const GONE = 0xffffffff; // what the linker has left out: see builder.js

/** Reads one after another */
class Bytes {
  constructor(bytes, at = 0) { this.bytes = bytes; this.at = at; this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); }
  u(size) {
    const at = this.at;
    this.at += size;
    if (size === 1) return this.view.getUint8(at);
    if (size === 2) return this.view.getUint16(at, true);
    if (size === 3) return this.view.getUint16(at, true) | this.view.getUint8(at + 2) << 16;
    if (size === 4) return this.view.getUint32(at, true);
    return this.view.getBigUint64(at, true);
  }
  leb(signed = false) {
    let value = 0n;
    for (let shift = 0n; ; shift += 7n) {
      const byte = this.u(1);
      value |= BigInt(byte & 127) << shift;
      if (!(byte & 128)) return Number(signed ? BigInt.asIntN(Number(shift) + 7, value) : value);
    }
  }
  take(size) { const part = this.bytes.subarray(this.at, this.at + size); this.at += size; return part; }
  text() {
    const end = this.bytes.indexOf(0, this.at);
    const text = new TextDecoder().decode(this.bytes.subarray(this.at, end));
    this.at = end + 1;
    return text;
  }
}

function sectionsOf(elf) {
  const head = new Bytes(elf);
  const u32 = (at) => head.view.getUint32(at, true);
  const u16 = (at) => head.view.getUint16(at, true);
  const all = Array.from({ length: u16(48) }, (_, i) => u32(32) + i * u16(46)).map((at) => ({ name: u32(at), kind: u32(at + 4), flags: u32(at + 8), address: u32(at + 12), from: u32(at + 16), size: u32(at + 20) }));
  const names = all[u16(50)];
  return all.map((s) => ({ ...s, name: new Bytes(elf, names.from + s.name).text() }));
}

/** @returns the value of an attribute. Strings and addresses that are only numbered are looked up once the unit is known */
function valueOf(form, r, implicit) {
  switch (form) {
    case 0x01: case 0x06: case 0x13: case 0x1f: case 0x0e: return form === 0x0e ? { text: r.u(4) } : form === 0x1f ? { lineText: r.u(4) } : r.u(4);
    case 0x17: return r.u(4);
    case 0x0b: case 0x11: case 0x0c: return r.u(1);
    case 0x05: case 0x12: return r.u(2);
    case 0x07: case 0x14: case 0x20: return r.u(8);
    case 0x08: return r.text();
    case 0x0d: return r.leb(true);
    case 0x0f: case 0x15: case 0x22: case 0x23: return r.leb();
    case 0x19: return true;
    case 0x21: return implicit;
    case 0x18: case 0x09: return r.take(r.leb());
    case 0x0a: return r.take(r.u(1));
    case 0x03: return r.take(r.u(2));
    case 0x04: return r.take(r.u(4));
    case 0x1e: return r.take(16);
    case 0x1a: return { numbered: r.leb() };
    case 0x25: case 0x26: case 0x27: case 0x28: return { numbered: r.u(form - 0x24) };
    case 0x1b: return { address: r.leb() };
    case 0x29: case 0x2a: case 0x2b: case 0x2c: return { address: r.u(form - 0x28) };
    default: throw new Error(`DWARF form 0x${form.toString(16)}`);
  }
}

function abbreviations(r) {
  const all = new Map();
  for (let code = r.leb(); code; code = r.leb()) {
    const tag = r.leb();
    const children = r.u(1) === 1;
    const attributes = [];
    for (;;) {
      const [name, form] = [r.leb(), r.leb()];
      const implicit = form === 0x21 ? r.leb(true) : undefined;
      if (!name && !form) break;
      attributes.push([name, form, implicit]);
    }
    all.set(code, { tag, children, attributes });
  }
  return all;
}

/** The names of the files that the unit tells of by their numbers */
function filesOf(line, lineText, text, at) {
  const r = new Bytes(line, at);
  r.at += 4;
  if (r.u(2) !== 5) return [];
  r.at += 2 + 4 + 5; // sizes of an address and of a segment, length of the header, and five single numbers
  const opcodes = r.u(1);
  r.at += opcodes - 1;
  const table = () => {
    const kinds = Array.from({ length: r.u(1) }, () => [r.leb(), r.leb()]);
    return Array.from({ length: r.leb() }, () => {
      const entry = {};
      for (const [kind, form] of kinds) {
        const value = valueOf(form, r);
        entry[kind] = value?.lineText !== undefined ? new Bytes(lineText, value.lineText).text() : value?.text !== undefined ? new Bytes(text, value.text).text() : value;
      }
      return entry;
    });
  };
  const folders = table().map((f) => f[1]);
  return table().map((f) => (f[1].startsWith('/') || !folders[f[2] ?? 0] ? f[1] : `${folders[f[2] ?? 0]}/${f[1]}`.replace('//', '/')));
}

/** One after another, as a tree */
function unitsOf(elf, sections) {
  const part = (name) => { const s = sections.find((x) => x.name === name); return s ? elf.subarray(s.from, s.from + s.size) : new Uint8Array(); };
  const [info, abbrev, text, offsets, addresses, line, lineText] = ['info', 'abbrev', 'str', 'str_offsets', 'addr', 'line', 'line_str'].map((n) => part(`.debug_${n}`));
  const units = [];
  for (let start = 0; start < info.length;) {
    const r = new Bytes(info, start);
    const end = start + 4 + r.u(4);
    const version = r.u(2);
    const kind = r.u(1);
    r.at += 1;
    const known = abbreviations(new Bytes(abbrev, r.u(4)));
    if (version !== 5 || kind !== 1) { start = end; continue; } // not one of clang's
    const entries = new Map();
    const root = { children: [] };
    const inside = [root];
    while (r.at < end) {
      const at = r.at;
      const code = r.leb();
      if (!code) { inside.pop(); if (inside.length < 2) break; continue; }
      const { tag, children, attributes } = known.get(code);
      const entry = { tag, children: [], parent: inside.at(-1) };
      for (const [name, form, implicit] of attributes) entry[name] = valueOf(form, r, implicit);
      entries.set(at - start, entry);
      inside.at(-1).children.push(entry);
      if (children) inside.push(entry);
    }
    const [unit] = root.children;
    const wordAt = (bytes, at) => new Bytes(bytes, at).u(4);
    const textOf = (v) => (typeof v === 'string' ? v : v?.text !== undefined ? new Bytes(text, v.text).text() : v?.numbered !== undefined ? new Bytes(text, wordAt(offsets, unit[AT.strings] + v.numbered * 4)).text() : null);
    units.push({
      unit, entries, textOf,
      files: unit[AT.line] === undefined ? [] : filesOf(line, lineText, text, unit[AT.line]),
      addressOf: (n) => wordAt(addresses, unit[AT.addresses] + n * 4),
    });
    start = end;
  }
  return units;
}

/** What the bytes of a type mean @returns {{ name: string, size: number, kind: string } | null} null: that is not known here */
function typeOf(id, { entries, textOf }, deep = 0) {
  const entry = entries.get(id);
  if (!entry || deep > 12) return null;
  const inner = () => (entry[AT.type] === undefined ? null : typeOf(entry[AT.type], { entries, textOf }, deep + 1));
  const name = textOf(entry[AT.name]);
  const size = entry[AT.size];
  switch (entry.tag) {
    case TAG.base: return { name, size, kind: { 2: 'bool', 4: 'float', 5: 'int', 6: 'int', 7: 'unsigned', 8: 'unsigned', 0x10: 'unsigned' }[entry[AT.encoding]] ?? 'unsigned', ...(name === 'char' ? { kind: 'char' } : {}) };
    case TAG.typedef: { const of = inner(); return of && { ...of, name: of.name === 'char' || !['int', 'unsigned', 'bool', 'float'].includes(of.kind) ? of.name ?? name : name, kind: of.kind }; }
    case TAG.const: case TAG.volatile: return inner();
    case TAG.pointer: case TAG.reference: case TAG.rvalue: {
      const of = inner();
      return { name: `${of?.name ?? 'void'} *`, size: 4, kind: of?.kind === 'char' ? 'text' : 'pointer' };
    }
    case TAG.array: {
      const of = inner();
      const counts = entry.children.filter((c) => c.tag === TAG.subrange).map((c) => c[AT.count] ?? (c[AT.upper] === undefined ? 0 : c[AT.upper] + 1));
      if (!of || !counts.length || counts.includes(0)) return null;
      return counts.reduceRight((item, count) => ({ name: `${of.name}${item.dims ?? ''}`, base: of.name, dims: `[${count}]${item.dims ?? ''}`, size: item.size * count, kind: 'array', count, of: item }), of);
    }
    case TAG.enumeration:
      return { name: name ?? 'enum', size, kind: 'enum', names: new Map(entry.children.filter((c) => c.tag === TAG.enumerator).map((c) => [c[AT.constant], textOf(c[AT.name])])) };
    case TAG.structure: case TAG.class: case TAG.union: {
      if (name === 'String') return { name, size: 8, kind: 'String' }; // the core's: where the text is, and how long
      if (size === undefined) return null; // one of a library, which is told of only there
      const members = entry.children.filter((c) => c.tag === TAG.member && c[AT.place] !== undefined && c[AT.bits] === undefined)
        .map((c) => ({ name: textOf(c[AT.name]) ?? '', at: c[AT.place], type: typeOf(c[AT.type], { entries, textOf }, deep + 1) })).filter((m) => m.type);
      return { name: name ?? 'struct', size, kind: 'struct', members };
    }
    default: return null;
  }
}

const nameOfArray = (type) => (type.dims ? `${type.base}${type.dims}` : type.name);

/**
 * @typedef {object} Variable
 * @property {string} name
 * @property {string | null} within the function that it is in
 * @property {string} type
 * @property {number} [address]
 * @property {number} [size]
 * @property {object} [shape] for show()
 * @property {string} [always] it has no place, as it is always this
 * @property {'left' | 'kind'} [why] there is no value: the compiler has left it out, or it is of a kind that is not known here
 *
 * @param {Uint8Array} elf
 * @param {(path: string) => string | null} fileOf which of the sketch's own files that is, or null
 * @returns {{ variables: Variable[], ram: [number, number] }} in the order of the code
 */
export function variablesOf(elf, fileOf) {
  const sections = sectionsOf(elf);
  const found = [];
  const seen = new Set();
  for (const unit of unitsOf(elf, sections)) {
    const { entries, textOf, addressOf, files } = unit;
    const origin = (e) => { let now = e; while (now && now[AT.name] === undefined) now = entries.get(now[AT.specification] ?? now[AT.origin]); return now; };
    const functionOf = (e) => { for (let p = e.parent; p; p = p.parent) if (p.tag === TAG.subprogram) return textOf(origin(p)?.[AT.name]); return null; };
    for (const e of entries.values()) {
      if (e.tag !== TAG.variable || e[AT.name] === undefined || e[AT.type] === undefined) continue;
      const file = fileOf(files[e[AT.file]] ?? '');
      if (!file) continue;
      const within = functionOf(e);
      const place = e[AT.location];
      let address = null;
      if (place instanceof Uint8Array) {
        const r = new Bytes(place);
        const what = r.u(1);
        address = what === 0xa1 ? addressOf(r.leb()) : what === 0x03 ? r.u(4) : null;
        if (address !== null && r.at < place.length && r.u(1) === 0x23) address = address === GONE ? GONE : address + r.leb(); // several that share one place
        if (r.at < place.length) address = null;
      }
      const constant = e[AT.constant];
      const known = place instanceof Uint8Array && address !== null && address !== GONE;
      const key = known ? address : `${file}:${e[AT.atLine]}:${textOf(e[AT.name])}`;
      if (seen.has(key)) continue; // a header's, told of by each file that includes it
      // Those of a function without "static" have no place of their own, and are not for here
      const item = { name: textOf(e[AT.name]), within, file, line: e[AT.atLine], mayBeLocal: Boolean(within) && !known };
      const shape = typeOf(e[AT.type], unit);
      if (!shape) Object.assign(item, { type: textOf(entries.get(e[AT.type])?.[AT.name]) ?? '', why: 'kind' });
      else {
        item.type = nameOfArray(shape);
        if (known) Object.assign(item, { address, size: shape.size, shape });
        else if (typeof constant === 'number' || typeof constant === 'bigint') {
          const bytes = new Uint8Array(8);
          new DataView(bytes.buffer).setBigInt64(0, BigInt(constant), true);
          item.always = show(shape, bytes);
        } else item.why = 'left';
      }
      seen.add(key);
      found.push(item);
    }
  }
  const ram = sections.filter((s) => s.flags & 2 && s.address >= 0x20000000 && s.address < 0x40000000);
  return { variables: found, ram: [Math.min(...ram.map((s) => s.address)), Math.max(...ram.map((s) => s.address + s.size))] };
}

/** Where what is in the flash ends */
export const flashEnd = (elf) => Math.max(0, ...sectionsOf(elf).filter((s) => s.flags & 2 && s.kind === 1 && s.address < 0x04000000).map((s) => s.address + s.size));

const MANY = 16; // of an array, so many are shown
const CONTROL = { 0: '\\0', 9: '\\t', 10: '\\n', 13: '\\r', 39: "\\'", 92: '\\\\' };
const quoted = (bytes) => { const end = bytes.indexOf(0); return JSON.stringify(new TextDecoder().decode(end < 0 ? bytes : bytes.subarray(0, end))); };

/** @param {(address: number, size: number) => Uint8Array | null} [there] what is at another place, for those that only say where */
export function show(shape, bytes, there = () => null) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const { kind, size } = shape;
  switch (kind) {
    case 'bool': return v.getUint8(0) ? 'true' : 'false';
    case 'float': case 'int': case 'unsigned': return textOfNumber(shape, numberOf(shape, bytes) ?? NaN);
    case 'char': { const n = v.getUint8(0); return n in CONTROL ? `'${CONTROL[n]}'` : n > 31 && n < 127 ? `'${String.fromCharCode(n)}'` : String(n); }
    case 'enum': { const n = Number(numberOf({ kind: 'unsigned', size }, bytes)); return shape.names.get(n) ?? String(n); }
    case 'pointer': return `0x${v.getUint32(0, true).toString(16).padStart(8, '0')}`;
    case 'text': { const text = there(v.getUint32(0, true), 64); return text ? quoted(text) : `0x${v.getUint32(0, true).toString(16).padStart(8, '0')}`; }
    case 'String': { const n = Math.min(v.getUint32(4, true), 200); const text = n ? there(v.getUint32(0, true), n) : new Uint8Array(); return text ? quoted(text) : '…'; }
    case 'array': {
      if (shape.of.kind === 'char') return quoted(bytes.subarray(0, size));
      const shown = Array.from({ length: Math.min(shape.count, MANY) }, (_, i) => show(shape.of, bytes.subarray(i * shape.of.size, (i + 1) * shape.of.size), there));
      return `{${shown.join(', ')}${shape.count > MANY ? ', …' : ''}}`;
    }
    case 'struct': return `{${shape.members.map((m) => `${m.name}: ${show(m.type, bytes.subarray(m.at, m.at + m.type.size), there)}`).join(', ')}}`;
    default: return '?';
  }
}

/** The other places that show() will ask for */
export function pointsTo(shape, bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (shape.kind === 'text') return [[v.getUint32(0, true), 64]];
  if (shape.kind === 'String') { const n = Math.min(v.getUint32(4, true), 200); return n ? [[v.getUint32(0, true), n]] : []; }
  return [];
}

/** @returns {number | bigint | null} null: it is not a number, or not only one */
export function numberOf({ kind, size }, bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const number = kind === 'float' ? (size === 4 ? v.getFloat32(0, true) : v.getFloat64(0, true))
    : kind === 'int' || kind === 'unsigned' ? { 1: () => (kind === 'int' ? v.getInt8(0) : v.getUint8(0)), 2: () => (kind === 'int' ? v.getInt16(0, true) : v.getUint16(0, true)), 4: () => (kind === 'int' ? v.getInt32(0, true) : v.getUint32(0, true)), 8: () => (kind === 'int' ? v.getBigInt64(0, true) : v.getBigUint64(0, true)) }[size]?.() ?? null : null;
  return Number.isNaN(number) ? null : number;
}
/** As show() writes it */
export const textOfNumber = ({ kind, size }, number) => String(kind === 'float' ? Number(number.toPrecision(size === 4 ? 6 : 10)) : number);

/** For a graph: also of those that are no numbers by themselves, such as a bool @returns {number | null} */
export function levelOf(shape, bytes) {
  const number = numberOf(['bool', 'char', 'enum'].includes(shape.kind) ? { ...shape, kind: 'unsigned' } : shape, bytes);
  return number === null ? null : Number(number);
}
export const hasLevel = ({ kind }) => ['int', 'unsigned', 'float', 'bool', 'char', 'enum'].includes(kind);
/** The level as show() writes it: the name of one of an enum, and so on */
export function textOfLevel(shape, level) {
  if (shape.kind === 'enum') return shape.names.get(level) ?? String(level);
  if (shape.kind === 'bool') return level ? 'true' : 'false';
  if (shape.kind === 'char') return show(shape, Uint8Array.of(level));
  return textOfNumber(shape, level);
}

/**
 * What is in an array or a struct, one by one, down to those that have a level. Each can be read like a variable
 * @param {number} most of them
 * @returns {{ parts: (Variable & { of: Variable })[], more: boolean }} none for a text, which is one thing
 */
export function partsOf(variable, most) {
  const parts = [];
  let more = false;
  const go = (shape, name, address) => {
    if (parts.length >= most) { more = true; return; }
    if (hasLevel(shape)) parts.push({ name, within: variable.within, file: variable.file, line: variable.line, type: shape.name, address, size: shape.size, shape, of: variable });
    else if (shape.kind === 'struct') for (const m of shape.members) go(m.type, m.name ? `${name}.${m.name}` : name, address + m.at);
    else if (shape.kind === 'array' && shape.of.kind !== 'char') for (let i = 0; i < shape.count && !more; i++) go(shape.of, `${name}[${i}]`, address + i * shape.of.size);
  };
  if (['array', 'struct'].includes(variable.shape.kind)) go(variable.shape, variable.name, variable.address);
  return { parts, more };
}
