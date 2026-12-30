// The list of examples to open: those for a first try, then those of the libraries and the core

import { say } from './view.js';

const $ = (id) => document.getElementById(id);

/** In web/examples/. They need nothing but the board */
const FIRST = {
  BlinkSerial: 'LEDを点滅させ、回数をパソコンに送る',
  ButtonLed: 'ボタンを押している間だけ、LEDを光らせる',
  TemperatureGraph: 'ボードの温度センサーの値を、グラフで見る',
  ColorBySerial: 'パソコンから文字を送って、LEDの色を変える',
};

/** The folders of the core's examples. The rest of its groups are its libraries */
const CORE = {
  Arduino_incompatible_API: 'このボード独自の機能',
  Arduino_compatible_API: 'コアの機能の確認用',
  release_check: 'コアの公開前の確認用',
};

export const FIRST_SKETCH = 'BlinkSerial';

export async function firstSketch(name) {
  const file = `${name}.ino`;
  const response = await fetch(`./examples/${name}/${file}`);
  if (!response.ok) throw new Error(`例を読み込めません（${response.status}）`);
  return { name, files: { [file]: await response.text() } };
}

/** What a sketch says of itself at its start: the first paragraph of its first comment, or ''. Its file's name and a line for Emacs say nothing */
export function about(code) {
  const comment = /^\s*(?:#include[^\n]*\n\s*)*(?:\/\*+([\s\S]*?)\*\/|((?:\/\/[^\n]*\n)+))/.exec(code);
  if (!comment) return '';
  const lines = (comment[1] ?? comment[2]).split('\n').map((l) => l.replace(/^\s*(?:\*|\/\/)?\s*/, '').trim())
    .map((l) => l.replace(/^\S+\.(?:pde|ino)$|^-\*-.*-\*-$/, ''));
  const text = lines.join('\n').trim().split(/\n\s*\n/)[0].replace(/\s+/g, ' ');
  return /^(@|copyright|spdx|released under)/i.test(text) ? '' : text;
}

export class ExampleList {
  #groups = [];
  #choose;

  /** @param {(open: () => Promise<{ name: string, files: Record<string, string>, libraries?: object[] }>) => Promise<boolean>} choose whether it was opened */
  constructor(choose) {
    this.#choose = choose;
    $('example-query').oninput = () => this.#show();
    $('example-close').onclick = () => $('example-dialog').close();
  }

  /** @param {{ core: Record<string, object>, added: { name: string, sketches: object, libraries: object[] }[] }} examples by name of the group, then of the sketch: its files */
  set({ core, added }) {
    const items = (sketches, { libraries = [], of = '' } = {}) => Object.entries(sketches).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).map(([name, files]) =>
      ({ name, of, about: about(files[`${name}.ino`] ?? ''), open: async () => ({ name, files, libraries }) }));
    const bundled = Object.keys(core).filter((name) => !(name in CORE));
    this.#groups = [
      { label: 'はじめてのお手本（配線なしで試せます）', usual: '基本の例（配線なしで動きます）', first: true, items: Object.entries(FIRST).map(([name, text]) => ({ name, about: text, open: () => firstSketch(name) })) },
      ...added.map(({ name, sketches, libraries }) => ({ label: `足したライブラリ: ${name}`, usual: `追加したライブラリ: ${name}`, first: true, items: items(sketches, { libraries }) })),
      { label: '同梱のライブラリ', items: bundled.flatMap((name) => items(core[name], { of: name })) },
      ...Object.keys(CORE).filter((name) => name in core).map((name) => ({ label: CORE[name], items: items(core[name]) })),
    ];
    if ($('example-dialog').open) this.#show();
  }

  /** @param {string} [text] to begin with */
  show(text = '') {
    $('example-query').value = text;
    $('example-status').textContent = '';
    this.#show();
    $('example-dialog').showModal();
  }

  #show() {
    const words = $('example-query').value.toLowerCase().split(/\s+/).filter(Boolean);
    let count = 0;
    $('example-list').replaceChildren(...this.#groups.flatMap(({ label: plain, usual = plain, first, items }) => {
      const label = say(plain, usual);
      const found = items.filter((i) => words.every((w) => `${label} ${i.of ?? ''} ${i.name} ${i.about}`.toLowerCase().includes(w)));
      if (!found.length) return [];
      count += found.length;
      const group = document.createElement('details');
      group.open = Boolean(first || words.length);
      const summary = document.createElement('summary');
      summary.append(label, Object.assign(document.createElement('span'), { className: 'quiet', textContent: `　${found.length}件` }));
      group.append(summary, ...found.map((i) => this.#item(i)));
      return [group];
    }));
    $('example-status').textContent = !words.length ? '' : count ? `${count}件` : '見つかりません。別の言葉か、英語の名前で試してください。';
  }

  #item({ name, of, about, open }) {
    const button = document.createElement('button');
    button.className = 'item';
    button.append(
      Object.assign(document.createElement('strong'), { textContent: of ? `${of} / ${name}` : name }),
      Object.assign(document.createElement('span'), { className: 'quiet', textContent: about }));
    button.onclick = async () => {
      try {
        if (await this.#choose(open)) $('example-dialog').close();
      } catch (error) {
        $('example-status').textContent = error.message;
      }
    };
    return button;
  }
}
