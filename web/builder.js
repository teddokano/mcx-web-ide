// The build, in a worker so that the page stays responsive: the sketch goes through clang and is
// linked by lld with the core that gcc has built.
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

async function loadPack(board, core) {
  const response = await fetch(new URL(`./sdk/${board}/${core}.pack.gz`, import.meta.url));
  if (!response.ok) throw new Error(`${response.url}: ${response.status}`);
  const plain = response.body.pipeThrough(new DecompressionStream('gzip'));
  const data = new Uint8Array(await new Response(plain).arrayBuffer());
  const id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
  const headLength = new DataView(data.buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + headLength)));
  const tree = {};
  let at = 4 + headLength;
  for (const [path, size] of head.files) {
    const dirs = path.split('/');
    const file = dirs.pop();
    let dir = tree;
    for (const d of dirs) dir = dir[d] ??= {};
    dir[file] = data.subarray(at, at += size);
  }
  return { ...head, id, tree, bundled: bundledLibraries(head) };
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
let sdk = null; // the pack that is unpacked in it

async function startTools() {
  // The number: raised when fetch_toolchain.py changes the file, which browsers keep for a year
  const { createSession, setAssetLoader } = await import(new URL('bundle.js?2', TOOLCHAIN));
  // Its libraries are for the micro:bit's Cortex-M4: 35 MB that need not be fetched. An empty tar
  setAssetLoader((name) => (name === 'llvm-resources.tar' ? new Uint8Array(1024) : undefined));
  const session = createSession();
  await session.writeFile('work/ready', '');
  return session;
}

/** Makes the compiler ready, with this version of the core and no other. */
async function prepare(board, core, times) {
  const since = performance.now();
  tools ??= startTools().then((s) => { times.toolchain = elapsed(since); return s; }, (error) => { tools = null; throw error; });
  const wanted = sdk?.board === board && sdk.core === core ? sdk
    : loadPack(board, core).then((p) => { times.sdk = elapsed(since); return p; });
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

/** The libraries whose headers the compiler has read (its -MD output): the package's, and added ones by folder */
async function librariesRead(session, depFiles) {
  const read = { bundled: new Set(), added: new Set() };
  for (const f of depFiles) {
    const text = decoder.decode(await session.readFile(f));
    for (const m of text.matchAll(/(\/core)?\/libraries\/([^/]+)\//g)) read[m[1] ? 'bundled' : 'added'].add(m[2]);
  }
  return read;
}

// ---- added libraries: compiled here, and what comes of it kept in the browser's storage

const OBJECTS = 1; // to be raised when the way they are compiled changes
let mounted = ''; // the keys of those in the session's /libraries

async function mountLibraries(session, keys) {
  const libraries = await Promise.all(keys.map(async (key) => {
    const library = await get('libraries', key);
    if (!library) throw new Error(`ライブラリがブラウザーに残っていません: ${key}`);
    if (library.precompiled) throw new Error(`${library.name}: コンパイル済みの部品を含むライブラリには対応していません`);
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
 * @param {{ board: string, core: string, name: string, files: Record<string, string>, libraries?: string[] }} sketch
 * the main file is <name>.ino; libraries: the keys of the added ones in the browser's storage
 */
async function build({ board, core, name, files, libraries = [] }) {
  const total = performance.now();
  const times = {};
  const session = await prepare(board, core, times);
  let log = '';
  const output = new TextDecoder();
  const stream = (bytes) => { if (bytes !== null) log += output.decode(bytes, { stream: true }); };

  async function step(label, argv, detail = '') {
    const since = performance.now();
    postMessage({ type: 'step', label, detail });
    const code = await session.run(argv, { stdout: stream, stderr: stream });
    times[label] = (times[label] ?? 0) + elapsed(since);
    return code;
  }

  // A folder made anew each time, so that no file of the last sketch is found
  const dir = `work/${name}`;
  await session.remove(dir);
  await session.remove('objects');
  const main = `${name}.ino`;
  const inos = Object.keys(files).filter((f) => f.endsWith('.ino') && f !== main).sort();
  const cppText = inoToCpp([main, ...inos].map((f) => [f, files[f]]));
  await session.writeFile(`${dir}/${main}.cpp`, cppText);
  for (const [f, text] of Object.entries(files)) await session.writeFile(`${dir}/${f}`, text);
  const sources = [`${main}.cpp`, ...Object.keys(files).filter((f) => /\.(cpp|c)$/.test(f)).sort()];

  const result = { type: 'done', step: 'compile', code: 0, files: {}, times, libraries: [] };
  const elf = `${dir}/${main}.elf`;
  const visible = choose(await mountLibraries(session, libraries), sdk.bundled);
  const folders = visible.added.flatMap((l) => l.flags);
  const absent = new Set(sdk.bundled.filter((l) => !visible.bundled.includes(l)).map((l) => l.flag));
  const cxx = [...sdk.cxxflags.filter((f) => !absent.has(f)), ...folders];
  const c = cFlags(cxx);
  const compile = (label, from, to, extra = [], detail = '') => {
    const isC = /\.(c|S)$/.test(from);
    return step(label, [isC ? 'clang' : 'clang++', ...extra, ...(isC ? c : cxx), '-MD', '-MF', `${to}.d`, '-o', `${to}.o`, from], detail);
  };

  for (const f of sources) {
    result.code = await compile('compile', `/${dir}/${f}`, `/${dir}/${f}`);
    if (result.code !== 0) break;
  }

  // The libraries that the sketch reads, then those that these read, and so on
  const objects = sources.map((f) => `/${dir}/${f}.o`);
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

  /** From the storage, unless it was compiled with another core or another library */
  async function buildLibrary(library) {
    const key = `${library.key}|${sdk.id}|${OBJECTS}`;
    const kept = await get('objects', key);
    const here = (list, names) => list.every((n) => names.includes(n));
    if (kept && here(kept.added, visible.added.map((l) => l.key)) && here(kept.bundled, visible.bundled.map((l) => l.name))) return kept;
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
    result.code = await step('link', ['ld.lld', '-o', `/${elf}`, ...sdk.ldflags.flatMap((f) => (f === '{objects}' ? objects : f))]);
  }
  result.hidden = visible.hidden.map((l) => l.name);
  if (result.code === 0) {
    result.step = 'size';
    result.code = await step('size', ['size', '-A', `/${elf}`]);
  }
  if (result.code === 0) {
    result.files[`${main}.elf`] = await session.readFile(elf);
    result.files[`${main}.bin`] = flashImage(result.files[`${main}.elf`]);
  }
  times.total = elapsed(total);
  result.log = log.replaceAll(`/${dir}/`, '').replaceAll('/libraries/', 'libraries/');
  return result;
}

// One after another: the files of a build must stay until it ends
let last = Promise.resolve();
self.onmessage = ({ data }) => {
  last = last.then(() => build(data)).catch((error) => (
    { type: 'done', step: 'crash', code: -1, log: String(error?.stack ?? error), files: {}, times: {}, libraries: [] }
  )).then((result) => postMessage(result));
};
