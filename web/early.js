// Before anything is drawn: the colours that have been chosen, as theme.js has kept them. Not a module, as those come later
try {
  const { theme, styles } = JSON.parse(localStorage.getItem('mcx-web-ide.theme')) ?? {};
  const now = theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme ?? 'light';
  document.documentElement.dataset.theme = now;
  for (const [name, value] of Object.entries(styles?.[now] ?? {})) document.documentElement.style.setProperty(name, value);
} catch { /* damaged, or not allowed to: the usual ones */ }
