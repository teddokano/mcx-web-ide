// The build, in a worker so that the page stays responsive: the sketch goes through clang and is
// linked by lld with the core that gcc has built. While it goes on, it sends what it does and what the tools
// say ({ type: 'said', text }); all of that is in the result too.
import { load } from './assets.js';
import { isSource } from './kinds.js';
import { Told, list, say, speak } from './lang.js';
import { folderOf, priority } from './library.js';
import { get, put } from './library-store.js';
import { inoToCpp } from './sketch.js';

const TOOLCHAIN = new URL('./toolchain/', import.meta.url);
const decoder = new TextDecoder();
const elapsed = (since) => Math.round(performance.now() - since);

/** The package's own libraries, each with its folder of headers and those at the top of it */
function bundledLibraries({ libraries, cxxflags, files }) {
  return Object.keys(libraries).map((name) => {
    const flag = cxxflags.find((f) => new RegExp(`^-I/core/libraries/${name}(/src)?$`).test(f));
    const dir = `${flag.slice(3)}/`;
    const headers = files.map(([f]) => f).filter((f) => f.startsWith(dir) && !f.slice(dir.length).includes('/')).map((f) => f.slice(dir.length));
    return { name, flag, headers, architectures: ['mcx'], bundled: true };
  });
}

const downloads = new Map(); // of this build: path -> [bytes so far, in all]

function download(path) {
  return load(path, (done, total) => {
    downloads.set(path, [done, total]);
    const all = [...downloads.values()];
    postMessage({ type: 'download', done: all.reduce((n, d) => n + d[0], 0), total: all.every((d) => d[1]) ? all.reduce((n, d) => n + d[1], 0) : null });
  });
}

async function readPack(path) {
  const response = await download(`sdk/${path}.pack.gz`);
  const plain = response.body.pipeThrough(new DecompressionStream('gzip'));
  const data = new Uint8Array(await new Response(plain).arrayBuffer());
  const id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
  const headLength = new DataView(data.buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + headLength)));
  let at = 4 + headLength;
  return { ...head, id, contents: head.files.map(([path, size]) => [path, data.subarray(at, at += size)]) };
}

/** The choices of the board's menus by which its packs are named; one left out is the default */
const variant = (defaults, options) => Object.entries(defaults).map(([menu, value]) => options[menu] ?? value).join('-');

async function loadPack(board, core, options) {
  let pack = await readPack(`${board}/${core}`);
  const { files } = pack;
  const chosen = variant(pack.options, options);
  if (chosen !== variant(pack.options, {})) {
    const other = await readPack(`${board}/${core}/${chosen}`); // what differs from the default
    pack = { ...pack, ...other, id: `${pack.id}-${other.id}`, contents: [...pack.contents, ...other.contents] };
  }
  const tree = {};
  for (const [path, data] of pack.contents) {
    const dirs = path.split('/');
    const file = dirs.pop();
    let dir = tree;
    for (const d of dirs) dir = dir[d] ??= {};
    dir[file] = data;
  }
  delete pack.contents;
  return { ...pack, asked: JSON.stringify([board, core, options]), tree, bundled: bundledLibraries({ ...pack, files }) };
}

/** The compiler's arguments for a .c file: without C++'s own, and without its stdlib.h, math.h and so on */
function cFlags(cxxflags) {
  const out = [];
  for (let i = 0; i < cxxflags.length; i++) {
    const a = cxxflags[i];
    if (a === '-isystem' && cxxflags[i + 1].includes('/c++/')) i++;
    else if (!/^-(std=|fno-rtti|fno-exceptions|fno-threadsafe-statics|nostdinc\+\+)/.test(a)) out.push(a);
  }
  return out;
}

let tools = null; // the compiler's session, once started
let versions = []; // of clang and lld, as they say it
let sdk = null; // the pack that is unpacked in it

