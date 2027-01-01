// Reads a .zip: the files in its central directory, stored or deflated.
import { say } from './lang.js';

const LIMIT = 200 << 20; // unpacked, so that a broken or hostile archive cannot fill the memory

async function inflate(bytes, size) {
  const out = new Uint8Array(size);
  let at = 0;
  for await (const chunk of new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))) {
    if (at + chunk.length > size) throw new Error(say('zip.size'));
    out.set(chunk, at);
    at += chunk.length;
  }
  if (at !== size) throw new Error(say('zip.size'));
  return out;
}

/**
 * @param {Uint8Array} zip @param {(path: string) => boolean} wanted
 * @returns {Promise<Map<string, Uint8Array>>}
 */
export async function unzip(zip, wanted = () => true) {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let end = zip.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error(say('zip.notOne'));
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  if (count === 0xffff || at === 0xffffffff) throw new Error(say('zip.zip64'));
  const files = new Map();
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error(say('zip.broken'));
    const [flags, method] = [view.getUint16(at + 8, true), view.getUint16(at + 10, true)];
    const [packed, size] = [view.getUint32(at + 20, true), view.getUint32(at + 24, true)];
    const [nameLength, extra, comment] = [28, 30, 32].map((o) => view.getUint16(at + o, true));
    const local = view.getUint32(at + 42, true);
    const path = new TextDecoder().decode(zip.subarray(at + 46, at + 46 + nameLength)).replaceAll('\\', '/');
    at += 46 + nameLength + extra + comment;
    if (path.endsWith('/') || !wanted(path)) continue;
    if (path.startsWith('/') || path.split('/').includes('..')) throw new Error(say('zip.path', { path }));
    if (flags & 1) throw new Error(say('zip.encrypted'));
    if ((total += size) > LIMIT) throw new Error(say('zip.large'));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = zip.subarray(start, start + packed);
    if (method === 8) files.set(path, await inflate(data, size));
    else if (method === 0) files.set(path, data.slice());
    else throw new Error(say('zip.method', { method, path }));
  }
  return files;
}
