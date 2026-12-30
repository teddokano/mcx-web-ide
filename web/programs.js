// The programs that somebody has made, all kept in the browser: there is nothing to save, and
// opening one never loses another
const KEY = 'mcx-web-ide.programs';
const NOW = 'mcx-web-ide.current';

/**
 * @typedef {object} Program
 * @property {string} id
 * @property {string} title for people
 * @property {string} name for files: <name>.ino
 * @property {Record<string, string>} files
 * @property {string | null} from the example that it was, or null
 * @property {boolean} kept false: an example that nobody has changed, which is not in the list
 * @property {number} updated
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
  const { folder, ...rest } = program;
  write((all) => {
    for (const [id, p] of Object.entries(all)) if (!p.kept && id !== program.id) delete all[id];
    all[program.id] = rest;
  });
  sessionStorage.setItem(NOW, program.id);
  localStorage.setItem(NOW, program.id);
}

export const remove = (id) => write((all) => { delete all[id]; });

/** Back again, after remove() */
export const restore = ({ folder, ...rest }) => write((all) => { all[rest.id] = rest; });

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

/** @returns {Program} */
export const make = (parts) => ({
  id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
  core: null, options: {}, libraries: [], project: null, projectFile: 'sketch.yaml', from: null, kept: false, updated: Date.now(), ...parts,
});

export function whenText(time) {
  const minutes = Math.floor((Date.now() - time) / 60000);
  if (minutes < 1) return 'たったいま';
  if (minutes < 60) return `${minutes}分前`;
  const date = new Date(time);
  if (date.toDateString() === new Date().toDateString()) return `今日 ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}
