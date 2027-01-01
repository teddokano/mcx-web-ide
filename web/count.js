// How often the page is opened, counted by GoatCounter: the address of a picture of one dot says the language,
// the view, and the site that somebody came from. No script of another site, no cookie, nothing of the sketch.
// Its address is put together here, so what is after the # of the page's own (a shared sketch) stays out of it

/** The code of the site at goatcounter.com, as in https://<code>.goatcounter.com. '' counts nothing, and nothing is said of it */
const COUNTER = 'mcx-web-ide';
const HOME = 'https://teddokano.github.io/mcx-web-ide/';

/** Only the published page counts: no copy of somebody else, none on one's own computer, no trial of the next release, no test, no frame */
export const isCounted = ({ code = COUNTER, address = location.href, framed = parent !== window, automatic = navigator.webdriver } = {}) =>
  Boolean(code) && address.startsWith(HOME) && !address.startsWith(`${HOME}next/`) && !framed && !automatic;

/** @param {{ code?: string, language: string, mode: string, from?: string }} visit from: the page before this one */
export function dotOf({ code = COUNTER, language, mode, from = document.referrer }) {
  const site = from.split(/[?#]/)[0];
  const path = `/ide/${language}/${mode}`;
  return `https://${code}.goatcounter.com/count?${new URLSearchParams({ p: path, t: `mcx-web-ide (${language}, ${mode})`, r: site.startsWith(HOME) ? '' : site, rnd: Math.random().toString(36).slice(2, 8) })}`;
}

/** Its server drops a connection now and then, so it is tried again: the same visitor counts once in 8 hours */
export function count(visit, tries = 5) {
  if (!isCounted() || !tries) return;
  const dot = new Image();
  dot.referrerPolicy = 'no-referrer';
  dot.onerror = () => setTimeout(count, 3000, visit, tries - 1);
  dot.src = dotOf(visit);
}

/** What says that it is counted is seen only where it is */
for (const note of document.querySelectorAll('.counted')) note.hidden = !isCounted();