async function startTools() {
  // The number: raised when fetch_toolchain.py changes the file, which browsers keep for a year
  const { createSession, setAssetLoader } = await import(new URL('bundle.js?3', TOOLCHAIN));
  // Its libraries are for the micro:bit's Cortex-M4: 35 MB that need not be fetched. An empty tar
  setAssetLoader((name) => (name === 'llvm-resources.tar' ? new Uint8Array(1024) : download(`toolchain/${name}`)));
  const session = createSession();
  await session.writeFile('work/ready', '');
  let text = '';
  const stdout = (bytes) => { if (bytes !== null) text += decoder.decode(bytes); };
  for (const tool of ['clang', 'ld.lld']) await session.run([tool, '--version'], { stdout, stderr() {} });
  versions = (text.match(/^(clang version|LLD) [\d.]+/gm) ?? []).map((v) => v.replace('version ', ''));
  return session;
}

/** Makes the compiler ready, with this version of the core and these options, and no other. */
async function prepare(board, core, options, times) {
  const since = performance.now();
  tools ??= startTools().then((s) => { times.toolchain = elapsed(since); return s; }, (error) => { tools = null; throw error; });
  const wanted = sdk?.asked === JSON.stringify([board, core, options]) ? sdk
    : loadPack(board, core, options).then((p) => { times.sdk = elapsed(since); return p; });
  const [session, pack] = await Promise.all([tools, wanted]);
  if (pack.tree) {
    const start = performance.now();
    sdk = null;
    // The folders of the last pack: a header that this version does not have must not be found
    for (const dir of ['core', 'prebuilt', 'gcc', 'clang']) await session.remove(dir);
    await session.writeTree(pack.tree);
    delete pack.tree;
    sdk = pack;
    times.unpack = elapsed(start);
  }
  return session;
}

// What `objcopy -O binary` makes: the loaded segments, at their addresses in flash. The package's
// objcopy cannot write its output file ("Function not implemented")
function flashImage(elf) {
  const view = new DataView(elf.buffer, elf.byteOffset, elf.byteLength);
  const u32 = (at) => view.getUint32(at, true);
  const segments = [];
  for (let i = 0; i < view.getUint16(44, true); i++) {
    const at = u32(28) + i * view.getUint16(42, true);
    const [type, offset, , address, size] = [0, 4, 8, 12, 16].map((o) => u32(at + o));
    if (type === 1 && size > 0) segments.push({ offset, address, size });
  }
  const base = Math.min(...segments.map((s) => s.address));
  const image = new Uint8Array(Math.max(...segments.map((s) => s.address + s.size)) - base);
  for (const s of segments) image.set(elf.subarray(s.offset, s.offset + s.size), s.address - base);
  return image;
}

/** How much of the board's flash and RAM is taken, counted from `size -A` as arduino-cli does */
function usage(table, limits) {
  return Object.fromEntries(Object.entries(limits).map(([kind, { size, sections }]) => {
    const used = [...table.matchAll(new RegExp(sections, 'gm'))].reduce((sum, m) => sum + Number(m[1]), 0);
    return [kind, { used, size }];
  }));
}

