// Sketches in folders on the computer, as Arduino IDE keeps them: <name>/<name>.ino and the
// files beside it. Uses the File System Access API (Chrome and Edge).

export const SOURCE = /^[A-Za-z0-9_][\w.-]*\.(ino|h|hpp|cpp|c)$/;
export const NAME = /^[A-Za-z0-9_][\w.-]{0,62}$/;

const supported = () => {
  if (!('showDirectoryPicker' in window)) throw new Error('このブラウザーではフォルダーを開けません。PCのChromeかEdgeで開いてください。');
};

/** Reads a sketch's folder. @returns {Promise<{ name: string, files: Record<string, string>, folder: FileSystemDirectoryHandle }>} */
export async function readSketch(folder) {
  const files = {};
  for await (const [name, handle] of folder.entries())
    if (handle.kind === 'file' && SOURCE.test(name)) files[name] = await (await handle.getFile()).text();
  if (!(`${folder.name}.ino` in files))
    throw new Error(`「${folder.name}」はスケッチのフォルダーではありません（${folder.name}.ino がありません）。`);
  return { name: folder.name, files, folder };
}

export async function openSketch() {
  supported();
  return readSketch(await window.showDirectoryPicker({ id: 'sketch', mode: 'readwrite' }));
}

export async function writeFiles(folder, files) {
  for (const [name, text] of Object.entries(files)) {
    const out = await (await folder.getFileHandle(name, { create: true })).createWritable();
    await out.write(text);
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
