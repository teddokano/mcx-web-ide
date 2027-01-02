// The folder that sketches are saved into without being asked where, as the sketchbook of the Arduino IDE. There is
// none until somebody chooses one. Nothing is written there by itself: only when they save. notes/VIEWS.md
import { chooseFolder } from './files.js';
import { PLACE, folders } from './folders.js';
import { mac } from './keys.js';
import { say } from './lang.js';

const $ = (id) => document.getElementById(id);
const write = { mode: 'readwrite' };

/** Where the browser lets a page use folders at all */
export const canHave = 'showDirectoryPicker' in window;

/** @type {FileSystemDirectoryHandle | null} */
let place = null;
/** Where it is, as somebody has pasted it, for the browser tells only its name. It is only for them to read; '' when it is not known */
let path = '';
export const chosenPlace = () => place;
export const placeText = () => path || place?.name || '';
/** Its end, which tells it from others of the same name */
export function placeShort() {
  const parts = path.split(/[/\\]/).filter(Boolean);
  return parts.length > 2 ? `…/${parts.slice(-2).join('/')}` : placeText();
}

export async function startPlace() {
  if (!canHave) return;
  const kept = await folders('readonly', (s) => s.get(PLACE)).catch(() => null) ?? null;
  place = kept?.folder ?? kept; // at first there was only the folder
  path = kept?.path ?? '';
}
// Without that storage it is for this time only
const keep = () => folders('readwrite', (s) => (place ? s.put({ folder: place, path }, PLACE) : s.delete(PLACE))).catch(() => {});

/** @param {FileSystemDirectoryHandle | null} folder null: they are asked each time */
export async function setPlace(folder) {
  if (!folder || !await place?.isSameEntry(folder).catch(() => false)) path = '';
  place = folder;
  await keep();
  if ($('place').open) { show(); showPath(); }
}

/**
 * The folder, once the browser has let the page write there: it asks after each start. To be called from a click
 * @returns {Promise<FileSystemDirectoryHandle | null>} null when none has been chosen
 * @throws in words, when it cannot be used
 */
export async function usePlace() {
  if (!place) return null;
  const name = placeText();
  if ((await place.queryPermission?.(write) ?? 'granted') !== 'granted' && await place.requestPermission(write) !== 'granted') throw new Error(say('place.notAllowed', { name }));
  try {
    await place.keys().next();
  } catch (error) {
    throw error.name === 'NotFoundError' ? new Error(say('place.gone', { name, menu: say('menu.place') })) : error;
  }
  return place;
}

function show() {
  $('place-name').textContent = place ? say('note.fileName', { name: placeText() }) : say('place.none');
  $('place-choose').textContent = say(place ? 'place.another' : 'place.choose');
  $('place-forget').hidden = !place;
  $('place-where').hidden = !place;
}
function showPath() {
  $('place-path').value = path;
  $('place-path-wrong').textContent = '';
  $('place-hint').textContent = say(mac ? 'place.hintMac' : /^Win/.test(navigator.platform) ? 'place.hintWindows' : 'place.hint');
}
/** Windows puts it in quotes */
const tidy = (text) => text.trim().replace(/^(["'])(.*)\1$/, '$2').replace(/(?<=[^/\\:])[/\\]+$/, '');
$('place-path').oninput = () => {
  const text = tidy($('place-path').value);
  const plain = (name) => name.normalize('NFC').toLowerCase(); // a Mac may take its letters apart
  const good = !text || plain(text.split(/[/\\]/).at(-1)) === plain(place.name);
  $('place-path-wrong').textContent = good ? '' : say('place.pathWrong', { name: place.name });
  path = good ? text : '';
  keep();
  show();
};

export function openPlace() {
  $('place-wrong').textContent = '';
  show();
  showPath();
  $('place').showModal();
}
$('place-choose').onclick = async () => {
  $('place-wrong').textContent = '';
  try {
    await setPlace(await chooseFolder({ id: 'sketchbook', ...(place ? { startIn: place } : {}) }));
  } catch (error) {
    if (error.name !== 'AbortError') $('place-wrong').textContent = error.message;
  }
};
$('place-forget').onclick = async () => { await setPlace(null); $('place-choose').focus(); };
