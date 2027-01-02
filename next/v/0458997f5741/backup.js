// All programs in one .zip, as they are kept in the browser only: each in a folder that the Arduino IDE opens too, and
// all that this page knows of them in one file, from which it takes them back
import { LESSONS } from './lessons.js';
import { say } from './lang.js';
import { PROJECT } from './project.js';
import { checked, plain } from './share.js';
import { unzip } from './zip.js';

const LIST = 'mcx-web-ide.json';
const MOST = 50 << 20; // bytes of that file

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? n >>> 1 ^ 0xedb88320 : n >>> 1; return n >>> 0; });
const crcOf = (bytes) => { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ c >>> 8; return (c ^ 0xffffffff) >>> 0; };

/** @param {[string, string][]} files path and text of each @returns {Promise<Blob>} */
export async function zip(files, now = new Date()) {
  const encoder = new TextEncoder();
  const time = [now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate()];
  const bytesOf = (signature, ...fields) => { // [value, bytes of it]
    const out = [...[0, 8, 16, 24].map((s) => signature >>> s & 255)];
    for (const [value, size] of fields) for (let i = 0; i < size; i++) out.push(value >>> 8 * i & 255);
    return new Uint8Array(out);
  };
  const parts = [];
  const ends = [];
  let at = 0;
  for (const [path, text] of files) {
    const name = encoder.encode(path);
    const data = encoder.encode(text);
    const packed = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    // Version 2.0, the name is in UTF-8, deflated
    const about = [[20, 2], [1 << 11, 2], [8, 2], [time[0], 2], [time[1], 2], [crcOf(data), 4], [packed.length, 4], [data.length, 4], [name.length, 2], [0, 2]];
    const head = bytesOf(0x04034b50, ...about);
    ends.push(bytesOf(0x02014b50, [20, 2], ...about, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), name);
    parts.push(head, name, packed);
    at += head.length + name.length + packed.length;
  }
  const size = ends.reduce((n, e) => n + e.length, 0);
  return new Blob([...parts, ...ends, bytesOf(0x06054b50, [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2])], { type: 'application/zip' });
}

/** What no system allows in the name of a folder is left out of it */
const folderOf = (title) => title.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/^[. ]+|[. ]+$/g, '') || '_';

/**
 * @param {import('./programs.js').Program[]} programs @param {(p: object) => string | null} projectOf the text of its sketch.yaml
 * @returns {Promise<Blob>}
 */
export async function packAll(programs, projectOf) {
  const files = [];
  const taken = new Set();
  for (const p of programs) {
    // The folder of a sketch has its name. Several may have the same one, so each is in another with its title
    const wanted = folderOf(p.title);
    let outer = wanted;
    for (let n = 2; taken.has(outer.toLowerCase()); n++) outer = `${wanted} ${n}`;
    taken.add(outer.toLowerCase());
    const folder = outer === p.name ? p.name : `${outer}/${p.name}`;
    const project = projectOf(p);
    for (const [file, text] of Object.entries(p.files)) files.push([`${folder}/${file}`, text]);
    if (project) files.push([`${folder}/${p.projectFile}`, project]);
  }
  const all = programs.map((p) => ({ ...plain(p), title: p.title, from: p.from, updated: p.updated, project: p.project, projectFile: p.projectFile }));
  return zip([[LIST, JSON.stringify({ programs: all }, null, 1)], ...files]);
}

/** @param {Uint8Array} bytes of such a .zip @returns {Promise<object[]>} what programs.make() takes @throws in words */
export async function unpackAll(bytes) {
  const list = (await unzip(bytes, (path) => path === LIST)).get(LIST);
  if (!list) throw new Error(say('backup.notOne'));
  if (list.length > MOST) throw new Error(say('link.large'));
  let programs = null;
  try { ({ programs } = JSON.parse(new TextDecoder().decode(list))); } catch { /* not from here */ }
  if (!Array.isArray(programs)) throw new Error(say('backup.notOne'));
  return programs.map((p) => {
    const { title, from, updated, project, projectFile } = p ?? {};
    const sketch = checked(p ?? {});
    return {
      ...sketch, kept: true,
      title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 60) : sketch.name,
      from: typeof from === 'string' && Object.hasOwn(LESSONS, from) ? from : null,
      updated: Number.isFinite(updated) ? Math.min(updated, Date.now()) : Date.now(),
      ...(typeof project === 'string' && PROJECT.includes(projectFile) ? { project, projectFile } : {}),
    };
  });
}
