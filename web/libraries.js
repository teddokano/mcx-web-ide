// The libraries that are added to a program: the dialog to find, add and remove them
import { LIBRARY_LIST } from './config.js';
import { USUAL_BOARD } from './boards.js';
import { coreInfo, newestOf } from './cores.js';
import { readFolder } from './files.js';
import { addressOf, follow, readFile, tagsOf } from './github.js';
import { list, say, together, tongue } from './lang.js';
import { compareVersions, folderOf, properties } from './library.js';
import { librariesOf } from './project.js';
import { offersMore } from './view.js';

const $ = (id) => document.getElementById(id);
const element = (tag, properties, ...children) => {
  const e = Object.assign(document.createElement(tag), properties);
  e.append(...children);
  return e;
};
const button = (textContent, ariaLabel, onclick) => element('button', { type: 'button', textContent, ariaLabel, onclick });

const worker = new Worker(new URL('./library-worker.js', import.meta.url), { type: 'module' });
const asked = new Map();
let lastQuestion = 0;
worker.onmessage = ({ data: { id, result, error } }) => {
  const [resolve, reject] = asked.get(id);
  asked.delete(id);
  if (error === undefined) resolve(result);
  else reject(new Error(error));
};

/** Has library-worker.js do something: see its operations */
export const ask = (op, ...args) => new Promise((resolve, reject) => {
  asked.set(++lastQuestion, [resolve, reject]);
  worker.postMessage({ id: lastQuestion, op, args, tongue: tongue() });
});

/** Those that the sketch.yaml of an opened folder names */
export function readLibraries({ project, folder, board }) {
  return Promise.all(librariesOf(project, board).map(async (l) => {
    if (!l.dir) return { ...l, key: `${l.name}@${l.version}` };
    const name = l.dir.split('/').at(-1);
    const files = await readFolder(folder, l.dir);
    if (!files) return { name, version: '?', key: `?${l.dir}`, dir: l.dir }; // kept, and said when it is built
    return { ...await ask('addFiles', files, { name, version: '0.0.0' }), dir: l.dir };
  }));
}

/** v1.2 is 1.2, as is release-1.2 */
const number = (tag) => tag.replace(/^\D+(?=\d)/, '');
/** Where on GitHub, in short: <owner>/<repository> and the beginning of the commit */
const sourceOf = (github) => github.replace(/@(.{7}).*$/, ' ($1)');

export class LibraryDialog {
  #current;
  #change;
  #openExamples;
  #query = null;
  #found = []; // what the search for it has given
  #typing = null;
  #described = {}; // what library-worker.js says of the program's, by key
  #updates = {}; // the newer versions there are, by name
  #bundled = []; // the names of those that come with the core

