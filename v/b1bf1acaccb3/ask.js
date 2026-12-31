// Asking for a name: of a file, a folder or a theme
const $ = (id) => document.getElementById(id);

/**
 * Asks for a name, and says there what is wrong with it until it is a good one
 * @param {{ title: string, label: string, hint?: string, does: string, name?: string, wrong: (name: string) => string }} about does: the button
 * @returns {Promise<string | null>} null: never mind
 */
export function askName({ title, label, hint = '', does, name = '', wrong }) {
  const dialog = $('name');
  const form = dialog.querySelector('form');
  const text = $('name-text');
  const complain = (what) => { $('name-wrong').textContent = what; text.setAttribute('aria-invalid', Boolean(what)); };
  $('name-title').textContent = title;
  form.querySelector('label').textContent = label;
  form.querySelector('button').textContent = does;
  $('name-hint').textContent = hint;
  text.value = name;
  complain('');
  text.oninput = () => complain('');
  return new Promise((done) => {
    let good = null;
    form.onsubmit = (e) => {
      e.preventDefault();
      const what = wrong(text.value.trim());
      if (what) { complain(what); text.focus(); return; }
      good = text.value.trim();
      dialog.close();
    };
    dialog.onclose = () => done(good);
    dialog.showModal();
    text.select();
  });
}