/** The libraries whose headers the compiler has read (its -MD output): the package's, and added ones by folder */
async function librariesRead(session, depFiles) {
  const read = { bundled: new Set(), added: new Set() };
  for (const f of depFiles) {
    const text = decoder.decode(await session.readFile(f));
    for (const m of text.matchAll(/(?<!\S)(\/core)?\/libraries\/([^/]+)\//g)) read[m[1] ? 'bundled' : 'added'].add(m[2]);
  }
  return read;
}

// ---- added libraries: compiled here, and what comes of it kept in the browser's storage

const OBJECTS = 1; // to be raised when the way they are compiled changes
let mounted = ''; // the keys of those in the session's /libraries

async function mountLibraries(session, keys) {
  const libraries = await Promise.all(keys.map(async (key) => {
    const library = await get('libraries', key);
    if (!library) throw new Told(say('library.gone', { name: key }));
    if (library.precompiled) throw new Told(say('library.precompiled', { name: library.name }));
    const folder = folderOf(library.name);
    const include = `/libraries/${folder}${library.include && `/${library.include}`}`;
    const flags = [`-I${include}`, ...(library.include ? [] : [`-I${include}/utility`])];
    return { ...library, key, folder, flags };
  }));
  if (mounted !== keys.join('\n')) {
    mounted = '';
    await session.remove('libraries');
    for (const { folder, files } of libraries)
      for (const [path, data] of Object.entries(files)) await session.writeFile(`libraries/${folder}/${path}`, data);
    mounted = keys.join('\n');
  }
  return libraries;
}

/** A command as one would type it */
const typed = (argv) => argv.map((a) => (/^[\w@%+=:,./-]+$/.test(a) ? a : `'${a.replaceAll("'", "'\\''")}'`)).join(' ');

/** src/../a.h is a.h */
function direct(path) {
  let old;
  do { old = path; path = path.replace(/(^|\/)\.\//, '$1').replace(/(^|\/)(?!\.\.\/)[^/]+\/\.\.\//, '$1'); } while (path !== old);
  return path;
}

/**
 * Which libraries can be seen. The compiler searches all their folders at once, so where an added
 * one and one of the package have the same header, only the one that arduino-cli would take stays.
 */
function choose(added, bundled) {
  const out = new Set();
  for (const a of added) {
    for (const b of bundled) {
      const header = a.headers.find((h) => b.headers.includes(h));
      if (header) out.add(priority(b, header) > priority(a, header) ? a : b);
    }
  }
  const rank = (l) => Math.max(0, ...l.headers.map((h) => priority(l, h)));
  return {
    added: added.filter((l) => !out.has(l)).sort((a, b) => rank(b) - rank(a)),
    bundled: bundled.filter((l) => !out.has(l)),
    hidden: added.filter((l) => out.has(l)),
  };
}

/**
 * @param {{ board: string, core: string, options?: Record<string, string>, name: string, files: Record<string, string>, libraries?: string[] }} sketch
 * the main file is <name>.ino; options: of the board's menus, those that are not the default; libraries: the keys of the added ones in the browser's storage
 */
async function build({ board, core, options = {}, name, files, libraries = [] }) {
  const total = performance.now();
  const times = {};
  downloads.clear();
  const session = await prepare(board, core, options, times);
  // A folder made anew each time, so that no file of the last sketch is found
  const dir = `work/${name}`;
  let log = ''; // what the tools say: nothing but the sizes, when all is well
  let said = ''; // that and what is being done, for those who want to see it
  const tell = (text) => { said += text; postMessage({ type: 'said', text }); };
  const tidy = (text) => text.replaceAll(`/${dir}/`, '').replace(/(?<![^\s"'(=])(\/core)?\/libraries\//g, (all, core) => (core ? all : 'libraries/'))
    .replace(/^((?:In file included from |\s+from )?)([^:\n]+)(?=:\d+)/gm, (_, before, path) => before + direct(path));

  async function step(label, argv, { detail = '', of = '' } = {}) {
    const since = performance.now();
    postMessage({ type: 'step', label, detail });
    tell(`${tidy(of && `${of}\n`)}${typed(argv).replaceAll(`/${dir}/`, '')}\n`);
    let text = '';
    const output = new TextDecoder();
    const stream = (bytes) => { if (bytes !== null) text += output.decode(bytes, { stream: true }); };
    const code = await session.run(argv, { stdout: stream, stderr: stream });
    log += text;
    if (text) tell(`${tidy(text).trimEnd()}\n`);
    times[label] = (times[label] ?? 0) + elapsed(since);
    return code;
  }

  await session.remove(dir);
  await session.remove('objects');
  const main = `${name}.ino`;
  const inos = Object.keys(files).filter((f) => f.endsWith('.ino') && f !== main).sort();
  const cppText = inoToCpp([main, ...inos].map((f) => [f, files[f]]));
  await session.writeFile(`${dir}/${main}.cpp`, cppText);
  for (const [f, text] of Object.entries(files)) await session.writeFile(`${dir}/${f}`, text);
  const sources = [`${main}.cpp`, ...Object.keys(files).filter(isSource).sort()];

  const result = { type: 'done', step: 'compile', code: 0, files: {}, times, libraries: [] };
  const elf = `${dir}/${main}.elf`;
  const visible = choose(await mountLibraries(session, libraries), sdk.bundled);
  const folders = visible.added.flatMap((l) => l.flags);
  const absent = new Set(sdk.bundled.filter((l) => !visible.bundled.includes(l)).map((l) => l.flag));
  const cxx = [...sdk.cxxflags.filter((f) => !absent.has(f)), ...folders];
  const c = cFlags(cxx);
  const compile = (label, from, to, extra = [], detail = '') => {
    const isC = /\.(c|S)$/.test(from);
    // For the sketch, which address is of which line, and its variables: see where(), and variables.js. It changes nothing of what is written to the board
    return step(label, [isC ? 'clang' : 'clang++', ...(label === 'compile' ? ['-g'] : []), ...extra, ...(isC ? c : cxx), '-MD', '-MF', `${to}.d`, '-o', `${to}.o`, from], { detail, of: from });
  };

  const menus = Object.entries(sdk.options).map(([menu, value]) => `${menu}=${options[menu] ?? value}`).join(',');
  tell(`FQBN: nxp:mcx:${board}${menus && `:${menus}`}\n${say('builder.begin', { core, gcc: sdk.gcc, tools: list(versions) })}\n`);
  for (const f of sources) {
    result.code = await compile('compile', `/${dir}/${f}`, `/${dir}/${f}`);
    if (result.code !== 0) break;
  }

  // As arduino-cli links them: in the order of their names, and those in src after the others
  const inSrc = (f) => Number(f.startsWith('src/'));
  const objects = sources.map((f) => `${f}.o`).sort((a, b) => inSrc(a) - inSrc(b) || (a < b ? -1 : 1)).map((f) => `/${dir}/${f}`);

  // The libraries that the sketch reads, then those that these read, and so on
  const used = { bundled: new Set(), added: new Set() };
  if (result.code === 0) {
    const waiting = [];
    const need = ({ bundled, added }) => {
      for (const l of bundled) {
        if (used.bundled.has(l)) continue;
        used.bundled.add(l);
        need({ bundled: sdk.libraries[l].depends, added: [] });
      }
      for (const folder of added) {
        const library = visible.added.find((l) => l.folder === folder);
        if (!used.added.has(library)) { used.added.add(library); waiting.push(library); }
      }
    };
    need(await librariesRead(session, sources.map((f) => `${dir}/${f}.d`)));
    for (const library of waiting) {
      tell(`\n${say('builder.library', { name: library.name, version: library.version })}\n`);
      const built = await buildLibrary(library);
      if (!built) { result.step = 'library'; result.code = 1; break; }
      const files = [];
      for (const [f, data] of Object.entries(built.objects)) {
        await session.writeFile(`objects/${library.folder}/${f}.o`, data);
        files.push(`/objects/${library.folder}/${f}.o`);
      }
      objects.push(...(library.archive ? ['--start-lib', ...files, '--end-lib'] : files));
      need({ bundled: built.bundled, added: built.added.map((k) => visible.added.find((l) => l.key === k).folder) });
    }
  }

  /** There is no room left in the flash or the RAM */
  function complain(kind, key, values) {
    result.full = kind;
    const text = say(key, { place: kind === 'flash' ? say('output.flash') : 'RAM', ...values });
    log = `${text}\n${log}`;
    tell(`${text}\n`);
  }

  /** From the storage, unless it was compiled with another core or another library */
  async function buildLibrary(library) {
    const key = `${library.key}|${sdk.id}|${OBJECTS}`;
    const kept = await get('objects', key);
    const here = (list, names) => list.every((n) => names.includes(n));
    if (kept && here(kept.added, visible.added.map((l) => l.key)) && here(kept.bundled, visible.bundled.map((l) => l.name))) {
      tell(`${say('builder.before')}\n`);
      return kept;
    }
    const built = { objects: {}, bundled: [], added: [] };
    const read = { bundled: new Set(), added: new Set() };
    for (const [i, f] of library.sources.entries()) {
      const to = `/objects/${library.folder}/${f}`;
      // -w: its warnings are for its author. Its own folder first: another may have a header of the same name
      if (await compile('library', `/libraries/${library.folder}/${f}`, to, ['-w', ...library.flags], `${library.name} ${i + 1}/${library.sources.length}`) !== 0) return null;
      built.objects[f] = await session.readFile(`${to.slice(1)}.o`);
      const from = await librariesRead(session, [`${to.slice(1)}.d`]);
      from.bundled.forEach((l) => read.bundled.add(l));
      from.added.forEach((l) => read.added.add(l));
    }
    built.bundled = [...read.bundled];
    built.added = visible.added.filter((l) => read.added.has(l.folder)).map((l) => l.key);
    await put('objects', key, built).catch(() => {}); // no room: it is compiled again next time
    return built;
  }

  if (result.code === 0) {
    result.step = 'link';
    result.libraries = [...[...used.added].map((l) => `${l.name} ${l.version}`), ...used.bundled].sort();
    objects.push(...[...used.bundled].sort().flatMap((l) => sdk.libraries[l].objects));
    tell(`${used.bundled.size ? `\n${say('builder.bundled', { names: list([...used.bundled].sort()) })}\n` : ''}\n${say('builder.linking')}\n`);
    // Without --print-memory-usage: it counts up to the stack at the end of the RAM, 92% for any sketch
    // The functions that it leaves out keep their lines, as if they were at address 0 and on: where() would find those
    // for the core's own code. This puts them out of the way, and changes nothing of what is written to the board
    result.code = await step('link', ['ld.lld', '-z', 'dead-reloc-in-nonalloc=.debug_*=0xffffffff', '-o', `/${elf}`, ...sdk.ldflags.flatMap((f) => (f === '{objects}' ? objects : f))]);
    const [, region, over] = /will not fit in region '(\w+)': overflowed by (\d+) bytes/.exec(log) ?? [];
    if (region) complain(/FLASH/i.test(region) ? 'flash' : 'ram', 'builder.over', { bytes: over });
  }
  result.hidden = visible.hidden.map((l) => l.name);
  if (result.code === 0) {
    result.step = 'size';
    tell(`\n${say('builder.sizes')}\n`);
    const before = log.length;
    result.code = await step('size', ['size', '-A', `/${elf}`]);
    result.usage = usage(log.slice(before), sdk.limits);
    for (const [kind, { used, size }] of Object.entries(result.usage)) {
      if (used <= size) continue;
      complain(kind, 'builder.large', { used, size });
      result.code = 1;
    }
  }
  if (result.code === 0) {
    result.files[`${main}.elf`] = await session.readFile(elf);
    result.files[`${main}.bin`] = flashImage(result.files[`${main}.elf`]);
  }
  times.total = elapsed(total);
  result.log = tidy(log);
  result.said = said;
  return result;
}

/**
 * Which place in the program an address is of
 * @param {{ elf: Uint8Array, address: number }} question
 * @returns {Promise<{ name: string, file: string | null, line: number }[]>} the function, and then those that it has been put into by the compiler;
 * file: as in the sketch, null for the core and the libraries
 */
async function where({ elf, address }) {
  tools ??= startTools().catch((error) => { tools = null; throw error; });
  const session = await tools;
  await session.writeFile('work/where.elf', elf);
  let text = '';
  const stream = (bytes) => { if (bytes !== null) text += decoder.decode(bytes); };
  await session.run(['addr2line', '-e', '/work/where.elf', '-f', '-C', '-i', `0x${(address & ~1).toString(16)}`], { stdout: stream, stderr() {} });
  const lines = text.trim().split('\n');
  return lines.flatMap((name, i) => {
    if (i % 2) return [];
    const [, path, line] = /^(.*):(\d+)/.exec(lines[i + 1] ?? '') ?? [];
    return [{ name, file: path && Number(line) ? direct(path).replace(/^\/(?:work\/[^/]+\/)?/, '') : null, line: Number(line) || 0 }];
  });
}

// One after another: the files of a build must stay until it ends
let last = Promise.resolve();
self.onmessage = ({ data }) => {
  if (data.where) {
    last = last.then(() => where(data.where)).catch(() => []).then((places) => postMessage({ type: 'where', places }));
    return;
  }
  last = last.then(() => speak(data.tongue ?? { language: 'ja', usual: false })).then(() => build(data)).catch((error) => (
    { type: 'done', step: 'crash', code: -1, log: String(error?.stack ?? error), says: error instanceof Told ? error.message : null, files: {}, times: {}, libraries: [] }
  )).then((result) => postMessage(result));
};
