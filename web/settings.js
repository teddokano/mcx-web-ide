// The dialog with what hardly anybody needs: how the program is built, what has come of it, and
// the port. The page works without a look at it
import { BOARD_NAME, MENUS, coreInfo, newest, versions } from './cores.js';
import { compareVersions } from './library.js';
import { say, view } from './view.js';

const $ = (id) => document.getElementById(id);

function element(tag, properties, ...children) {
  const e = Object.assign(document.createElement(tag), properties);
  e.append(...children);
  return e;
}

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
    $('receiving').hidden = view.serial; // the monitor has them
    $('made-log').hidden = view.output; // it is there
    this.#showResult({});
    this.#show();
  }

  #set(change) {
    this.#page.change(change);
    this.#show();
  }

  /** A line with something to choose; for those who do not know the word, also what it is and when to change it */
  #choice([label, term, note], control) {
    const row = element('label', { className: 'choice' });
    if (say(false, true)) row.append(element('span', { textContent: term }), control);
    else row.append(element('span', {}, label, ' ', element('small', { textContent: term })), element('small', { textContent: note }), control);
    return row;
  }

  #select(words, value, values, onchange) {
    const select = element('select', { ariaLabel: say(words[0], words[1]), ariaDescription: say(words[2], '') }, ...values.map(([v, name]) => new Option(name, v)));
    select.value = value;
    select.onchange = () => onchange(select.value);
    return this.#choice(words, select);
  }

  async #show() {
    const { core, options } = this.#page.program();
    const cores = versions.map((v) => [v, v === newest ? `${v}（標準）` : v]);
    if (!versions.includes(core)) cores.unshift([core ?? '', core ? `${core}（このページにありません）` : 'ありません']);
    const rows = [this.#select(['土台のソフト', say('mcx-arduino-coreの版', 'コア（mcx-arduino-core）'), '前の版でしか動かないときに、変えます。'], core ?? '', cores, (v) => this.#set({ core: v }))];
    if (say(false, true)) {
      const only = element('output', { className: 'only', textContent: BOARD_NAME }); // so far
      only.dataset.icon = 'board';
      rows.unshift(this.#choice(['', 'ボード'], only));
    }
    const { options: menus } = await coreInfo(versions.includes(core) ? core : newest).catch(() => ({ options: {} }));
    for (const [menu, { label, term, values, note }] of Object.entries(MENUS)) {
      const choices = Object.keys(menus[menu] ?? {});
      if (!choices.length) continue;
      const now = choices.includes(options[menu]) ? options[menu] : choices[0];
      rows.push(this.#select([label, term, note], now, choices.map((v) => [v, values[v] ?? menus[menu][v]]), (v) => {
        const { [menu]: old, ...rest } = this.#page.program().options;
        this.#set({ options: v === choices[0] ? rest : { ...rest, [menu]: v } });
      }));
    }
    const at = [...$('choices').querySelectorAll('select')].indexOf(document.activeElement);
    $('choices').replaceChildren(...rows);
    if (at >= 0) $('choices').querySelectorAll('select')[at]?.focus(); // the one that has just been used
    $('usual').hidden = !unusual({ core, options });
    $('choices-note').textContent = core && newest && compareVersions(newest, core) > 0 ? `${say('土台のソフト', 'コア')}の新しい版${newest}があります。`
      : say('ふだんは、変えなくて大丈夫です。', '選んだものは、このスケッチに保存されます。');
    await this.#showMade();
  }

  /** What has come of the build: the sizes, the files, and all that the tools say. While it goes on, the last ones stay there, faded */
  async #showMade() {
    const { core } = this.#page.program();
    if (!versions.includes(core)) { this.#showResult({ says: say('この版の部品がないので、作れません。', 'このコアの部品がないので、ビルドできません。') }); return; }
    $('made-text').textContent = say('作っています…', 'ビルドしています…');
    for (const link of $('downloads').children) link.removeAttribute('href');
    $('usage').classList.add('old');
    const { result, current } = await this.#page.build();
    if (!current()) return; // something else has been chosen meanwhile
    this.#showResult({ ...result, says: result.code === 0 ? '' : result.says ?? say('直す所があるので、まだ作れません。', 'エラーがあるので、ビルドできません。') });
  }

  #showResult({ usage, files = {}, log = '', says = '', hidden = [], libraries = [] }) {
    $('made-text').textContent = says;
    $('usage').classList.remove('old');
    $('usage').replaceChildren(...Object.entries({ flash: ['プログラムの大きさ', 'フラッシュ'], ram: ['使うメモリー', 'RAM'] }).flatMap(([kind, [name, term]]) => {
      const { used, size } = usage?.[kind] ?? { used: 0, size: 1 };
      return [
        element('span', {}, say(name, term), say(' ', ''), say(element('small', { textContent: term }), '')),
        element('meter', { max: size, high: 0.9 * size, optimum: 0, value: used, ariaLabel: say(name, term) }),
        element('span', { textContent: usage ? `${Math.round(100 * used / size)}%` : '–' }),
        element('small', { textContent: usage ? `${used.toLocaleString()} / ${size.toLocaleString()}バイト` : '' }),
      ];
    }));
    for (const link of this.#links.splice(0)) URL.revokeObjectURL(link);
    $('downloads').replaceChildren(...['.elf', '.bin'].map((kind) => {
      const link = element('a', { textContent: kind });
      const file = Object.keys(files).find((name) => name.endsWith(kind));
      if (!file) return link; // without an address it cannot be pressed
      this.#links.push(URL.createObjectURL(new Blob([files[file]])));
      return Object.assign(link, { href: this.#links.at(-1), download: file, title: file, ariaLabel: `${file}をダウンロード` });
    }));
    $('made-libraries').hidden = !libraries.length;
    $('made-libraries').textContent = `使ったライブラリ: ${libraries.join('、')}`;
    const text = [...hidden.map((n) => `${n}は、${say('足した', '追加した')}ものでなく、コアに同梱のものを使います。\n`), log ?? ''].join('').trim();
    const warnings = (text.match(/^[\w.-]+:\d+:\d+: warning: /gm) ?? []).length;
    $('made-log').querySelector('summary').textContent = `${say('くわしい出力', 'コンパイラーの出力')}${warnings ? say(`（注意${warnings}件）`, `（警告${warnings}件）`) : ''}`;
    $('made-log').querySelector('pre').textContent = text || 'まだありません。';
  }
}
