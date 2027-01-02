// The programs that somebody has made, all kept in the browser: there is nothing to save, and
// opening one never loses another
import { language, say } from './lang.js';

export const KEY = 'mcx-web-ide.programs';
const NOW = 'mcx-web-ide.current';

/**
 * @typedef {object} Program
 * @property {string} id
 * @property {string} title for people
 * @property {string} name for files: <name>.ino
 * @property {Record<string, string>} files
 * @property {string} [board] as in boards.js; those from before there were others have none
 * @property {string | null} from the example that it was, or null
 * @property {boolean} kept false: an example that nobody has changed, which is not in the list
 * @property {number} updated
 * @property {FileSystemDirectoryHandle} [folder] where it has been opened from or saved to; not kept here
 * @property {{ files: Record<string, string>, project: string | null, mine: string | null, copies: string[] }} [disk] what
 *   the folder had then: see agent.js; not kept here either
 */

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; }
}

/** Another tab may have written meanwhile: only this program is changed */
function write(change) {
  const all = read();
  change(all);
  localStorage.setItem(KEY, JSON.stringify(all));
}

/** The one of this tab, else the last one of any */
export function current() {
  const all = read();
  return all[sessionStorage.getItem(NOW)] ?? all[localStorage.getItem(NOW)] ?? null;
}

/** @throws when there is no room */
export function keep(program) {
  const { folder, disk, ...rest } = program;
  write((all) => {
    for (const [id, p] of Object.entries(all)) if (!p.kept && id !== program.id) delete all[id];
    all[program.id] = rest;
  });
  sessionStorage.setItem(NOW, program.id);
  localStorage.setItem(NOW, program.id);
}

export const remove = (id) => write((all) => { delete all[id]; });

/** Back again, after remove() */
export const restore = ({ folder, disk, ...rest }) => write((all) => { all[rest.id] = rest; });

/** As it is kept now: another tab may have changed it @returns {Program | null} */
export const stored = (id) => read()[id] ?? null;

/** @returns {Program[]} the latest first */
export const list = () => Object.values(read()).filter((p) => p.kept).sort((a, b) => b.updated - a.updated);

/** @returns {string} the title, with a number when there is one of that title */
export function freeTitle(title) {
  const taken = new Set(list().map((p) => p.title));
  if (!taken.has(title)) return title;
  let n = 2;
  while (taken.has(`${title} ${n}`)) n++;
  return `${title} ${n}`;
}

/** @returns {string} a name as the Arduino IDE gives them: sketch_dec31a */
export function freeName() {
  const now = new Date();
  const start = `sketch_${['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'][now.getMonth()]}${now.getDate()}`;
  const taken = new Set(list().flatMap((p) => [p.title, p.name]));
  for (let i = 0; ; i++) {
    const name = `${start}${String.fromCharCode(97 + i % 26)}${i < 26 ? '' : Math.floor(i / 26)}`;
    if (!taken.has(name)) return name;
  }
}

/** @returns {Program} */
export const make = (parts) => ({
  id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
  core: null, options: {}, libraries: [], project: null, projectFile: 'sketch.yaml', from: null, kept: false, updated: Date.now(), ...parts,
});

export function whenText(time) {
  const minutes = Math.floor((Date.now() - time) / 60000);
  if (minutes < 1) return say('shelf.justNow');
  if (minutes < 60) return say('shelf.minutes', { n: minutes });
  const date = new Date(time);
  if (date.toDateString() === new Date().toDateString()) return say('shelf.today', { time: `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}` });
  return date.toLocaleDateString(language(), { month: 'short', day: 'numeric' });
}
