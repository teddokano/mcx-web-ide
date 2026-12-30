// What the page shows and how large, kept in the browser: the sizes that are dragged, the wide
// editor, and the panels with what is seldom needed
//
// In a large enough window the editor is on the left and the rest on the right, and both fill the
// window; in a small one, and with the wide editor, all is in one column (see classic.css)

const $ = (id) => document.getElementById(id);
const KEY = 'layout';
const LEAST = 80; // pixels
const NARROWEST = 300;
const layout = { heights: {}, panels: {}, wide: false };
try { Object.assign(layout, JSON.parse(localStorage.getItem(KEY))); } catch { /* damaged: as at first */ }

function keep() {
  try { localStorage.setItem(KEY, JSON.stringify(layout)); } catch { /* it is only for the next time */ }
}

// ---- heights, and the width of the column on the right

/** The column on the right is as wide as this, or as tall as this what is above the handle */
const across = (name) => name === 'side';
const variable = (name) => (across(name) ? '--side-width' : `--${name}-height`);

/** null: as classic.css has it, or for the wide editor as the window has it */
function setHeight(name, height) {
  if (height === null) delete layout.heights[name];
  else layout.heights[name] = Math.round(across(name) ? Math.min(Math.max(NARROWEST, height), window.innerWidth * 0.6) : Math.max(LEAST, height));
  showHeights();
}

/** The wide editor takes the window but for what is around it and the card with the buttons to build */
function roomForEditor() {
  const [edit, write] = document.querySelectorAll('.card');
  const editor = $('editor').offsetHeight;
  return Math.max(240, window.innerHeight - (edit.offsetHeight - editor) - write.offsetHeight - 40);
}

function showHeights() {
  const { style } = document.documentElement;
  for (const { dataset: { sizes: name } } of document.querySelectorAll('.handle')) {
    const height = layout.heights[name] ?? (name === 'editor' && layout.wide ? roomForEditor() : null);
    if (height === null) style.removeProperty(variable(name));
    else style.setProperty(variable(name), `${height}px`);
  }
}

for (const handle of document.querySelectorAll('.handle')) {
  const name = handle.dataset.sizes;
  const now = () => (across(name) ? $('side').offsetWidth : handle.previousElementSibling.offsetHeight);
  const [less, more] = across(name) ? ['ArrowRight', 'ArrowLeft'] : ['ArrowUp', 'ArrowDown'];
  handle.title = `ドラッグで${across(name) ? '幅' : '高さ'}を変える（ダブルクリックで元に戻す）`;
  handle.onpointerdown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); // no text gets selected on the way
    handle.setPointerCapture(e.pointerId);
    const at = (event) => (across(name) ? -event.pageX : event.pageY);
    const start = now() - at(e);
    handle.onpointermove = (move) => setHeight(name, start + at(move));
    handle.onlostpointercapture = () => { handle.onpointermove = null; keep(); };
  };
  handle.ondblclick = () => { setHeight(name, null); keep(); };
  handle.onkeydown = (e) => {
    const step = { [less]: -40, [more]: 40 }[e.key];
    if (!step) return;
    e.preventDefault();
    setHeight(name, now() + step);
    keep();
  };
}

// ---- the wide editor

function showWide() {
  document.body.classList.toggle('wide', layout.wide);
  $('wide').textContent = layout.wide ? '元の大きさ' : '広げる';
  $('wide').setAttribute('aria-pressed', layout.wide);
  showHeights();
}

$('wide').onclick = () => {
  layout.wide = !layout.wide;
  delete layout.heights.editor;
  showWide();
  keep();
  if (layout.wide) document.querySelector('.card').scrollIntoView({ block: 'start' });
};
window.addEventListener('resize', showHeights);

// ---- the panels

const listeners = [];
/** Calls it when a panel is opened or closed. */
export const onPanel = (listener) => { listeners.push(listener); };
export const isOpen = (name) => !$(`${name}-more`).hidden;

function showPanel(name, open) {
  $(`${name}-more`).hidden = !open;
  document.querySelector(`[aria-controls=${name}-more]`).setAttribute('aria-expanded', open);
  if (layout.wide) showHeights();
  for (const listener of listeners) listener(name);
}

/** Opens one because something in it is needed now; the next visit does not start with it. */
export function openPanel(name, focus = null) {
  if (!isOpen(name)) showPanel(name, true);
  if (focus) $(focus)?.focus();
}

for (const button of document.querySelectorAll('.more-button')) {
  const name = button.getAttribute('aria-controls').replace(/-more$/, '');
  button.onclick = () => {
    showPanel(name, !isOpen(name));
    layout.panels[name] = isOpen(name);
    keep();
  };
  showPanel(name, layout.panels[name] === true);
}

/** After what is around the editor has changed its height */
export const fit = () => { if (layout.wide) showHeights(); };

showWide();
