import { KINDS, READABLE, SOURCE, isCode } from './kinds.js';
import { say } from './lang.js';
import { PROJECT, foldersIn } from './project.js';

// Sketches in folders on the computer, as Arduino IDE keeps them: <name>/<name>.ino and the
// files beside it and in its folders. Uses the File System Access API (Chrome and Edge).

export const NAME = /^[A-Za-z0-9_][\w.-]{0,62}$/;

/** What is wrong with the name for a folder, to be told; '' when nothing is */
export function wrongName(name) {
  if (!name) return say('name.empty');
  if (/[^\w.-]/.test(name)) return say('name.wrongLetters', { letters: say('name.letters') });
  if (/^[.-]/.test(name)) return say('name.wrongStart');
  return NAME.test(name) ? '' : say('name.long');
}

/** Without a kind it is an .ino, as in the Arduino IDE */
export const withKind = (name) => (/^[^./]+\.?$/.test(name) ? `${name.replace('.', '')}.ino` : name);

/** The same for a file that is to be added to those @param {string[]} others */
export function wrongFile(name, others) {
  const parts = name.split('/');
  const wrong = parts.map(wrongName).find(Boolean);
  if (wrong) return wrong;
  const [kind] = /\.[^.]*$/.exec(parts.at(-1)) ?? [''];
  if (parts.length > 1 && parts[0] === 'build') return say('name.build');
  if (parts.length > 1 && ['', '.', '.ino'].includes(kind)) return say('name.inFolder');
  if (!SOURCE.test(name)) return say('name.kind', { kind, kinds: KINDS.map((k) => `.${k}`).join(' ') });
  const [low, ...all] = [name, ...others].map((f) => f.toLowerCase());
  return all.some((f) => f === low || f.startsWith(`${low}/`) || low.startsWith(`${f}/`)) ? say('name.taken', { name }) : '';
}

const MUCH = 300_000; // bytes of a file that is no code
const TOO_MUCH = 1_000_000; // and of all of them

const supported = () => {
  if (!('showDirectoryPicker' in window)) throw new Error(say('folder.notHere'));
};

/** Has somebody choose a folder. @throws in words when the browser is not allowed to let them, by its settings or by those who manage the computer */
export async function chooseFolder(options) {
  try {
    return await window.showDirectoryPicker({ mode: 'readwrite', ...options });
  } catch (error) {
    throw error.name === 'NotAllowedError' && !/activation/i.test(error.message) ? new Error(say('folder.refused')) : error;
  }
}

/**
 * Reads a sketch's folder. project: the text of its sketch.yaml, or null; left: the files that it is better not to
 * touch, as saving would spoil them (they are not UTF-8), as they are too much for the browser to keep, or for their names
 * @returns {Promise<{ name: string, files: Record<string, string>, project: string | null, projectFile: string, folder: FileSystemDirectoryHandle, left: string[] }>}
 */
