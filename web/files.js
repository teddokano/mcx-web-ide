import { KINDS, SOURCE, isCode } from './kinds.js';
import { PROJECT } from './project.js';

// Sketches in folders on the computer, as Arduino IDE keeps them: <name>/<name>.ino and the
// files beside it and in src. Uses the File System Access API (Chrome and Edge).

export const NAME = /^[A-Za-z0-9_][\w.-]{0,62}$/;
export const LETTERS = '半角の英字と数字、「_」「-」「.」';

/** What is wrong with the name for a folder, to be told; '' when nothing is */
export function wrongName(name) {
  if (!name) return '名前を入れてください。';
  if (/[^\w.-]/.test(name)) return `名前に使えるのは、${LETTERS}だけです。`;
  if (/^[.-]/.test(name)) return '名前のはじめは、英字、数字、「_」のどれかにしてください。';
  return NAME.test(name) ? '' : '名前が長すぎます。63文字までにしてください。';
}

/** Without a kind it is an .ino, as in the Arduino IDE */
export const withKind = (name) => (/^[^./]+\.?$/.test(name) ? `${name.replace('.', '')}.ino` : name);

/** The same for a file that is to be added to those @param {string[]} others */
export function wrongFile(name, others) {
  const parts = name.split('/');
  if (parts.length > 1 && parts[0] !== 'src') return '使えるフォルダーは、「src」だけです（例: src/sensor.h）。';
  const wrong = parts.map(wrongName).find(Boolean);
  if (wrong) return wrong;
  const [kind] = /\.[^.]*$/.exec(parts.at(-1)) ?? [''];
  if (parts.length > 1 && ['', '.', '.ino'].includes(kind)) return '「src」の中のファイルには、「.cpp」や「.h」などの種類を付けてください。「.ino」は使えません。';
  if (!SOURCE.test(name)) return `「${kind}」のファイルは作れません。使える種類: ${KINDS.map((k) => `.${k}`).join(' ')}`;
  const [low, ...all] = [name, ...others].map((f) => f.toLowerCase());
  return all.some((f) => f === low || f.startsWith(`${low}/`) || low.startsWith(`${f}/`)) ? `「${name}」は、もうあります。別の名前にしてください。` : '';
}

const MUCH = 300_000; // bytes of a file that is no code

const supported = () => {
  if (!('showDirectoryPicker' in window)) throw new Error('このブラウザーではフォルダーを開けません。PCのChromeかEdgeで開いてください。');
};

/**
 * Reads a sketch's folder. project: the text of its sketch.yaml, or null; left: the files that it is better not to
 * touch, as saving would spoil them (they are not UTF-8), as they are too much for the browser to keep, or for their names
 * @returns {Promise<{ name: string, files: Record<string, string>, project: string | null, projectFile: string, folder: FileSystemDirectoryHandle, left: string[] }>}
 */
export async function readSketch(folder) {
  const left = [];
  const files = {};
  const projects = {};
  async function read(from, prefix) {
    for await (const [last, handle] of from.entries()) {
      const name = prefix + last;
      if (last.startsWith('.')) continue;
      if (handle.kind === 'directory') {
        if (prefix || last === 'src') await read(handle, `${name}/`);
        continue;
      }
      const into = SOURCE.test(name) ? files : PROJECT.includes(name) ? projects : null;
      if (!into) {
        if (KINDS.includes(last.split('.').at(-1)) && !(prefix && last.endsWith('.ino'))) left.push(name);
        continue;
      }
      const file = await handle.getFile();
      if (into === files && !isCode(name) && file.size > MUCH) { left.push(name); continue; }
      try { into[name] = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()); } catch { left.push(name); }
    }
  }
  await read(folder, '');
  const needed = [`${folder.name}.ino`, ...PROJECT].find((f) => left.includes(f));
  if (needed) throw new Error(`${needed}の文字コードがUTF-8ではないので、開けません。UTF-8で保存し直してください。`);
  if (!(`${folder.name}.ino` in files))
    throw new Error(`「${folder.name}」はスケッチのフォルダーではありません（${folder.name}.ino がありません）。`);
  const projectFile = PROJECT.find((f) => f in projects) ?? PROJECT[0];
  // The main file, the other code, that in src, and then the words
  const order = (f) => (f === `${folder.name}.ino` ? 0 : !isCode(f) ? 3 : f.includes('/') ? 2 : 1);
  const names = Object.keys(files).sort((a, b) => order(a) - order(b) || a.localeCompare(b, 'en', { numeric: true }));
  return { name: folder.name, files: Object.fromEntries(names.map((f) => [f, files[f]])), project: projects[projectFile] ?? null, projectFile, folder, left };
}

/** All files of a folder inside another, as path -> contents; null when it is not there */
export async function readFolder(parent, path) {
  const files = new Map();
  const walk = async (folder, prefix) => {
    for await (const [name, handle] of folder.entries()) {
      if (name.startsWith('.')) continue;
      if (handle.kind === 'directory') await walk(handle, `${prefix}${name}/`);
      else files.set(prefix + name, new Uint8Array(await (await handle.getFile()).arrayBuffer()));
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
  return files;
}

export async function openSketch() {
  supported();
  return readSketch(await window.showDirectoryPicker({ id: 'sketch', mode: 'readwrite' }));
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
 * @returns {Promise<FileSystemDirectoryHandle | null>} null when not saved
 */
export async function saveSketch({ name, files, folder }, mayReplace) {
  if (folder?.name !== name) {
    supported();
    const parent = await window.showDirectoryPicker({ id: 'sketchbook', mode: 'readwrite' });
    const exists = await parent.getDirectoryHandle(name).then(() => true, (e) => {
      if (e.name === 'NotFoundError') return false;
      throw e;
    });
    if (exists && !mayReplace(name)) return null;
    folder = await parent.getDirectoryHandle(name, { create: true });
  }
  await writeFiles(folder, files);
  return folder;
}
