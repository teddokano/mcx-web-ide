// The versions of the core that this page has, and what comes with each of them
import { say } from './lang.js';
import { compareVersions } from './library.js';

export const BOARD_ID = 'frdm_mcxa153';
export const BOARD_NAME = 'FRDM-MCXA153';

/** The newest first */
export const versions = await fetch(`./sdk/${BOARD_ID}/versions.json`).then((r) => (r.ok ? r.json() : [])).catch(() => []);
versions.sort(compareVersions).reverse();

/** The newest release, which a new program gets */
export const newest = versions.find((v) => !v.includes('-')) ?? versions[0] ?? null;

const known = new Map();

/**
 * @returns {Promise<{ examples: Record<string, object>, options: Record<string, Record<string, string>>, libraries: string[] }>}
 * its examples by group, the board's menus with the choices of each (the first is the usual one), and the names of its libraries
 */
export function coreInfo(version) {
  if (!known.has(version)) {
    const info = (async () => {
      const response = await fetch(`./sdk/${BOARD_ID}/${version}.examples.json.gz`);
      if (!response.ok) throw new Error(say('load.core', { version, status: response.status }));
      return JSON.parse(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).text());
    })();
    known.set(version, info);
    info.catch(() => known.delete(version)); // it may go well the next time
  }
  return known.get(version);
}

/** The board's menus that can be chosen from here, with the choices that make_sdk.py has built the core for: the first is the usual one */
export const MENUS = { opt: ['o2', 'os'], eeprom: ['on', 'off'] };
