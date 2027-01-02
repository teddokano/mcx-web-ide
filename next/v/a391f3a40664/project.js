// sketch.yaml, the project file of arduino-cli: the core's version, the board's options and the
// libraries that a sketch is built with. Only those are read and written, line by line, so that the rest of the file stays
// as it is.
import { say } from './lang.js';

const PACKAGE = 'nxp:mcx';
const INDEX = 'https://raw.githubusercontent.com/teddokano/mcx-arduino-core/main/package_nxp_mcx_index.json';
const PLATFORM = new RegExp(`^(\\s*-\\s*platform:\\s*["']?${PACKAGE})(?:\\s*\\(([^)]*)\\))?(["']?\\s*(?:#.*)?)$`);

// "- Name (1.0.0)", "- dependency: Name (1.0.0)" for one that another needs, "- dir: path" for a copy
const LIBRARY = /^(\s*-\s+)(dependency:\s*)?["']?([^"'():]+?)\s*\(([^()]+)\)["']?(\s*(?:#.*)?)$/;
const FOLDER = /^(\s*-\s+)dir:\s*(.+)$/;

export const PROJECT = ['sketch.yaml', 'sketch.yml'];

const indent = (line) => /^\s*/.exec(line)[0].length;
const blank = (line) => /^\s*(#.*)?$/.test(line);
const plain = (value) => value.replace(/\s+#.*$/, '').trim().replace(/^(["'])(.*)\1$/, '$2');

/**
 * The profiles: name, fqbn, the number of the line that has the core's version (at), of the fqbn's
 * (board), of the last line, of "libraries:", and of its items
 */
function read(text, board) {
  const lines = text.split(/\r?\n/);
  const top = lines.findIndex((l) => /^profiles:/.test(l));
  const profiles = [];
  let depth = null;
  let key = null;
  for (let i = top + 1; top >= 0 && i < lines.length; i++) {
    const line = lines[i];
    if (blank(line)) continue;
    if (indent(line) === 0) break;
    depth ??= indent(line);
    if (indent(line) === depth) {
      profiles.push({ name: plain(line.trim().replace(/:\s*(#.*)?$/, '')), fqbn: null, board: null, at: null, last: i, libraries: null, items: [] });
      key = null;
      continue;
    }
    const profile = profiles.at(-1);
    profile.last = i;
    key = /^\s*(\w+):/.exec(line)?.[1] ?? key;
    if (/^\s*libraries:/.test(line)) profile.libraries = i;
    else if (key === 'libraries' && /^\s*-\s/.test(line)) profile.items.push(i);
    const fqbn = /^\s*fqbn:\s*(.+)$/.exec(line);
    if (fqbn) { profile.fqbn = plain(fqbn[1]); profile.board = i; }
    if (PLATFORM.test(line)) profile.at = i;
  }
  const chosen = lines.map((l) => /^default_profile:\s*(.+)$/.exec(l)).find(Boolean);
  const mine = profiles.filter((p) => p.at !== null && `${p.fqbn}:`.startsWith(`${PACKAGE}:${board}:`));
  return {
    lines, top, depth, profiles, chosen: chosen ? plain(chosen[1]) : null,
    profile: mine.find((p) => chosen && p.name === plain(chosen[1])) ?? mine[0] ?? null,
  };
}

/**
 * @param {string[]} boards those that are known here
 * @returns {string | null} the one that the file is for: that of its default profile, or the first of these in it
 */
export function boardOf(text, boards) {
  if (text === null) return null;
  const found = boards.map((board) => ({ board, ...read(text, board) })).filter((b) => b.profile);
  return found.find((b) => b.profile.name === b.chosen)?.board ?? found.sort((a, b) => a.profile.at - b.profile.at)[0]?.board ?? null;
}

/** @param {string} text a file that has the board's profile: see withCore @returns {string} one that boardOf() takes for this board */
export function withBoard(text, board, boards) {
  if (boardOf(text, boards) === board) return text;
  const { lines, profile } = read(text, board);
  const at = lines.findIndex((l) => /^default_profile:/.test(l));
  const line = `default_profile: ${profile.name}`;
  if (at >= 0) lines[at] = line;
  else {
    while (lines.at(-1) === '') lines.pop();
    lines.push(line, '');
  }
  return lines.join(text.includes('\r\n') ? '\r\n' : '\n');
}

/** @returns {string | null} the version of the core written in the file */
export function coreOf(text, board) {
  if (text === null) return null;
  const { lines, profile } = read(text, board);
  return profile ? PLATFORM.exec(lines[profile.at])[2]?.trim() || null : null;
}

/** @param {string | null} text the file so far @returns {string} the file with the version in it */
export function withCore(text, board, version) {
  const { lines, top, depth, profiles, profile } = read(text ?? '', board);
  if (profile) {
    lines[profile.at] = lines[profile.at].replace(PLATFORM, (_, before, old, after) => `${before} (${version})${after}`);
    return lines.join(text.includes('\r\n') ? '\r\n' : '\n');
  }
  if (top >= 0 && !/^profiles:\s*(#.*)?$/.test(lines[top])) throw new Error(say('folder.projectForm'));
  let name = board;
  for (let n = 2; profiles.some((p) => p.name === name); n++) name = `${board}_${n}`;
  const at = ' '.repeat(depth ?? 2);
  const block = [
    `${at}${name}:`,
    `${at}  fqbn: ${PACKAGE}:${board}`,
    `${at}  platforms:`,
    `${at}    - platform: ${PACKAGE} (${version})`,
    `${at}      platform_index_url: ${INDEX}`,
  ];
  if (top >= 0) lines.splice(top + 1, 0, ...block);
  else {
    while (lines.length && lines.at(-1) === '') lines.pop();
    lines.push('profiles:', ...block, '');
  }
  return lines.join(text?.includes('\r\n') ? '\r\n' : '\n');
}

const optionsIn = (fqbn) => Object.fromEntries((fqbn.split(':')[3] ?? '').split(',').filter(Boolean).map((o) => o.split('=')));

/** @returns {Record<string, string>} the options of the board's menus that are written in the file: opt=os and so on */
export function optionsOf(text, board) {
  const profile = text === null ? null : read(text, board).profile;
  return profile ? optionsIn(profile.fqbn) : {};
}

/**
 * @param {string} text a file that has the board's profile: see withCore
 * @param {string[]} menus those that are known here; the options of others stay as they are
 * @param {Record<string, string>} options those that are not the default
 */
export function withOptions(text, board, menus, options) {
  const { lines, profile } = read(text, board);
  const now = optionsIn(profile.fqbn);
  if (menus.every((m) => now[m] === options[m])) return text;
  for (const m of menus) {
    if (m in options) now[m] = options[m];
    else delete now[m];
  }
  const all = Object.entries(now).map((o) => o.join('=')).join(',');
  lines[profile.board] = lines[profile.board].replace(profile.fqbn, () => `${PACKAGE}:${board}${all && `:${all}`}`);
  return lines.join(text.includes('\r\n') ? '\r\n' : '\n');
}

/**
 * @returns {{ name?: string, version?: string, dependency?: boolean, dir?: string }[]} those of the
 * board's profile; one with a dir has no name here
 */
export function librariesOf(text, board) {
  if (text === null) return [];
  const { lines, profile } = read(text, board);
  return (profile?.items ?? []).map((i) => {
    const folder = FOLDER.exec(lines[i]);
    if (folder) return { dir: plain(folder[2]) };
    const [, , dependency, name, version] = LIBRARY.exec(lines[i]) ?? [];
    return name ? { name, version: version.trim(), ...(dependency ? { dependency: true } : {}) } : null;
  }).filter(Boolean);
}

// Where on GitHub a library is, for a gist, which cannot have the copy: a comment, as arduino-cli has no form for it
const PLACE = /^# github: (.+@[0-9a-f]{40})$/;
/** @param {string | null} text @returns {string[]} <owner>/<repository>/<path>@<commit> */
export const placesIn = (text) => (text ?? '').split(/\r?\n/).map((line) => PLACE.exec(line)?.[1]).filter(Boolean);
/** @param {string | null} text @param {string[]} places instead of those that are there */
export function withPlaces(text, places) {
  if (!text || (!places.length && !placesIn(text).length)) return text;
  const lines = text.split(/\r?\n/).filter((line) => !PLACE.test(line));
  while (lines.at(-1) === '') lines.pop();
  return [...lines, ...places.map((p) => `# github: ${p}`), ''].join('\n');
}

/** The folders of the copies, for any board @param {string | null} text */
export const foldersIn = (text) => (text ?? '').split(/\r?\n/).map((line) => FOLDER.exec(line)).filter(Boolean)
  .map((m) => plain(m[2]).replace(/^(?:\.\/)+|\/+$/g, ''));

/** @param {string} text a file that has the board's profile: see withCore @returns {string} */
export function withLibraries(text, board, libraries) {
  const { lines, profile } = read(text, board);
  const item = (l) => (l.dir ? `dir: ${l.dir}` : `${l.dependency ? 'dependency: ' : ''}${l.name} (${l.version})`);
  const left = [...libraries];
  const gone = new Set();
  for (const i of profile.items) {
    const folder = FOLDER.exec(lines[i]);
    const library = LIBRARY.exec(lines[i]);
    if (!folder && !library) continue; // of a kind that is not known here
    const at = left.findIndex((l) => (folder ? l.dir === plain(folder[2]) : !l.dir && l.name === library[3]));
    if (at < 0) { gone.add(i); continue; }
    const [l] = left.splice(at, 1);
    if (library && (library[4].trim() !== l.version || !library[2] !== !l.dependency)) lines[i] = `${library[1]}${item(l)}${library[5]}`;
  }
  const added = [];
  let at = profile.items.at(-1) ?? profile.libraries;
  if (left.length) {
    const outer = ' '.repeat(indent(lines[profile.libraries ?? lines.findLastIndex((l, i) => i < profile.at && /^\s*platforms:/.test(l))]));
    const inner = profile.items.length ? /^\s*-\s+/.exec(lines[profile.items[0]])[0] : `${outer}  - `;
    if (profile.libraries === null) { at = profile.last; added.push(`${outer}libraries:`); }
    added.push(...left.map((l) => `${inner}${item(l)}`));
  } else if (profile.libraries !== null && gone.size === profile.items.length) gone.add(profile.libraries);
  const result = lines.flatMap((line, i) => [...(gone.has(i) ? [] : [line]), ...(i === at ? added : [])]);
  return result.join(text.includes('\r\n') ? '\r\n' : '\n');
}
