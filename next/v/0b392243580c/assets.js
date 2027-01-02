// The large files: the compiler and the packs of the core. On the published site they are kept in
// the browser under their hash, so that each is downloaded once, however often the site changes.
import { ASSETS } from './config.js';
import { Told, say } from './lang.js';

const CACHE = 'mcx-web-ide'; // other pages of the same host may have theirs
const TYPES = { wasm: 'application/wasm' };

const address = (hash) => new URL(`/kept/${hash}`, import.meta.url).href; // nothing is there: only a name in the cache

/** The whole answer; onProgress(done, total): bytes, total null when it is not known */
async function download(url, size, onProgress) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const parts = [];
  let done = 0;
  for await (const part of response.body) {
    parts.push(part);
    done += part.length;
    onProgress?.(done, size);
  }
  if (size !== null && done !== size) throw new Told(say('load.cut', { url, done, size }));
  return new Blob(parts);
}

async function forget(cache) {
  const wanted = new Set(Object.values(ASSETS).map((a) => address(a.hash)));
  for (const request of await cache.keys()) if (!wanted.has(request.url)) await cache.delete(request);
}

/** Whether those files are here already, so that nothing is downloaded for them. From this computer they are @param {(path: string) => boolean} which */
export async function isKept(which) {
  if (!ASSETS) return ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const cache = await caches.open(CACHE).catch(() => null);
  const all = Object.entries(ASSETS).filter(([path]) => which(path));
  return Boolean(cache) && all.length > 0 && (await Promise.all(all.map(([, { hash }]) => cache.match(address(hash))))).every(Boolean);
}

/** @param {string} path from this folder @returns {Promise<Response>} */
export async function load(path, onProgress) {
  const headers = { 'content-type': TYPES[path.split('.').pop()] ?? 'application/octet-stream' };
  const asset = ASSETS?.[path];
  if (!asset) return new Response(await download(new URL(path, import.meta.url), null, onProgress), { headers });
  const cache = await caches.open(CACHE).catch(() => null); // not in every private window
  let data = await (await cache?.match(address(asset.hash)))?.blob();
  if (data?.size !== asset.size) {
    data = await download(new URL(asset.file, import.meta.url), asset.size, onProgress);
    // No room: it is downloaded again next time
    await cache?.put(address(asset.hash), new Response(data)).then(() => forget(cache)).catch(() => {});
  }
  return new Response(asset.packed ? data.stream().pipeThrough(new DecompressionStream('gzip')) : data, { headers });
}
