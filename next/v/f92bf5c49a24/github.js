// Reads what is public on GitHub: the files of a repository, and gists. Nobody has to sign in for it; without it GitHub
// answers 60 questions in an hour for all who share a connection, so there are as few as possible: one for the
// list of a repository's files, which come from another server. notes/GITHUB.md
import { READABLE } from './kinds.js';
import { say } from './lang.js';
import { PROJECT } from './project.js';
import { signOut, signedIn } from './signin.js';

const API = 'https://api.github.com';
const FILES = 'https://raw.githubusercontent.com';
const AT_ONCE = 60; // files

const encoded = (path) => path.split('/').map(encodeURIComponent).join('/');
const decoded = (path) => { try { return decodeURIComponent(path); } catch { return path; } };
const folderOf = (path) => path.slice(0, Math.max(0, path.lastIndexOf('/')));
const last = (path) => path.split('/').at(-1);

/**
 * What an address on GitHub leads to
 * @returns {{ gist: string } | { repo: string, rest: string, file: boolean } | null} rest: the branch, tag or commit and then the
 * path, as it is in the address; file: it is that of a file
 */
export function addressOf(text) {
  const [, host, path] = /^(?:https?:\/\/)?(?:www\.)?(github\.com|gist\.github\.com|raw\.githubusercontent\.com)\/([^?#\s]+)/i.exec(text.trim()) ?? [];
  if (!host) return null;
  const parts = path.split('/').filter(Boolean).map(decoded);
  if (host.toLowerCase().startsWith('gist')) {
    const id = parts.find((p) => /^[0-9a-f]{20,}$/i.test(p)) ?? null;
    return id && { gist: id };
  }
  const [owner, name, kind, ...rest] = parts;
  if (!/^[\w-]+$/.test(owner) || !/^[\w.-]+$/.test(name ?? '') || parts.includes('..')) return null;
  const repo = `${owner}/${name.replace(/\.git$/, '')}`;
  if (host.toLowerCase().startsWith('raw')) return { repo, rest: [kind, ...rest].filter(Boolean).join('/').replace(/^refs\/(heads|tags)\//, ''), file: true };
  if (kind === 'releases' && rest[0] === 'tag') return { repo, rest: rest.slice(1).join('/'), file: false };
  return { repo, rest: ['tree', 'blob', 'raw', 'commit'].includes(kind) ? rest.join('/') : '', file: ['blob', 'raw'].includes(kind) };
}

async function get(url) {
  const token = url.startsWith(API) ? signedIn()?.token : null; // it answers 5000 times an hour then
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', headers: token ? { Authorization: `Bearer ${token}` } : {} })
    .catch(() => { throw new Error(say('github.offline')); });
  if (response.ok) return response;
  if (token && response.status === 401) { signOut(); return get(url); } // it has been withdrawn on GitHub
  if ([403, 429].includes(response.status) && response.headers.get('x-ratelimit-remaining') === '0') {
    const until = new Date(1000 * response.headers.get('x-ratelimit-reset'));
    throw new Error(say('github.limit', { time: `${until.getHours()}:${String(until.getMinutes()).padStart(2, '0')}` }));
  }
  throw Object.assign(new Error(response.status === 404 ? say('github.notFound') : say('github.failed', { status: response.status })), { status: response.status });
}

let reading = 0;
const queue = [];
/** @returns {Promise<Uint8Array>} a file as it was in that commit */
export async function readFile(repo, commit, path) {
  if (reading >= AT_ONCE) await new Promise((go) => queue.push(go));
  reading++;
  try {
    return new Uint8Array(await (await get(`${FILES}/${repo}/${encoded(commit)}/${encoded(path)}`)).arrayBuffer());
  } finally {
    reading--;
    queue.shift()?.();
  }
}

/** @typedef {{ repo: string, commit: string, files: { path: string, size: number }[] }} Listing */

/** @param {string} at a branch, a tag or a commit @returns {Promise<Listing>} */
export async function filesOf(repo, at = 'HEAD') {
  const { sha, tree, truncated } = await (await get(`${API}/repos/${repo}/git/trees/${encoded(at)}?recursive=1`)).json();
  if (truncated) throw new Error(say('github.large'));
  // No links to other files and other repositories
  return { repo, commit: sha, files: tree.filter((f) => f.type === 'blob' && f.mode !== '120000').map(({ path, size }) => ({ path, size })) };
}

/**
 * The files, and where among them the address leads to. A branch may have a / in its name, so where it ends is tried
 * @returns {Promise<Listing & { path: string, at: string }>}
 */
export async function follow({ repo, rest }) {
  if (!rest) return { ...await filesOf(repo), path: '', at: '' };
  const parts = rest.split('/');
  for (let n = 1; ; n++) {
    const at = parts.slice(0, n).join('/');
    try {
      return { ...await filesOf(repo, at), path: parts.slice(n).join('/'), at };
    } catch (error) {
      if (error.status !== 404 || n >= Math.min(3, parts.length)) throw error;
    }
  }
}

/** The tags, as GitHub has them @returns {Promise<{ name: string, commit: string }[]>} */
export async function tagsOf(repo) {
  const tags = await (await get(`${API}/repos/${repo}/tags?per_page=100`)).json();
  return tags.map(({ name, commit }) => ({ name, commit: commit.sha }));
}

/** What a sketch can be read from: { [path]: { size, read() } }; name: of the folder that they are in */
const sourceOf = ({ repo, commit, files }) => ({
  name: last(repo),
  files: new Map(files.map(({ path, size }) => [path, { size, read: () => readFile(repo, commit, path) }])),
});

async function gistFiles(id) {
  const { files, truncated, owner } = await (await get(`${API}/gists/${id}`)).json();
  if (truncated) throw new Error(say('github.large'));
  return {
    name: '', gist: { id, owner: owner?.login ?? null },
    files: new Map(Object.values(files).map((f) => [f.filename, {
      size: f.size, read: async () => (f.truncated ? new Uint8Array(await (await get(f.raw_url)).arrayBuffer()) : new TextEncoder().encode(f.content)),
    }])),
  };
}

const TEXT = new TextDecoder();
/** Whether it is a sketch of its own, and not another part of the one beside it */
export const hasSetup = (code) => /^\s*void\s+setup\s*\(/m.test(code);

/**
 * The main files that an address leads to: one when it is clear which, else those to choose from
 * @returns {Promise<string[]>} their paths
 */
async function mainsAt({ name, files }, path, isFile) {
  const inos = [...files.keys()].filter((p) => p.endsWith('.ino') && !p.split('/').some((part) => part.startsWith('.')));
  const named = (folder) => `${folder && `${folder}/`}${last(folder) || name}.ino`; // as Arduino has it
  if (isFile && files.has(path)) {
    const folder = folderOf(path);
    if (path.endsWith('.ino')) return [files.has(named(folder)) ? named(folder) : path];
    path = folder; // some other file of it
  }
  path = path.replace(/\/+$/, '');
  if (files.has(named(path))) return [named(path)];
  const beside = inos.filter((p) => folderOf(p) === path);
  if (beside.length === 1) return beside;
  if (beside.length > 1 && beside.length <= 30) {
    const own = (await Promise.all(beside.map(async (p) => hasSetup(TEXT.decode(await files.get(p).read())) && p))).filter(Boolean);
    if (own.length) return own;
  }
  const below = inos.filter((p) => (!path || p.startsWith(`${path}/`)) && folderOf(p) !== path);
  return below.filter((p) => p === named(folderOf(p)) || !files.has(named(folderOf(p))));
}

const missing = () => Object.assign(new Error(), { name: 'NotFoundError' });
/** Files that look like a folder of the computer, for files.js */
function folder(files, name, path = '') {
  const inside = path && `${path}/`;
  const all = new Map();
  for (const [p, { size, read }] of files) {
    if (!p.startsWith(inside)) continue;
    const [first, ...more] = p.slice(inside.length).split('/');
    if (more.length) all.set(first, null);
    else {
      let data = null;
      const arrayBuffer = () => (data ??= read());
      all.set(first, { kind: 'file', name: first, getFile: async () => ({ size, arrayBuffer }), ahead: () => { if (size < 1e6) arrayBuffer().catch(() => {}); } });
    }
  }
  const handle = (first) => all.get(first) ?? folder(files, first, inside + first);
  return {
    kind: 'directory', name,
    async* entries() {
      for (const [first, file] of all) if (READABLE.test(first)) file?.ahead(); // all at once: they are read one by one
      for (const first of all.keys()) yield [first, handle(first)];
    },
    async getFileHandle(first) { if (!all.get(first)) throw missing(); return all.get(first); },
    async getDirectoryHandle(first) { if (all.get(first) !== null) throw missing(); return handle(first); },
  };
}

/** Whether a file of a gist is one that the sketch has when it is opened */
export const readsFromGist = (name) => READABLE.test(name) || PROJECT.includes(name);

const MOST = 500; // files of a sketch

/**
 * @param {{ gist?: string, repo?: string }} address of addressOf()
 * @returns {Promise<{ mains: string[], open: (main: string) => { folder: object, alone: boolean, library: object | null, gist: object | null } }>}
 * open: the folder of one, for readSketch(); alone: it is not named as its folder, so those beside it may be other sketches;
 * library: the one that it is an example of, for library-worker.js; gist: which it is, and whose
 */
export async function sketchesAt(address) {
  const found = address.gist ? null : await follow(address);
  const source = found ? sourceOf(found) : await gistFiles(address.gist);
  const mains = await mainsAt(source, found?.path ?? '', address.file);
  if (!mains.length) throw new Error(say('github.noSketch'));
  return {
    mains,
    open(main) {
      const path = folderOf(main);
      if ([...source.files.keys()].filter((p) => READABLE.test(p.slice(path && path.length + 1)) && (!path || p.startsWith(`${path}/`))).length > MOST) throw new Error(say('github.large'));
      const name = last(main).replace(/\.ino$/, '');
      const base = /^(.*?)(?:^|\/)examples?\//i.exec(main)?.[1];
      const isExample = found && base !== undefined && source.files.has(`${base && `${base}/`}library.properties`);
      return {
        folder: folder(source.files, name, path), alone: name !== (last(path) || source.name),
        library: isExample ? { repo: found.repo, path: base, at: found.commit, listing: found } : null,
        gist: source.gist ?? null,
      };
    },
  };
}
