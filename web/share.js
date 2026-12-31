// A sketch in a link: compressed, after the #, which browsers do not send to the server
import { BOARDS, USUAL_BOARD } from './boards.js';
import { READABLE } from './kinds.js';
import { folderOf } from './library.js';
import { say } from './lang.js';
import { home } from './release.js';

const MARK = '#sketch=';
const LIMIT = 2 << 20; // bytes of a sketch, unpacked

const through = (bytes, stream) => new Response(new Blob([bytes]).stream().pipeThrough(stream));

/** @returns {Promise<string>} the page's address with the sketch in it. Libraries from a .zip cannot go along */
export async function linkTo({ name, files, board = USUAL_BOARD, core, options, libraries }) {
  const listed = libraries.filter((l) => !l.dir || l.github).map(({ name, version, dependency, github }) => ({ name, version, dependency, github }));
  const text = JSON.stringify({ name, files, ...(board === USUAL_BOARD ? {} : { board }), core, options, libraries: listed });
  const packed = await through(new TextEncoder().encode(text), new CompressionStream('deflate-raw')).bytes();
  let binary = '';
  for (const byte of packed) binary += String.fromCharCode(byte);
  return `${home()}${MARK}${btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}`;
}

async function unpack(packed) {
  const reader = through(packed, new DecompressionStream('deflate-raw')).body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '';
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.length;
    if (size > LIMIT) { reader.cancel(); throw new Error(say('link.large')); }
    text += decoder.decode(value, { stream: true });
  }
}

const isText = (v, limit = 200) => typeof v === 'string' && v.length > 0 && v.length <= limit;
/** <owner>/<repository>/<path>@<commit>, as library-worker.js has it */
export const isPlace = (v) => isText(v, 400) && /^[\w-]+\/[\w.-]+(\/[^\\\x00-\x1f]+)?@[0-9a-f]{40}$/.test(v) && !v.split(/[/@]/).includes('..');
const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Whatever somebody has put in a link: only what a sketch can be is taken from it */
function checked({ name, files, board = USUAL_BOARD, core = null, options = {}, libraries = [] }) {
  if (!isText(name) || !READABLE.test(`${name}.ino`) || !isPlain(files)) throw new Error(say('link.notOne'));
  const main = `${name}.ino`;
  const kept = Object.entries(files).filter(([f, text]) => READABLE.test(f) && typeof text === 'string');
  if (kept.length !== Object.keys(files).length || !kept.some(([f]) => f === main)) throw new Error(say('link.notOne'));
  if (!isText(board) || !Object.hasOwn(BOARDS, board)) throw new Error(say('link.board'));
  if (core !== null && !(isText(core) && /^\d+\.\d+\.\d+[\w.+-]*$/.test(core))) throw new Error(say('link.core'));
  if (!isPlain(options) || !Object.entries(options).every(([k, v]) => /^\w+$/.test(k) && isText(v) && /^\w+$/.test(v))) throw new Error(say('link.options'));
  if (!Array.isArray(libraries) || !libraries.every((l) => isPlain(l) && isText(l.name) && isText(l.version) && !/[\r\n():"'#]/.test(l.name + l.version) && (l.github === undefined || isPlace(l.github)))) throw new Error(say('link.libraries'));
  return {
    name, files: Object.fromEntries(kept), board, core, options: { ...options },
    libraries: libraries.map(({ name: n, version, dependency, github }) => ({
      name: n, version, key: `${n}@${version}${github ? `#${github.split('@').at(-1)}` : ''}`,
      ...(dependency ? { dependency: true } : {}), ...(github ? { dir: `libraries/${folderOf(n)}`, github } : {}),
    })),
  };
}

/** @returns {Promise<object | null>} the sketch in the page's address, or null when there is none */
export async function sketchInLink() {
  if (!location.hash.startsWith(MARK)) return null;
  const code = location.hash.slice(MARK.length);
  history.replaceState(null, '', location.pathname + location.search); // else a reload would bring it back
  try {
    const binary = atob(code.replaceAll('-', '+').replaceAll('_', '/'));
    return checked(JSON.parse(await unpack(Uint8Array.from(binary, (c) => c.charCodeAt(0)))));
  } catch (error) {
    throw new Error(say('link.unreadable', { error: error.message }));
  }
}
