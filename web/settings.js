// The dialog with what hardly anybody needs: how the program is built, what has come of it, and
// the port. The page works without a look at it
import { MENUS, coreInfo, newest, versions } from './cores.js';
import { compareVersions } from './library.js';
import { say } from './view.js';

const $ = (id) => document.getElementById(id);

/** What is not as usual in a program's settings, in words; '' when all is */
export function unusual({ core, options }) {
  return [
    ...(core === newest ? [] : [`コア${core}`]),
    ...Object.entries(options).map(([menu, value]) => `${MENUS[menu]?.term ?? menu}: ${MENUS[menu]?.values[value]?.replace(/（.*/, '') ?? value}`),
  ].join('、');
}

export class SettingsDialog {
  #page;
  #links = [];

  /**
   * @param {object} page
   * @param {() => import('./programs.js').Program} page.program
   * @param {(change: { core?: string, options?: Record<string, string> }) => void} page.change
   * @param {() => Promise<object>} page.build with the result of builder.js
   */
  constructor(page) {
    this.#page = page;
    $('usual').onclick = () => this.#set({ core: newest, options: {} });
  }

  open() {
    $('settings').showModal();
    this.#show();
  }

  #set(change) {
    this.#page.change(change);
    this.#show();
  }

  #choice(label, term, value, values, onchange) {
    const row = document.createElement('label');
    const select = document.createElement('select');
    const text = document.createElement('span');
    if (say(false, true)) text.append(term);
    else text.append(label, Object.assign(document.createElement('small'), { textContent: ` ${term}` }));
    select.append(...values.map(([v, name]) => new Option(name, v)));
    select.value = value;
    select.onchange = () => onchange(select.value);
    row.className = 'choice';
    row.append(text, select);
    return row;
  }

  async #show() {
    const { core, options } = this.#page.program();
    const cores = versions.map((v) => [v, v === newest ? `${v}（ふだんはこれ）` : v]);
    if (!versions.includes(core)) cores.unshift([core ?? '', core ? `${core}（この画面にありません）` : 'ありません']);
    const rows = [this.#choice('土台のソフト', 'mcx-arduino-coreの版', core ?? '', cores, (v) => this.#set({ core: v }))];
    const { options: menus } = await coreInfo(versions.includes(core) ? core : newest).catch(() => ({ options: {} }));
    for (const [menu, { label, term, values }] of Object.entries(MENUS)) {
      const choices = Object.keys(menus[menu] ?? {});
      if (!choices.length) continue;
      const now = choices.includes(options[menu]) ? options[menu] : choices[0];
      rows.push(this.#choice(label, term, now, choices.map((v) => [v, values[v] ?? menus[menu][v]]), (v) => {
        const { [menu]: old, ...rest } = this.#page.program().options;
        this.#set({ options: v === choices[0] ? rest : { ...rest, [menu]: v } });
      }));
    }
    $('choices').replaceChildren(...rows);
    $('usual').hidden = !unusual({ core, options });
    $('newer').hidden = !(core && newest && compareVersions(newest, core) > 0);
    $('newer').textContent = `新しい版${newest}があります。`;
    await this.#showMade();
  }

  /** What has come of the build: the sizes, the files, and all that the tools say */
  async #showMade() {
    const { core } = this.#page.program();
    $('usage').replaceChildren();
    $('downloads').replaceChildren();
    $('made-log').hidden = true;
    for (const link of this.#links.splice(0)) URL.revokeObjectURL(link);
    if (!versions.includes(core)) { $('made-text').textContent = 'この版の部品がないので、作れません。'; return; }
    $('made-text').textContent = say('作っています…', 'ビルドしています…');
    const { result, current } = await this.#page.build();
    if (!current()) return; // something else has been chosen meanwhile
    const { code, usage, files, log, says, hidden = [], libraries = [] } = result;
    $('made-text').textContent = code !== 0 ? says ?? '直す所があるので、まだ作れません。' : libraries.length ? `使ったライブラリ: ${libraries.join('、')}` : '';
    if (usage) $('usage').replaceChildren(...Object.entries({ flash: say('プログラムの場所', 'フラッシュ'), ram: say('動くときのメモリー', 'RAM') }).map(([kind, name]) => {
      const { used, size } = usage[kind];
      const label = document.createElement('label');
      const meter = Object.assign(document.createElement('meter'), { max: size, high: 0.9 * size, optimum: 0, value: used });
      label.append(`${name} `, meter, ` ${Math.round(100 * used / size)}%`, Object.assign(document.createElement('small'), { textContent: `　${used.toLocaleString()} / ${size.toLocaleString()}バイト` }));
      return label;
    }));
    $('downloads').replaceChildren(...Object.entries(files).map(([file, data]) => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([data]));
      this.#links.push(link.href);
      link.download = file;
      link.textContent = file;
      return link;
    }));
    const text = [...hidden.map((n) => `${n}は、足したものでなく、コアに同梱のものを使います。\n`), log ?? ''].join('').trim();
    const warnings = (text.match(/^[\w.-]+:\d+:\d+: warning: /gm) ?? []).length;
    $('made-log').hidden = !text;
    $('made-log').querySelector('summary').textContent = `${say('変換の出力', 'コンパイラーの出力')}${warnings ? `（注意${warnings}件）` : ''}`;
    $('made-log').querySelector('pre').textContent = text;
  }
}
