// The name and the number of this page, and the way to an earlier release of it. Each release stays at an
// address of its own, <the page>/<number>/; the page itself is always the newest. notes/RELEASES.md
// What is to become the next one can be tried at <the page>/next/. notes/REMOTE.md
import { RELEASE, SITE, TRIAL } from './config.js';
import { compareVersions } from './library.js';
import { language, say } from './lang.js';

const NAME = 'mcx-web-ide';
const $ = (id) => document.getElementById(id);
const element = (tag, properties, ...children) => {
  const e = Object.assign(document.createElement(tag), properties);
  e.append(...children);
  return e;
};

/** Where the page is, whichever release is in use: it is the one to give to others */
export const home = () => (SITE ? new URL(SITE, import.meta.url) : new URL('./', location.href)).href;

/** @type {{ number: string, date: string | null, what: Record<string, string> }[]} the newest first. Those that came after this one are there too */
let releases = [];
let wrong = null;
/** The trial that is there now, which may have come after this one: the browser keeps a page for some minutes */
let trial = null;

async function get(name, from) {
  const response = await fetch(new URL(name, from), { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response.json();
}

async function read() {
  try {
    const [there, its] = await Promise.all([get('releases.json', home()), TRIAL && get('trial.json', new URL('../../', import.meta.url)).catch(() => null)]);
    trial = its;
    releases = there.filter((r) => r.number !== its?.number).sort((a, b) => compareVersions(b.number, a.number));
    if (its) releases.unshift({ ...its, date: null }); // first, whatever its number
    wrong = null;
  } catch (error) {
    wrong = error.message; // without a connection, say
  }
}

const number = () => $('release').querySelector('button'); // next to the name, which leads to the source
const mine = () => RELEASE ?? releases[0]?.number ?? '';
export const releaseNow = () => (TRIAL ? `${mine()} (trial ${TRIAL})` : mine());
const old = () => !TRIAL && releases.length > 0 && releases[0].number !== mine();
const later = () => TRIAL !== null && trial !== null && trial.commit !== TRIAL;

/** In the language of the page, which may have changed */
export function showRelease() {
  number().textContent = mine();
  if (!RELEASE && releases[0]?.date === null) number().append(` (${say('release.unpublished')})`); // the page as it is being made
  if (TRIAL) number().append(` (${say('release.trial', { commit: TRIAL })})`);
  if (later()) number().append(' ', element('span', { className: 'old', textContent: say('release.later') }));
  if (old()) number().append(' ', element('span', { className: 'old', textContent: say('release.old', { number: releases[0].number }) }));
  $('release-title').textContent = NAME;
}

function row(release, busy) {
  const { number, date, what } = release;
  const now = TRIAL && trial ? release === releases[0] : number === mine();
  const newest = releases.find((r) => r.date)?.number;
  const use = element('button', {
    type: 'button', textContent: say('release.use'), ariaLabel: say('release.useOne', { number }), disabled: busy(),
    onclick: () => { location.href = number === newest ? home() : new URL(`${number}/`, home()).href; },
  });
  return element('li', {},
    element('div', { className: 'about' },
      element('strong', { textContent: number }), ' ',
      element('small', { className: 'quiet', textContent: [number === newest && say('release.newest'), date ? new Date(`${date}T00:00`).toLocaleDateString(language(), { dateStyle: 'medium' }) : now && TRIAL ? say('release.trial', { commit: TRIAL }) : say('release.unpublished')].filter(Boolean).join(' · ') }),
      element('p', { textContent: what[language()] ?? what.en })),
    now && later() ? element('button', { type: 'button', textContent: say('release.reload'), disabled: busy(), onclick: () => location.reload() })
      : now ? element('span', { className: 'quiet', textContent: say('release.now') }) : SITE ? use : ''); // there are no others here
}

/** @param {() => boolean} busy whether the page must not be left now */
export async function startRelease(busy) {
  const show = () => {
    $('release-list').replaceChildren(...releases.map((r) => row(r, busy)));
    $('release-note').textContent = wrong ? say('release.failed', { error: wrong }) : !SITE ? say('release.local') : TRIAL ? say('release.trialNote') : releases.length < 2 ? say('release.only') : busy() ? say('release.busy') : '';
  };
  number().onclick = async () => {
    show();
    $('releases').showModal();
    await read(); // another may have come since
    showRelease();
    show();
  };
  await read();
  showRelease();
}
