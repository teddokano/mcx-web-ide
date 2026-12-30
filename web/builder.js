// The build, in a worker so that the page stays responsive: the sketch goes through clang and is
// linked by lld with the core that gcc has built.
import { inoToCpp } from './sketch.js';

const TOOLCHAIN = new URL('./toolchain/', import.meta.url);
const decoder = new TextDecoder();
const elapsed = (since) => Math.round(performance.now() - since);

async function loadPack(board) {
  const response = await fetch(new URL(`./sdk/${board}.pack.gz`, import.meta.url));
  if (!response.ok) throw new Error(`${response.url}: ${response.status}`);
  const plain = response.body.pipeThrough(new DecompressionStream('gzip'));
  const data = new Uint8Array(await new Response(plain).arrayBuffer());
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
  return { ...head, tree };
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

let ready = null;

async function prepare(board) {
  const times = {};
  let since = performance.now();
  const { createSession, setAssetLoader } = await import(new URL('bundle.js', TOOLCHAIN));
  // Its libraries are for the micro:bit's Cortex-M4: 35 MB that need not be fetched. An empty tar
  setAssetLoader((name) => (name === 'llvm-resources.tar' ? new Uint8Array(1024) : undefined));
  const session = createSession();
  const pack = loadPack(board).then((p) => { times.sdk = elapsed(since); return p; });
  const tools = session.writeFile('work/ready', '').then(() => { times.toolchain = elapsed(since); });
  const [sdk] = await Promise.all([pack, tools]);
  since = performance.now();
  await session.writeTree(sdk.tree);
  delete sdk.tree;
  times.unpack = elapsed(since);
  return { session, sdk, times };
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

/** The libraries whose headers the compiler has read (its -MD output), and those they need */
async function usedLibraries(session, sdk, depFiles) {
  const used = new Set();
  const add = (lib) => {
    if (used.has(lib)) return;
    used.add(lib);
    sdk.libraries[lib].depends.forEach(add);
  };
  for (const f of depFiles) {
    const text = decoder.decode(await session.readFile(f));
    for (const m of text.matchAll(/\/core\/libraries\/([^/]+)\/src\//g)) add(m[1]);
  }
  return [...used].sort();
}

/** @param {{ board: string, name: string, files: Record<string, string> }} sketch the main file is <name>.ino */
async function build({ board, name, files }) {
  const total = performance.now();
  const first = ready === null;
  ready ??= prepare(board).catch((error) => { ready = null; throw error; });
  const { session, sdk, times: loadTimes } = await ready;
  const times = first ? { ...loadTimes } : {};
  let log = '';
  const output = new TextDecoder();
  const stream = (bytes) => { if (bytes !== null) log += output.decode(bytes, { stream: true }); };

  async function step(label, argv) {
    const since = performance.now();
    postMessage({ type: 'step', label });
    const code = await session.run(argv, { stdout: stream, stderr: stream });
    times[label] = (times[label] ?? 0) + elapsed(since);
    return code;
  }

  // A folder made anew each time, so that no file of the last sketch is found
  const dir = `work/${name}`;
  await session.remove(dir);
  const main = `${name}.ino`;
  const inos = Object.keys(files).filter((f) => f.endsWith('.ino') && f !== main).sort();
  const cppText = inoToCpp([main, ...inos].map((f) => [f, files[f]]));
  await session.writeFile(`${dir}/${main}.cpp`, cppText);
  for (const [f, text] of Object.entries(files)) await session.writeFile(`${dir}/${f}`, text);
  const sources = [`${main}.cpp`, ...Object.keys(files).filter((f) => /\.(cpp|c)$/.test(f)).sort()];

  const result = { type: 'done', step: 'compile', code: 0, files: {}, times, libraries: [] };
  const elf = `${dir}/${main}.elf`;
  for (const f of sources) {
    const c = f.endsWith('.c');
    result.code = await step('compile', [c ? 'clang' : 'clang++',
      ...(c ? cFlags(sdk.cxxflags) : sdk.cxxflags),
      '-MD', '-MF', `/${dir}/${f}.d`, '-o', `/${dir}/${f}.o`, `/${dir}/${f}`]);
    if (result.code !== 0) break;
  }
  if (result.code === 0) {
    result.step = 'link';
    result.libraries = await usedLibraries(session, sdk, sources.map((f) => `${dir}/${f}.d`));
    const objects = [...sources.map((f) => `/${dir}/${f}.o`), ...result.libraries.flatMap((l) => sdk.libraries[l].objects)];
    result.code = await step('link', ['ld.lld', '-o', `/${elf}`, ...sdk.ldflags.flatMap((f) => (f === '{objects}' ? objects : f))]);
  }
  if (result.code === 0) {
    result.step = 'size';
    result.code = await step('size', ['size', '-A', `/${elf}`]);
  }
  if (result.code === 0) {
    result.files[`${main}.elf`] = await session.readFile(elf);
    result.files[`${main}.bin`] = flashImage(result.files[`${main}.elf`]);
  }
  times.total = elapsed(total);
  result.log = log.replaceAll(`/${dir}/`, '');
  return result;
}

self.onmessage = async ({ data }) => {
  try {
    postMessage(await build(data));
  } catch (error) {
    postMessage({ type: 'done', step: 'crash', code: -1, log: String(error?.stack ?? error), files: {}, times: {}, libraries: [] });
  }
};