export async function readSketch(folder) {
  const main = `${folder.name}.ino`;
  if (!READABLE.test(main)) throw new Error(say('folder.wrongName', { name: folder.name }));
  const missing = () => new Error(say('folder.noMain', { name: folder.name, file: main }));
  // Before all that may be in it is read
  await folder.getFileHandle(main).catch((e) => { throw e.name === 'NotFoundError' ? missing() : e; });
  const left = [];
  const files = {};
  const projects = {};
  let words = 0;
  const projectFile = () => PROJECT.find((f) => f in projects) ?? PROJECT[0];
  async function read(from, prefix) {
    const all = [];
    for await (const [last, handle] of from.entries()) if (!last.startsWith('.')) all.push([last, handle]);
    all.sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }));
    if (prefix && all.some(([last]) => last === 'build.options.json')) return; // of arduino-cli's own
    for (const [last, handle] of all) {
      const path = prefix + last;
      if (handle.kind === 'directory' || prefix && last.endsWith('.ino')) continue;
      const into = READABLE.test(path) ? files : PROJECT.includes(path) ? projects : null;
      if (!into) {
        if (KINDS.includes(last.split('.').at(-1))) left.push(path);
        continue;
      }
      const file = await handle.getFile();
      if (into === files && !isCode(path)) {
        if (file.size > MUCH || words + file.size > TOO_MUCH) { left.push(path); continue; }
        words += file.size;
      }
      try { into[path] = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()); } catch { left.push(path); }
    }
    // The copies of libraries are no part of the sketch
    const apart = ['build', ...foldersIn(projects[projectFile()] ?? null)];
    for (const [last, handle] of all) if (handle.kind === 'directory' && !apart.includes(prefix + last)) await read(handle, `${prefix}${last}/`);
  }
  await read(folder, '');
  const needed = [main, ...PROJECT].find((f) => left.includes(f));
  if (needed) throw new Error(say('folder.notUtf8', { file: needed }));
  if (!(main in files)) throw missing();
  // The main file, the other code, that in folders, and then the words
  const order = (f) => (f === main ? 0 : !isCode(f) ? 3 : f.includes('/') ? 2 : 1);
  const names = Object.keys(files).sort((a, b) => order(a) - order(b) || a.localeCompare(b, 'en', { numeric: true }));
  return { name: folder.name, files: Object.fromEntries(names.map((f) => [f, files[f]])), project: projects[projectFile()] ?? null, projectFile: projectFile(), folder, left };
}

/** All files of a folder inside another, as path -> contents; null when it is not there */
export async function readFolder(parent, path) {
  const found = [];
  const walk = async (folder, prefix) => {
    for await (const [name, handle] of folder.entries()) {
      if (name.startsWith('.')) continue;
      if (handle.kind === 'directory') await walk(handle, `${prefix}${name}/`);
      else found.push([prefix + name, handle]);
    }
  };
  try {
    let folder = parent;
    for (const part of path.split('/').filter((p) => p && p !== '.')) folder = await folder.getDirectoryHandle(part);
    await walk(folder, '');
  } catch (error) {
    if (['NotFoundError', 'TypeMismatchError', 'TypeError'].includes(error.name)) return null; // TypeError: ".."
    throw error;
  }
  return new Map(await Promise.all(found.map(async ([name, handle]) => [name, new Uint8Array(await (await handle.getFile()).arrayBuffer())])));
}

/** @param {FileSystemDirectoryHandle | null} [place] where to begin to look for it */
export async function openSketch(place = null) {
  supported();
  return readSketch(await chooseFolder({ id: 'sketch', ...(place ? { startIn: place } : {}) }));
}

export async function writeFiles(folder, files) {
  for (const [path, data] of Object.entries(files)) {
    const dirs = path.split('/');
    const name = dirs.pop();
    let into = folder;
    for (const d of dirs) into = await into.getDirectoryHandle(d, { create: true });
    const out = await (await into.getFileHandle(name, { create: true })).createWritable();
    await out.write(data);
    await out.close();
  }
}

/**
 * Saves into the folder the sketch came from, or into a new one inside a folder to be chosen.
 * @param {(name: string) => boolean} mayReplace asked when the new folder is there already
 * @param {{ place?: FileSystemDirectoryHandle | null, chosen?: (parent: FileSystemDirectoryHandle) => void }} [where]
 * place: the folder for a new one, else it is asked for, and chosen() is told of it
 * @returns {Promise<FileSystemDirectoryHandle | null>} null when not saved
 */
export async function saveSketch({ name, files, folder }, mayReplace, { place = null, chosen } = {}) {
  if (folder?.name !== name) {
    supported();
    const parent = place ?? await chooseFolder({ id: 'sketchbook' });
    const exists = await parent.getDirectoryHandle(name).then(() => true, (e) => {
      if (e.name === 'NotFoundError') return false;
      throw e;
    });
    if (exists && !mayReplace(name)) return null;
    folder = await parent.getDirectoryHandle(name, { create: true });
    if (!place) chosen?.(parent);
  }
  await writeFiles(folder, files);
  return folder;
}
