// Arduino's Library Manager, in a worker: its list is 60 MB of JSON. Searches it, and fetches
// libraries into the browser's storage. A message { id, op, args, tongue } is answered with { id, result }
// or { id, error }; tongue is that of lang.js, for the error.
import { LIBRARY_LIST } from './config.js';
import { filesOf, readFile } from './github.js';
import { MADE, compareVersions, folderOf, makeLibrary, neededIn, satisfies } from './library.js';
import { get, has, put } from './library-store.js';
import { say, speak } from './lang.js';
import { unzip } from './zip.js';

const INDEX = 'https://downloads.arduino.cc/libraries/library_index.json.gz';
const DAY = 24 * 3600 * 1000;

let index = null; // { at, libraries: { [name]: { author, sentence, headers, versions: [newest first] } } }

const compatible = (architectures) => architectures.includes('*') || architectures.includes('mcx');
const hex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
  .map((b) => b.toString(16).padStart(2, '0')).join('');

async function fetchIndex() {
  const response = await fetch(INDEX, { cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error(say('library.noList', { status: response.status }));
  const all = JSON.parse(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).text()).libraries;
  const libraries = {};
  for (const l of all) {
    (libraries[l.name] ??= { versions: [] }).versions.push({
      version: l.version, url: l.url, size: l.size, checksum: l.checksum,
      architectures: l.architectures ?? ['*'], dependencies: l.dependencies ?? [],
      about: [l.author ?? '', l.sentence ?? '', l.providesIncludes ?? []],
    });
  }
  for (const library of Object.values(libraries)) {
    library.versions.sort((a, b) => compareVersions(b.version, a.version));
    [library.author, library.sentence, library.headers] = library.versions[0].about;
    for (const v of library.versions) delete v.about;
  }
  return { at: Date.now(), libraries };
}

/** The list, fetched anew when it is older than that; without a connection the old one does */
async function ready(age = DAY) {
  if (!LIBRARY_LIST) throw new Error(say('library.listOff'));
  index ??= await get('index', 'index') ?? null;
  if (index && Date.now() - index.at < age) return index.libraries;
  try {
    index = await fetchIndex();
    await put('index', 'index', index);
  } catch (error) {
    if (!index) throw error;
  }
  return index.libraries;
}

function find(libraries, name, condition) {
  const found = libraries[name]?.versions.filter((v) => satisfies(v.version, condition)) ?? [];
  return found.find((v) => !v.version.includes('-')) ?? found[0] ?? null;
}

const key = (name, version) => `${name}@${version}`;

async function fetchLibrary(name, { version, url, size, checksum }) {
  if (new URL(url).origin !== new URL(INDEX).origin) throw new Error(say('library.elsewhere', { name, url }));
  if (size > LARGE) throw new Error(say('library.large', { name, size: Math.round(size / 1e6) }));
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error(say('library.notFetched', { name, version, status: response.status }));
  const zip = new Uint8Array(await response.arrayBuffer());
  if (`SHA-256:${await hex(zip)}` !== checksum) throw new Error(say('library.hash', { name, version }));
  // The list's name and version: a library's own may be written in another way
  await put('libraries', key(name, version), { ...makeLibrary(await unzip(zip)), name, version });
}

const LARGE = 60 << 20;

/** @param {{ repo: string, path: string, at: string, listing?: object }} place at: a branch, a tag or a commit; listing: its files, when they are known */
async function readRepository({ repo, path, at, listing }) {
  const { commit, files } = listing ?? await filesOf(repo, at);
  const inside = path && `${path}/`;
  const sizes = new Map(files.filter((f) => f.path.startsWith(inside)).map((f) => [f.path.slice(inside.length), f.size]));
  // It is a library's own place, and not one that has some somewhere below
  if (![...sizes.keys()].some((p) => p === 'library.properties' || /^(src\/)?[^/]+\.(h|hpp|hh|hxx)$/.test(p))) throw new Error(say('library.notOne'));
  const needed = neededIn([...sizes.keys()]);
  const size = needed.reduce((sum, p) => sum + sizes.get(p), 0);
  const name = (path || repo).split('/').at(-1);
  if (size > LARGE || needed.length > 3000) throw new Error(say('library.large', { name, size: Math.round(size / 1e6) }));
  const read = await Promise.all(needed.map(async (p) => [p, await readFile(repo, commit, inside + p)]));
  return { library: makeLibrary(new Map(read), { name, version: '0.0.0' }), github: `${repo}${path && `/${path}`}@${commit}` };
}

/** One that a program has from GitHub, once more: the commit says what is in it, whatever the repository has now */
async function fetchFromGitHub({ name, version, key: k, github }) {
  const [, repo, path, at] = /^([^/]+\/[^/@]+)(?:\/(.*))?@([0-9a-f]{40})$/.exec(github);
  const { library } = await readRepository({ repo, path: path ?? '', at });
  await put('libraries', k, { ...library, name, version });
}

const operations = {
  async search(query) {
    const libraries = await ready();
    // Few libraries name their headers in the list, but most are named like their header
    const simple = (t) => t.toLowerCase().replace(/[_-]+/g, ' ');
    const header = query.trim().toLowerCase();
    const whole = simple(query).replace(/\.h(pp)?$/, '').trim().replace(/\s+/g, ' ');
    const words = whole.split(' ').filter(Boolean);
    const found = [];
    for (const [name, l] of Object.entries(libraries)) {
      const low = simple(name);
      const has = l.headers.some((h) => h.toLowerCase() === header);
      const text = simple([name, l.author, l.sentence, ...l.headers].join('\n'));
      if (!has && !words.every((w) => text.includes(w))) continue;
      const fits = compatible(l.versions[0].architectures);
      const points = (low === whole || has ? 8 : low.startsWith(whole) ? 4 : low.includes(whole) ? 2 : 0) + (fits ? 3 : 0);
      found.push({ name, points, fits, author: l.author.replace(/\s*<[^>]*>/g, ''), sentence: l.sentence, architectures: l.versions[0].architectures, versions: l.versions.map((v) => ({ version: v.version, size: v.size })) });
    }
    found.sort((a, b) => b.points - a.points || a.name.length - b.name.length || a.name.localeCompare(b.name));
    return { total: found.length, found: found.slice(0, 30) };
  },

  /**
   * Fetches a library and those it needs.
   * @param {{ name: string, version: string, dependency?: boolean, dir?: string }[]} present those the sketch has
   * @returns those the sketch has now
   */
  async add(name, version, present) {
    const libraries = await ready();
    const result = present.filter((l) => l.name !== name);
    const wanted = [{ name, condition: `=${version}`, dependency: false, by: null }];
    const before = present.find((l) => l.name === name);
    for (const { name: n, condition, dependency, by } of wanted) {
      const there = result.find((l) => l.name === n);
      if (there) {
        if (!there.dir && !satisfies(there.version, condition))
          throw new Error(say('library.conflict', { by, name: n, condition, version: there.version }));
        continue;
      }
      const entry = find(libraries, n, condition);
      if (!entry) throw new Error(by ? say('library.needsUnlisted', { by, name: n, condition: condition || say('library.anyVersion') }) : say('library.unlisted', { name: n, version }));
      result.push({ name: n, version: entry.version, key: key(n, entry.version), ...(dependency ? { dependency } : {}) });
      wanted.push(...entry.dependencies.map((d) => ({ name: d.name, condition: d.version ?? '', dependency: true, by: n })));
    }
    // What stays may need another version of what is new
    for (const l of result) {
      const entry = l.dir ? null : libraries[l.name]?.versions.find((v) => v.version === l.version);
      for (const d of entry?.dependencies ?? []) {
        const other = result.find((o) => o.name === d.name && !o.dir);
        if (other && !satisfies(other.version, d.version ?? ''))
          throw new Error(say('library.needsOther', { by: l.name, name: d.name, condition: d.version, version: other.version }));
      }
    }
    if (before?.dependency) delete result.find((l) => l.name === name).dependency; // now asked for by itself
    await operations.fetch(result, true);
    return result;
  },

  /** @returns {Promise<Record<string, string>>} the newest release of those that have a newer one, by a list at most a week old */
  async updates(present) {
    const listed = present.filter((l) => !l.dir);
    if (!listed.length) return {};
    const libraries = await ready(7 * DAY);
    const newest = listed.map((l) => [l.name, l.version, find(libraries, l.name, '')?.version]);
    return Object.fromEntries(newest.filter(([, now, v]) => v && !v.includes('-') && compareVersions(v, now) > 0).map(([name, , v]) => [name, v]));
  },

  /** Fetches those that the browser's storage does not have (any more), and with renew those that an older page has made. */
  async fetch(wanted, renew = false) {
    const missing = [];
    const old = new Set();
    for (const l of wanted) {
      if (!await has('libraries', l.key)) missing.push(l);
      else if (renew && (!l.dir || l.github) && (await get('libraries', l.key)).made !== MADE) { missing.push(l); old.add(l); }
    }
    if (missing.length === 0) return;
    const local = missing.find((l) => l.dir && !l.github);
    if (local?.key.startsWith('?')) throw new Error(say('library.copyGone', { dir: local.dir }));
    if (local) throw new Error(say('library.zipGone', { name: local.name }));
    const libraries = missing.every((l) => l.github) ? {} : await ready();
    await Promise.all(missing.map(async (l) => {
      const entry = libraries[l.name]?.versions.find((v) => v.version === l.version);
      try {
        if (l.github) { await fetchFromGitHub(l); return; }
        if (!entry) {
          const there = (libraries[l.name]?.versions ?? []).slice(0, 5).map((v) => v.version); // the newest
          throw new Error(say(there.length ? 'library.unlistedVersion' : 'library.unlisted', { name: l.name, version: l.version, there: there.join(', ') }));
        }
        await fetchLibrary(l.name, entry);
      } catch (error) {
        if (!old.has(l)) throw error; // else the old one does
      }
    }));
  },

  /** A library from a .zip, or from the files of a folder; not in the list, so the sketch keeps a copy */
  async addFiles(source, fallback = null) {
    const library = makeLibrary(source instanceof Uint8Array ? await unzip(source) : source, fallback);
    let all = '';
    for (const f of Object.keys(library.files).sort()) all += `${f}:${await hex(library.files[f])}\n`;
    const id = `${key(library.name, library.version)}#${(await hex(new TextEncoder().encode(all))).slice(0, 12)}`;
    await put('libraries', id, library);
    return { name: library.name, version: library.version, key: id };
  },

  /** A library from a repository on GitHub: the sketch keeps a copy, and says which commit it is from */
  async addRepository(place) {
    const { library, github } = await readRepository(place);
    const { name, version } = library;
    const id = `${key(name, version)}#${github.split('@').at(-1)}`;
    await put('libraries', id, library);
    return { name, version, key: id, dir: `libraries/${folderOf(name)}`, github };
  },

  /** What the page needs to know of libraries that are here */
  async describe(keys) {
    const found = await Promise.all(keys.map((k) => get('libraries', k)));
    return found.map((l) => l && { name: l.name, architectures: l.architectures, depends: l.depends, precompiled: l.precompiled, examples: l.examples });
  },

  async files(k) { return (await get('libraries', k))?.files ?? null; },
};

self.onmessage = async ({ data: { id, op, args, tongue = { language: 'ja', usual: false } } }) => {
  try {
    await speak(tongue);
    postMessage({ id, result: await operations[op](...args) });
  } catch (error) {
    postMessage({ id, error: error.message ?? String(error) });
  }
};
