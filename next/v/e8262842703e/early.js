// Before anything is drawn: the colours that have been chosen, as theme.js has kept them. Not a module, as those come later
try {
  const { theme, styles, mine } = JSON.parse(localStorage.getItem('mcx-web-ide.theme')) ?? {};
  const now = theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme ?? 'light';
  document.documentElement.dataset.theme = mine?.find((t) => t.id === now)?.base ?? now;
  for (const [name, value] of Object.entries(styles?.[now] ?? {})) document.documentElement.style.setProperty(name, value);
} catch { /* damaged, or not allowed to: the usual ones */ }

// The browser may offer a window of its own before main.js is there to hear of it: kept for it
addEventListener('beforeinstallprompt', (e) => { window.ownWindowOffer = e; }, { once: true });