  /**
   * A library: { name, version, key in the browser's storage, dependency: another needs it, dir: where the
   * program's folder has a copy, for one that is not from the list, github: <owner>/<repository>/<path>@<commit> }
   * @param {object} page
   * @param {() => object[]} page.current the program's libraries
   * @param {(libraries: object[]) => void} page.change
   * @param {(library: string) => void} page.openExamples shows the examples of one
   */
  constructor({ current, change, openExamples }) {
    this.#current = current;
    this.#change = change;
    this.#openExamples = openExamples;
    $('library-query').oninput = (e) => {
      clearTimeout(this.#typing);
      if (!addressOf($('library-query').value)) this.#typing = setTimeout(() => this.#search(), 250);
      else if (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop') this.#lookUp(); // an address that is typed is not whole yet
      else this.#tell(say('library.enter'));
    };
    $('library-query').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing && addressOf($('library-query').value)) this.#lookUp(); };
    $('library-zip').onchange = () => this.#addZip();
  }

  /** @param {string} [text] to search for: a missing header */
  open(text = null) {
    // An address on GitHub is for those who know what that is
    $('library-find').hidden = !LIBRARY_LIST && !offersMore();
    $('library-query').dataset.sayPlaceholder = LIBRARY_LIST ? 'library.query' : 'library.queryAddress';
    $('library-query').placeholder = say(LIBRARY_LIST ? 'library.query' : 'library.queryAddress');
    this.#tell(LIBRARY_LIST ? '' : say('library.zipOnly'));
    if (text !== null) $('library-query').value = LIBRARY_LIST ? text : '';
    $('library-dialog').showModal();
    this.#show();
    this.#showFound(); // the view may have other words now
    coreInfo(newestOf(USUAL_BOARD)).then(({ libraries }) => { this.#bundled = libraries; }).catch(() => {}).then(() => LIBRARY_LIST && this.#search());
    if (!$('library-find').hidden) $('library-query').select();
  }

  /** @returns {Promise<{ name: string, sketches: object, libraries: object[] }[]>} for the list of examples */
  async examples() {
    const libraries = this.#current();
    const found = await ask('describe', libraries.map((l) => l.key));
    return libraries.map((l, i) => ({ name: l.name, sketches: found[i]?.examples ?? {}, libraries })).filter(({ sketches }) => Object.keys(sketches).length);
  }

  #tell(text) { $('library-status').textContent = text; }
  #fetching(name, version) { this.#tell(say('library.fetching', { name, version })); }

  /** The program's own, at the top */
  async #show({ lookForUpdates = true } = {}) {
    const libraries = this.#current();
    $('library-mine').hidden = !libraries.length;
    const found = await ask('describe', libraries.map((l) => l.key));
    if (libraries !== this.#current()) return;
    this.#described = Object.fromEntries(libraries.map((l, i) => [l.key, found[i]]));
    $('library-mine').querySelector('ul').replaceChildren(...libraries.map((l) => {
      const newer = this.#updates[l.name];
      return element('li', {},
        element('div', { className: 'about' }, element('strong', { textContent: l.name }), ` ${l.version}`,
          ...(l.github ? [element('small', { textContent: `　${sourceOf(l.github)}` })] : []),
          ...(l.dependency ? [element('small', { textContent: `　${say('library.dependency')}` })] : [])),
        ...(Object.keys(this.#described[l.key]?.examples ?? {}).length ? [button(say('library.examples'), say('library.examplesOf', { name: l.name }), () => this.#openExamples(l.name))] : []),
        ...(newer && compareVersions(newer, l.version) > 0 ? [button(say('library.update', { version: newer }), say('library.updateOf', { name: l.name, version: newer }), () => this.#update(l))] : []),
        ...(l.dependency ? [] : [button(say('library.remove'), say('library.removeOne', { name: l.name }), () => this.#remove(l.name))]));
    }));
    if (!lookForUpdates || !LIBRARY_LIST || !libraries.length) return;
    const newer = await ask('updates', libraries).catch(() => ({})); // no connection: nothing to say
    if (libraries !== this.#current() || !Object.keys(newer).length) return;
    this.#updates = newer;
    this.#show({ lookForUpdates: false });
  }

  #changed(libraries, message) {
    this.#change(libraries);
    navigator.storage?.persist?.(); // so that the browser does not clear them by itself when room is short
    this.#tell(message);
    this.#show();
    this.#showFound();
  }

  async #add(name, version, pressed) {
    const libraries = this.#current();
    pressed.disabled = true;
    this.#fetching(name, version);
    try {
      const now = await ask('add', name, version, libraries);
      if (libraries !== this.#current()) return;
      const more = now.filter((l) => l.name !== name && !libraries.some((o) => o.key === l.key)).map((l) => l.name);
      const [{ examples }] = await ask('describe', [now.find((l) => l.name === name).key]);
      this.#changed(now, together(
        say('library.added', { name, version }),
        more.length ? say('library.addedToo', { names: list(more) }) : '',
        Object.keys(examples).length ? say('library.addedExamples') : '',
      ));
    } catch (error) {
      this.#tell(say('library.notAdded', { error: error.message }));
    } finally {
      pressed.disabled = false;
    }
  }

  async #update({ name, dependency }) {
    const libraries = this.#current();
    const version = this.#updates[name];
    this.#fetching(name, version);
    try {
      const now = await ask('add', name, version, libraries);
      if (libraries !== this.#current()) return;
      if (dependency) now.find((l) => l.name === name).dependency = true;
      this.#changed(now, say('library.updated', { name, version }));
    } catch (error) {
      this.#tell(say('library.notUpdated', { name, error: error.message }));
    }
  }

  /** Removes it, and those that were there only for it */
  #remove(name) {
    const all = this.#current();
    const rest = all.filter((l) => l.name !== name);
    const needed = new Set();
    const need = (l) => {
      for (const d of this.#described[l.key]?.depends ?? []) {
        if (needed.has(d)) continue;
        needed.add(d);
        const other = all.find((o) => o.name === d);
        if (other) need(other);
      }
    };
    rest.filter((l) => !l.dependency).forEach(need);
    const removed = all.find((l) => l.name === name);
    this.#changed([...rest.filter((l) => !l.dependency || needed.has(l.name)), ...(needed.has(name) ? [{ ...removed, dependency: true }] : [])],
      say(needed.has(name) ? 'library.stays' : 'library.removed', { name }));
  }

  /** What the address leads to, in the place of what a search finds */
  async #lookUp() {
    const text = $('library-query').value.trim();
    this.#query = text;
    this.#found = [];
    this.#showFound();
    this.#tell(say('github.reading'));
    try {
      const address = addressOf(text);
      if (address.gist) throw new Error(say('library.notOne'));
      const tags = await tagsOf(address.repo);
      const tagged = tags.map(({ name, commit }) => ({ version: name, at: commit })).sort((a, b) => compareVersions(number(b.version), number(a.version)));
      // Of a branch, or in a folder: only the list of the files tells where one ends and the other begins
      const tag = tagged.find((t) => t.version === address.rest);
      const place = address.rest && !tag ? await follow(address) : null;
      const path = place?.path.replace(/(^|\/)[^/]*\.\w+$/, '') ?? ''; // of a file: its folder
      const there = place && (tagged.find((t) => t.version === place.at) ?? { version: place.at.replace(/^([0-9a-f]{7})[0-9a-f]{33}$/, '$1'), at: place.commit });
      const versions = [...(there && !tagged.includes(there) ? [there] : []), ...tagged, ...(there ? [] : [{ version: say('library.head'), at: 'HEAD' }])];
      const chosen = tag ?? there ?? tagged.find((t) => /^\d[\d.]*$/.test(number(t.version))) ?? versions[0];
      const says = await readFile(address.repo, chosen.at, `${path && `${path}/`}library.properties`)
        .then((data) => properties(new TextDecoder().decode(data)), (error) => { if (error.status === 404) return {}; throw error; });
      if (text !== this.#query) return;
      const name = says.name || (path || address.repo).split('/').at(-1);
      const architectures = (says.architectures || '*').split(',').map((a) => a.trim());
      this.#found = [{
        name, author: (says.author ?? '').replace(/\s*<[^>]*>/g, ''), sentence: says.sentence ?? '', versions, chosen, architectures,
        fits: architectures.includes('*') || architectures.includes('mcx'), repo: address.repo, path,
      }];
      this.#tell('');
      this.#showFound();
    } catch (error) {
      if (text === this.#query) { this.#tell(error.message); this.#query = null; }
    }
  }

  async #addFromGitHub({ repo, path }, { version, at }, pressed) {
    const libraries = this.#current();
    pressed.disabled = true;
    this.#fetching(repo, version);
    try {
      const l = await ask('addRepository', { repo, path, at });
      if (libraries !== this.#current()) return;
      await this.#take(l, 'library.added');
    } catch (error) {
      this.#tell(say('library.notAdded', { error: error.message }));
    } finally {
      pressed.disabled = false;
    }
  }

  /** One that is not from the list, whose needs are known only by name */
  async #take(l, how) {
    const libraries = this.#current();
    const [{ depends, examples }] = await ask('describe', [l.key]);
    const missing = depends.filter((d) => !this.#bundled.includes(d) && !libraries.some((o) => o.name === d));
    this.#changed([...libraries.filter((o) => o.name !== l.name), l], together(
      say(how, { name: l.name, version: l.version }),
      missing.length ? say('library.zipNeeds', { names: list(missing) }) : '',
      Object.keys(examples).length ? say('library.addedExamples') : '',
    ));
  }

  async #search() {
    const text = $('library-query').value.trim();
    if (addressOf(text) || text === this.#query) return;
    this.#query = text;
    this.#found = [];
    this.#showFound();
    this.#tell(text && say(LIBRARY_LIST ? 'library.searching' : 'github.notAddress'));
    if (!text || !LIBRARY_LIST) return;
    let answer;
    try {
      answer = await ask('search', text);
    } catch (error) {
      if (text === this.#query) { this.#tell(error.message); this.#query = null; }
      return;
    }
    if (text !== this.#query) return; // more has been typed
    const { total, found } = answer;
    this.#found = found;
    this.#tell(!total ? say('library.none') : say(total > found.length ? 'library.countOf' : 'library.count', { total, n: found.length }));
    this.#showFound();
  }

  #showFound() { $('library-results').replaceChildren(...this.#found.map((l) => this.#result(l))); }

  #result(found) {
    const { name, author, sentence, versions, chosen, fits, architectures, repo } = found;
    const choice = element('select', { ariaLabel: say('library.versionOf', { name }) }, ...versions.map((v) => new Option(v.version, v.version)));
    const best = chosen ?? versions.find((v) => !v.version.includes('-'));
    if (best) choice.value = best.version;
    const here = this.#current().find((l) => l.name === name && !l.dependency);
    const isHere = (v) => (repo ? here?.github?.endsWith(`@${v.at}`) : !here?.github && v.version === here?.version);
    const one = versions.find(isHere);
    if (one) choice.value = one.version;
    const now = () => versions[choice.selectedIndex];
    const add = button(say('library.add'), say('library.addOne', { name }), () => (repo ? this.#addFromGitHub(found, now(), add) : this.#add(name, now().version, add)));
    if (here) (choice.onchange = () => {
      add.disabled = Boolean(isHere(now()));
      add.textContent = say(add.disabled ? 'library.here' : 'library.change');
    })();
    const warning = this.#bundled.includes(name) ? say('library.bundled')
      : fits ? null : say('library.otherBoards', { names: list(architectures) });
    return element('li', {},
      element('div', { className: 'about' },
        element('strong', { textContent: name }), ' ', element('small', { textContent: [author, repo].filter(Boolean).join(' · ') }),
        element('p', { textContent: sentence }),
        ...(warning ? [element('p', { className: 'warning', textContent: warning })] : [])),
      choice, add);
  }

  async #addZip() {
    const [file] = $('library-zip').files;
    $('library-zip').value = '';
    if (!file) return;
    const libraries = this.#current();
    try {
      const l = await ask('addFiles', new Uint8Array(await file.arrayBuffer()), { name: file.name.replace(/\.zip$/i, ''), version: '0.0.0' });
      if (libraries !== this.#current()) return;
      await this.#take({ ...l, dir: `libraries/${folderOf(l.name)}` }, 'library.zipAdded');
    } catch (error) {
      this.#tell(say('library.zipNotAdded', { file: file.name, error: error.message }));
    }
  }
}
