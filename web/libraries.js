// The libraries that are added to a program: the dialog to find, add and remove them
import { LIBRARY_LIST } from './config.js';
import { BOARD_ID, coreInfo, newest } from './cores.js';
import { readFolder } from './files.js';
import { compareVersions, folderOf } from './library.js';
import { librariesOf } from './project.js';
import { inWords, say } from './view.js';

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
  worker.postMessage({ id: lastQuestion, op, args });
});

/** Those that the sketch.yaml of an opened folder names */
export function readLibraries({ project, folder }) {
  return Promise.all(librariesOf(project, BOARD_ID).map(async (l) => {
    if (!l.dir) return { ...l, key: `${l.name}@${l.version}` };
    const name = l.dir.split('/').at(-1);
    const files = await readFolder(folder, l.dir);
    if (!files) return { name, version: '?', key: `?${l.dir}`, dir: l.dir }; // kept, and said when it is built
    return { ...await ask('addFiles', files, { name, version: '0.0.0' }), dir: l.dir };
  }));
}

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
   * program's folder has a copy, for one that came from a .zip }
   * @param {object} page
   * @param {() => object[]} page.current the program's libraries
   * @param {(libraries: object[]) => void} page.change
   * @param {(library: string) => void} page.openExamples shows the examples of one
   */
  constructor({ current, change, openExamples }) {
    this.#current = current;
    this.#change = change;
    this.#openExamples = openExamples;
    $('library-query').oninput = () => { clearTimeout(this.#typing); this.#typing = setTimeout(() => this.#search(), 250); };
    $('library-zip').onchange = () => this.#addZip();
    $('library-find').hidden = !LIBRARY_LIST;
  }

  /** @param {string} [text] to search for: a missing header */
  open(text = null) {
    this.#say(LIBRARY_LIST ? '' : 'ライブラリの.zipを、下のボタンで選んでください。GitHubなら「Code → Download ZIP」や「Releases」にあります。');
    if (text !== null) $('library-query').value = text;
    $('library-dialog').showModal();
    this.#show();
    this.#showFound(); // the view may have other words now
    coreInfo(newest).then(({ libraries }) => { this.#bundled = libraries; }).catch(() => {}).then(() => LIBRARY_LIST && this.#search());
    if (LIBRARY_LIST) $('library-query').select();
  }

  /** @returns {Promise<{ name: string, sketches: object, libraries: object[] }[]>} for the list of examples */
  async examples() {
    const libraries = this.#current();
    const found = await ask('describe', libraries.map((l) => l.key));
    return libraries.map((l, i) => ({ name: l.name, sketches: found[i]?.examples ?? {}, libraries })).filter(({ sketches }) => Object.keys(sketches).length);
  }

  #say(text) { $('library-status').textContent = inWords(text); }
  #fetching(name, version) { this.#say(`${name} ${version} を${say('取りよせて', 'ダウンロードして')}います…`); }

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
          ...(l.dependency ? [element('small', { textContent: say('　ほかのライブラリに必要なもの', '　依存ライブラリ') })] : [])),
        ...(Object.keys(this.#described[l.key]?.examples ?? {}).length ? [button(inWords('お手本'), inWords(`${l.name}のお手本`), () => this.#openExamples(l.name))] : []),
        ...(newer && compareVersions(newer, l.version) > 0 ? [button(`${newer}に更新`, `${l.name}を${newer}に更新`, () => this.#update(l))] : []),
        ...(l.dependency ? [] : [button(say('外す', '削除'), `${l.name}を${say('外す', '削除')}`, () => this.#remove(l.name))]));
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
    this.#say(message);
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
      this.#changed(now, [
        `${name} ${version} を${say('足し', '追加し')}ました。`,
        more.length ? say(`必要な${more.join('、')}も入れました。`, `依存する${more.join('、')}も追加しました。`) : '',
        Object.keys(examples).length ? say('使い方は、上の「お手本」で見られます。', '使い方は、上の「例」にあります。') : '',
      ].join(''));
    } catch (error) {
      this.#say(`${say('足せません', '追加できません')}: ${error.message}`);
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
      this.#changed(now, `${name}を${version}に更新しました。${say('動かないときは、下で前の版をさがして足すと戻せます。', '前の版に戻すときは、下で検索して版を選びます。')}`);
    } catch (error) {
      this.#say(`${name}を更新できません: ${error.message}`);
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
      needed.has(name) ? `${name}は、${say('ほかのライブラリに必要なので残します', 'ほかのライブラリが依存しているため、残しました')}。` : `${name}を${say('外し', '削除し')}ました。`);
  }

  async #search() {
    const text = $('library-query').value.trim();
    if (text === this.#query) return;
    this.#query = text;
    this.#found = [];
    this.#showFound();
    this.#say('');
    if (!text) return;
    this.#say(`${say('さがして', '検索して')}います…（1日の最初だけ、約6MBの一覧を読み込みます）`);
    let answer;
    try {
      answer = await ask('search', text);
    } catch (error) {
      if (text === this.#query) { this.#say(error.message); this.#query = null; }
      return;
    }
    if (text !== this.#query) return; // more has been typed
    const { total, found } = answer;
    this.#found = found;
    this.#say(!total ? `見つかりません。センサーなどの型番か、英語の名前で${say('さがして', '検索して')}ください。` : total > found.length ? `${total}件のうち${found.length}件` : `${total}件`);
    this.#showFound();
  }

  #showFound() { $('library-results').replaceChildren(...this.#found.map((l) => this.#result(l))); }

  #result({ name, author, sentence, versions, fits, architectures }) {
    const choice = element('select', { ariaLabel: `${name}の版` }, ...versions.map((v) => new Option(v.version, v.version)));
    const stable = versions.find((v) => !v.version.includes('-'));
    if (stable) choice.value = stable.version;
    const here = this.#current().find((l) => l.name === name && !l.dependency);
    if (versions.some((v) => v.version === here?.version)) choice.value = here.version;
    const add = button(say('足す', '追加'), `${name}を${say('足す', '追加')}`, () => this.#add(name, choice.value, add));
    if (here) (choice.onchange = () => {
      add.disabled = choice.value === here.version;
      add.textContent = add.disabled ? say('足してあります', '追加済み') : say('この版にする', 'この版に変更');
    })();
    const warning = this.#bundled.includes(name) ? say('はじめから入っています。足さなくても使えます。', 'コアに同梱されています。追加しなくても使えます。')
      : fits ? null : say(`このボード用とは書かれていません（${architectures.join('、')}用）。`, `対応アーキテクチャ: ${architectures.join('、')}（このボードは含まれていません）`);
    return element('li', {},
      element('div', { className: 'about' },
        element('strong', { textContent: name }), ' ', element('small', { textContent: author }),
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
      const [{ depends }] = await ask('describe', [l.key]);
      const missing = depends.filter((d) => !this.#bundled.includes(d) && !libraries.some((o) => o.name === d));
      this.#changed([...libraries.filter((o) => o.name !== l.name), { ...l, dir: `libraries/${folderOf(l.name)}` }],
        `${l.name} ${l.version} を${say('足しました。「パソコンに保存」をすると、フォルダーに写しも入ります。', '追加しました。「フォルダーに保存」で、コピーも保存されます。')}${missing.length ? `${say('次も要ります', '依存するライブラリの追加も必要です')}: ${missing.join('、')}` : ''}`);
    } catch (error) {
      this.#say(`${file.name} を${say('足せません', '追加できません')}: ${error.message}`);
    }
  }
}
