// The versions of the core that this page has for each board, and what comes with each of them
import { BOARDS, USUAL_BOARD } from './boards.js';
import { say } from './lang.js';
import { compareVersions } from './library.js';

const all = Object.fromEntries(await Promise.all(Object.keys(BOARDS).map(async (board) => {
  const versions = await fetch(`./sdk/${board}/versions.json`).then((r) => (r.ok ? r.json() : [])).catch(() => []);
  return [board, versions.sort(compareVersions).reverse()];
})));

/** @returns {string[]} the newest first */
export const versionsOf = (board) => all[board] ?? [];

/** The newest release, which a new program gets */
export const newestOf = (board) => versionsOf(board).find((v) => !v.includes('-')) ?? versionsOf(board)[0] ?? null;

/** Those that a program can be built for here */
export const boards = Object.keys(BOARDS).filter((board) => versionsOf(board).length);

const known = new Map();

/**
 * @returns {Promise<{ examples: Record<string, object>, options: Record<string, Record<string, string>>, libraries: string[] }>}
 * its examples by group, the board's menus with the choices of each (the first is the usual one), and the names of its libraries
 */
export function coreInfo(version, board = USUAL_BOARD) {
  const which = `${board}/${version}`;
  if (!known.has(which)) {
    const info = (async () => {
      const response = await fetch(`./sdk/${which}.examples.json.gz`);
      if (!response.ok) throw new Error(say('load.core', { version, status: response.status }));
      return JSON.parse(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).text());
    })();
    known.set(which, info);
    info.catch(() => known.delete(which)); // it may go well the next time
  }
  return known.get(which);
}

/** The boards' menus that can be chosen from here, with the choices that make_sdk.py has built the core for: the first is the usual one */
export const MENUS = { opt: ['o2', 'os'], eeprom: ['on', 'off'] };

/** Of the options, those that the board has */
export const optionsFor = (board, options) => Object.fromEntries(Object.entries(options).filter(([menu]) => BOARDS[board].menus.includes(menu)));
