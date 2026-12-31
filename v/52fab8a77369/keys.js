// The keys. They are those of the Arduino IDE, for what this page can do too; B is that of VS Code. notes/VIEWS.md has the list

export const mac = /^Mac/.test(navigator.platform);

/** In a window of its own the browser leaves all of them to the page; in a tab it keeps a few for itself */
const ownWindow = matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)');
export const inOwnWindow = () => ownWindow.matches;
export const onWindowChange = (then) => ownWindow.addEventListener('change', then);

/** With Ctrl, or ⌘ on a Mac */
const KEYS = {
  run: 'U', save: 'S', find: 'F', tidy: 'T', monitor: 'Shift+M',
  verify: 'R', open: 'O', new: 'N', addFile: 'Shift+N', findNext: 'G', findPrevious: 'Shift+G', findSelected: 'E',
  rail: 'B', libraries: 'Shift+I', settings: 'Shift+B', view: ',', nextFile: 'Alt+ArrowRight', previousFile: 'Alt+ArrowLeft',
};
const ALWAYS = ['run', 'save', 'find', 'tidy', 'monitor']; // the others only for those who want them: they replace the browser's own
const BROWSERS = ['tidy', 'new', 'addFile'];

export const key = (k) => (mac ? `${k.startsWith('Shift+') ? '⇧' : ''}⌘${k.replace('Shift+', '')}` : `Ctrl+${k}`);

/** How to show the key for something; '' when there is none now */
export function hint(name, all) {
  if (!all && !ALWAYS.includes(name)) return '';
  if (BROWSERS.includes(name) && !inOwnWindow()) return name !== 'tidy' ? '' : mac ? '⌃T' : 'Shift+Alt+F';
  return key(KEYS[name]);
}

/** Has the arrows go from one button of a menu to the next */
export function walk(menu) {
  menu.addEventListener('keydown', (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const all = [...menu.querySelectorAll('button:enabled')];
    all.at((all.indexOf(document.activeElement) + step) % all.length)?.focus();
  });
}

/** @returns {string | undefined} what a keydown asks for */
export function pressed(e, all) {
  if (e.isComposing) return undefined;
  // For the tabs of a browser. On a Mac Alt makes another letter of F
  if (e.shiftKey && e.altKey && !e.metaKey && !e.ctrlKey && e.code === 'KeyF') return 'tidy';
  const letter = /^[ -~]$/.test(e.key) ? e.key.toUpperCase() : e.key.length === 1 ? e.code.replace(/^Key/, '') : e.key; // kana
  const whole = `${e.altKey ? 'Alt+' : ''}${e.shiftKey ? 'Shift+' : ''}${letter}`;
  // On a Mac Ctrl moves the cursor in a text: only T is taken from it
  if (mac && e.ctrlKey && !e.metaKey) return whole === 'T' ? 'tidy' : undefined;
  if (mac ? !e.metaKey || e.ctrlKey : !e.ctrlKey || e.metaKey) return undefined;
  if (whole === 'Enter') return 'run';
  return Object.keys(KEYS).find((name) => KEYS[name] === whole && (all || ALWAYS.includes(name)));
}
