// What the page says is not in its code: it is in lang/<language>.json, by key. notes/LANGUAGES.md has
// how to write there and how to add a language; tools/check_lang.py finds what is missing.
// The workers say something too: they are told of the language with each question, see tongue()

/** Each by its own name, for those who can read only that one */
export const LANGUAGES = { ja: '日本語', en: 'English', zh: '简体中文' };
const KEY = 'mcx-web-ide.language';

const known = new Map(); // what has been read
let now = { language: 'ja', usual: false };
let texts = {};
let plural = null;
let swap = null; // the words that a language has others for in the usual way of saying it

function textsIn(language) {
  if (!known.has(language)) {
    const answer = fetch(new URL(`./lang/${language}.json`, import.meta.url)).then((r) => { if (r.ok) return r.json(); throw new Error(`lang/${language}.json: ${r.status}`); });
    known.set(language, answer);
    answer.catch(() => known.delete(language)); // it may go well the next time
  }
  return known.get(language);
}
const find = (all, key) => key.split('.').reduce((at, part) => at?.[part], all);

/** @param {{ language?: string, usual?: boolean }} tongue usual: in the words that those who know the Arduino IDE use */
export async function speak({ language = now.language, usual = now.usual }) {
  texts = await textsIn(language);
  now = { language, usual };
  plural = new Intl.PluralRules(language);
  swap = Object.keys(texts.usual).length ? new RegExp(Object.keys(texts.usual).join('|'), 'g') : null;
}
/** At once: the language stays */
export const speakUsual = (usual) => { now = { ...now, usual }; };
export const tongue = () => now;
export const language = () => now.language;

/**
 * An entry is a text; or two, the first in plain words and the second in the usual ones; or one for each
 * plural, chosen by the value n. {name} in it is replaced by the value of that name
 * @param {string} key such as 'guide.written' @param {Record<string, string | number>} [values]
 */
export function say(key, values = {}) {
  const entry = find(texts, key);
  const own = Array.isArray(entry);
  let text = own ? entry[Number(now.usual)] : entry;
  if (typeof text === 'object') text = text?.[plural.select(values.n)] ?? text?.other;
  if (typeof text !== 'string') { console.warn(`nothing to say for ${key}`); return key; }
  if (!own && now.usual && swap) text = text.replace(swap, (word) => texts.usual[word]);
  return text.replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all);
}

/** An entry without values in it, in plain words, in any language */
export const sayIn = async (language, key) => [find(await textsIn(language), key)].flat()[0];

/** Several names in one line */
export const list = (names) => names.join(say('list'));
/** Whole sentences, one after the other; those that are '' are left out */
export const together = (...sentences) => sentences.filter(Boolean).join(say('between'));
/** A large number, as it is written there */
export const amount = (n) => n.toLocaleString(now.language);

/** What went wrong, in words that the page has for it; other errors are the browser's or the tools' */
export class Told extends Error {}

export async function chooseLanguage(language) {
  await speak({ language });
  document.documentElement.lang = language;
  try { localStorage.setItem(KEY, language); } catch { /* only for this time */ }
}

/** The one chosen here, else the first of the browser's that there is, else English */
function first() {
  const only = document.documentElement.dataset.only; // a page that has no other: classic.html
  if (only) return only;
  let chosen = null;
  try { chosen = localStorage.getItem(KEY); } catch { /* not allowed to */ }
  return [chosen, ...navigator.languages.map((l) => l.split('-')[0])].find((l) => l in LANGUAGES) ?? 'en';
}
if (globalThis.document) { // else a worker, which is told
  await speak({ language: first() });
  document.documentElement.lang = language();
}
