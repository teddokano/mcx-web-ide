import { PROJECT } from './project.js';

// Sketches in folders on the computer, as Arduino IDE keeps them: <name>/<name>.ino and the
// files beside it. Uses the File System Access API (Chrome and Edge).

export const SOURCE = /^[A-Za-z0-9_][\w.-]*\.(ino|h|hpp|cpp|c)$/;
export const NAME = /^[A-Za-z0-9_][\w.-]{0,62}$/;

const supported = () => {
  if (!('showDirectoryPicker' in window)) throw new Error('このブラウザーではフォルダーを開けません。PCのChromeかEdgeで開いてください。');
};

/**
 * Reads a sketch's folder. project: the text of its sketch.yaml, or null
 * @returns {Promise<{ name: string, files: Record<string, string>, project: string | null, projectFile: string, folder: FileSystemDirectoryHandle }>}
 */
export async function readSketch(folder) {
  const files = {};
  const projects = {};
  for await (const [name, handle] of folder.entries()) {
    if (handle.kind !== 'file') continue;
    const into = SOURCE.test(name) ? files : PROJECT.includes(name) ? projects : null;
    if (into) into[name] = await (await handle.getFile()).text();
  }
  if (!(`${folder.name}.ino` in files))
    throw new Error(`「${folder.name}」はスケッチのフォルダーではありません（${folder.name}.ino がありません）。`);
  const projectFile = PROJECT.find((f) => f in projects) ?? PROJECT[0];
  return { name: folder.name, files, project: projects[projectFile] ?? null, projectFile, folder };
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
