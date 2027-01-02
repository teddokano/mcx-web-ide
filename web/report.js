// When something does not work: what somebody else has to know of it, as a text to copy. Nothing is sent from here
import { element } from './ai.js';
import { BOARDS } from './boards.js';
import { amount, language, say } from './lang.js';
import { roundTime, slowEdge } from './slow.js';

const $ = (id) => document.getElementById(id);
const MUCH = 6000; // letters of the output, from the start: the first error counts
const LAST = 2000; // of what the board sent, to the end
const fenced = (text) => { const fence = '`'.repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map((m) => m[0].length + 1))); return `${fence}\n${text.trim()}\n${fence}`; };

/** The browser and the system, as far as it says */
export async function browser() {
  const data = navigator.userAgentData;
  const speed = `; WebAssembly test ${roundTime().toFixed(1)} ns${slowEdge() ? ' (slow: the security setting of Edge, builds take long)' : ''}`;
  if (!data) return navigator.userAgent + speed;
  const { platformVersion = '', architecture, fullVersionList } = await data.getHighEntropyValues(['platformVersion', 'architecture', 'fullVersionList']).catch(() => ({}));
  const all = (fullVersionList ?? data.brands).filter((b) => !/not.?a.?brand/i.test(b.brand));
  const named = all.filter((b) => b.brand !== 'Chromium'); // it is in all of those
  const system = data.platform === 'Windows' && parseInt(platformVersion, 10) > 0 ? [`Windows ${parseInt(platformVersion, 10) >= 13 ? 11 : 10}`] : [data.platform, platformVersion];
  return `${(named.length ? named : all).map((b) => `${b.brand} ${b.version}`).join(', ')}; ${[...system, architecture].filter(Boolean).join(' ')}${speed}`;
}

/** In English, but for what the page itself says: whoever reads it may have another language */
export class ReportDialog {
  #page;
  #browser = '';

  /**
   * @param {{ now: () => { release: string, view: string, program: object, board: string, says: string, output: string, heard: string, secrets: string[] } }} page
   * secrets: what must not be in it, as the serial numbers of the boards
   */
  constructor(page) {
    this.#page = page;
    for (const id of ['report-what', 'report-heard', 'report-code']) $(id).oninput = () => this.#show();
    $('report-copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(this.#text());
        this.#tell(say('report.copied'));
      } catch (error) {
        this.#tell(say('ai.notCopied', { error: error.message }), true);
        $('report-text').open = true; // to be copied by hand
      }
    };
  }

  async open() {
    this.#browser ||= await browser();
    this.#show();
    $('report').showModal();
  }

  #tell(text, wrong = false) { $('report-copied').textContent = text; $('report-copied').classList.toggle('wrong', wrong); }

  #text() {
    const { release, view, program, board, says, output, heard, secrets } = this.#page.now();
    const { options, core, libraries, files } = program;
    const part = (heading, text) => (text.trim() ? [`### ${heading}\n\n${fenced(text)}`] : []);
    const text = [
      $('report-what').value.trim() || `(${say('report.whatHint')})`,
      [
        `mcx-web-ide ${release} (${language()}, ${view})`,
        `${BOARDS[program.board].name}, ${board}; core ${core}${Object.entries(options).map(([k, v]) => `, ${k}=${v}`).join('')}`,
        ...(libraries.length ? [`Libraries: ${libraries.map((l) => `${l.name} ${l.version}`).join(', ')}`] : []),
        `Browser: ${this.#browser}`,
        `The page says: ${says}`,
      ].map((l) => `- ${l}`).join('\n'),
      ...part('Output', output.length > MUCH ? `${output.slice(0, MUCH)}\n…` : output),
      ...($('report-heard').checked ? part('From the board', heard.slice(-LAST)) : []),
      ...($('report-code').checked ? Object.entries(files).flatMap(([file, code]) => part(file, code)) : []),
    ].join('\n\n');
    return `${secrets.filter(Boolean).reduce((all, secret) => all.replaceAll(secret, '****'), text)}\n`;
  }

  #show() {
    this.#tell('');
    const text = this.#text();
    $('report-heard').parentElement.hidden = !this.#page.now().heard.trim();
    $('report-text').replaceChildren(
      element('summary', { textContent: say('ai.see', { n: amount(text.length) }) }),
      element('pre', { tabIndex: 0, textContent: text }));
  }
}
