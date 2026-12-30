// Arduino's Library Manager, in a worker: its list is 60 MB of JSON. Searches it, and fetches
// libraries into the browser's storage. A message { id, op, args } is answered with { id, result }
// or { id, error }.
import { LIBRARY_LIST } from './config.js';
import { MADE, compareVersions, makeLibrary, satisfies } from './library.js';
import { get, has, put } from './library-store.js';
import { unzip } from './zip.js';

const INDEX = 'https://downloads.arduino.cc/libraries/library_index.json.gz';
const DAY = 24 * 3600 * 1000;

let index = null; // { at, libraries: { [name]: { author, sentence, headers, versions: [newest first] } } }

const compatible = (architectures) => architectures.includes('*') || architectures.includes('mcx');
const hex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
  .map((b) => b.toString(16).padStart(2, '0')).join('');

async function fetchIndex() {
  const response = await fetch(INDEX, { cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error(`ライブラリの一覧を取得できません（${response.status}）`);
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
  if (!LIBRARY_LIST) throw new Error('この画面では、ライブラリの一覧を使えません。.zipをダウンロードして、「ライブラリ」から入れてください');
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
  if (new URL(url).origin !== new URL(INDEX).origin) throw new Error(`${name}: 取得先が違います（${url}）`);
  if (size > 60 << 20) throw new Error(`${name}: 大きすぎます（${Math.round(size / 1e6)}MB）`);
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error(`${name} ${version} を取得できません（${response.status}）`);
  const zip = new Uint8Array(await response.arrayBuffer());
  if (`SHA-256:${await hex(zip)}` !== checksum) throw new Error(`${name} ${version}: 中身が一覧のハッシュと合いません`);
  // The list's name and version: a library's own may be written in another way
  await put('libraries', key(name, version), { ...makeLibrary(await unzip(zip)), name, version });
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
          throw new Error(`${by}には${n}の${condition}が必要ですが、${there.version}が入っています`);
        continue;
      }
      const entry = find(libraries, n, condition);
      if (!entry) throw new Error(by ? `${by}に必要な${n}（${condition || 'どの版でも'}）が一覧にありません` : `${n} ${version} が一覧にありません`);
      result.push({ name: n, version: entry.version, key: key(n, entry.version), ...(dependency ? { dependency } : {}) });
      wanted.push(...entry.dependencies.map((d) => ({ name: d.name, condition: d.version ?? '', dependency: true, by: n })));
    }
    // What stays may need another version of what is new
    for (const l of result) {
      const entry = l.dir ? null : libraries[l.name]?.versions.find((v) => v.version === l.version);
      for (const d of entry?.dependencies ?? []) {
        const other = result.find((o) => o.name === d.name && !o.dir);
        if (other && !satisfies(other.version, d.version ?? ''))
          throw new Error(`${l.name}には${d.name}の${d.version}が必要です（${other.version}では動きません）`);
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
      else if (renew && !l.dir && (await get('libraries', l.key)).made !== MADE) { missing.push(l); old.add(l); }
    }
    if (missing.length === 0) return;
    const local = missing.find((l) => l.dir);
    if (local?.key.startsWith('?')) throw new Error(`sketch.yamlにある「${local.dir}」が、スケッチのフォルダーの中にありません`);
    if (local) throw new Error(`${local.name}がブラウザーに残っていません。スケッチのフォルダーを開き直すか、zipからもう一度追加してください。`);
    const libraries = await ready();
    await Promise.all(missing.map(async (l) => {
      const entry = libraries[l.name]?.versions.find((v) => v.version === l.version);
      try {
        if (!entry) throw new Error(`${l.name} ${l.version} が一覧にありません`);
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

  /** What the page needs to know of libraries that are here */
  async describe(keys) {
    const found = await Promise.all(keys.map((k) => get('libraries', k)));
    return found.map((l) => l && { name: l.name, architectures: l.architectures, depends: l.depends, precompiled: l.precompiled, examples: l.examples });
  },

  async files(k) { return (await get('libraries', k))?.files ?? null; },
};

self.onmessage = async ({ data: { id, op, args } }) => {
  try {
    postMessage({ id, result: await operations[op](...args) });
  } catch (error) {
    postMessage({ id, error: error.message ?? String(error) });
  }
};
