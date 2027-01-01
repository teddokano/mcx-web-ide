// A library as Arduino defines it: which of its files count, how they are laid out, and which
// library a header is taken from when two have it.

import { READABLE, isCode } from './kinds.js';
import { say } from './lang.js';

const TEXT = new TextDecoder();
const ASIDE = /^(examples?|extras?|docs?|tests?|images?|\..*)$/i; // folders at the top that are no code
const NOT_CODE = /\.(png|jpe?g|gif|bmp|svg|ico|pdf|zip|gz|docx?|xlsx?|mp[34]|wav|ttf|otf|stl|step|sch|brd|kicad_\w+|a|o|elf|hex|bin|exe)$/i;
const SOURCE = /\.(c|cpp|cc|cxx|S)$/;
const HEADER = /\.(h|hpp|hh|hxx)$/;

/** To be raised when more is taken from the same files: those that are kept are then made anew when they are added */
export const MADE = 2;

/** The folder it gets in the build and in a sketch's folder */
export const folderOf = (name) => name.replace(/[^\w.-]+/g, '_').replace(/^\.+/, '_');

/** What a library.properties says */
export const properties = (text) => Object.fromEntries(text.split(/\r?\n/)
  .filter((line) => /^[^#=]+=/.test(line))
  .map((line) => { const i = line.indexOf('='); return [line.slice(0, i).trim(), line.slice(i + 1).trim()]; }));

const list = (value) => (value ?? '').split(',').map((v) => v.trim()).filter(Boolean);

/** An archive has it all in one folder; that is where library.properties, or failing that a header, is */
function placeIn(paths) {
  const shallow = (test) => paths.filter(test).sort((a, b) => a.split('/').length - b.split('/').length)[0];
  const mark = shallow((p) => /(^|\/)library\.properties$/.test(p)) ?? shallow((p) => HEADER.test(p));
  if (!mark) throw new Error(say('library.notOne'));
  return { mark, base: mark.slice(0, mark.lastIndexOf('/') + 1).replace(/(^|\/)src\/$/, '$1') };
}

/** Those of the paths that makeLibrary() has a use for */
export function neededIn(paths) {
  const { base } = placeIn(paths);
  return paths.filter((path) => {
    if (!path.startsWith(base)) return false;
    const rel = path.slice(base.length);
    const [first, ...more] = rel.split('/');
    if (more.length && /^examples?$/i.test(first)) return isCode(rel.replace(/\.pde$/, '.ino'));
    return !first.startsWith('.') && !(more.length && ASIDE.test(first)) && !NOT_CODE.test(rel);
  });
}

/**
 * @param {Map<string, Uint8Array>} entries the files of an archive or a folder
 * @param {{ name: string, version: string }} [fallback] for a library without library.properties
 */
export function makeLibrary(entries, fallback = null) {
  const paths = [...entries.keys()].filter((p) => !p.startsWith('__MACOSX/'));
  const { mark, base } = placeIn(paths);

  const files = {};
  const examples = {};
  const isSketch = (dirs) => ['ino', 'pde'].some((kind) => entries.has(`${base}${dirs.join('/')}/${dirs.at(-1)}.${kind}`));
  for (const path of paths) {
    if (!path.startsWith(base)) continue;
    const rel = path.slice(base.length);
    const dirs = rel.split('/').slice(0, -1);
    if (/^examples?$/i.test(dirs[0] ?? '')) {
      // The nearest folder above it that is a sketch's
      let depth = dirs.length;
      while (depth > 1 && !isSketch(dirs.slice(0, depth))) depth--;
      // .pde: what an .ino was called before Arduino 1.0
      const file = rel.split('/').slice(depth).join('/').replace(/\.pde$/, '.ino');
      if (depth > 1 && !(path.endsWith('.pde') && entries.has(path.replace(/\.pde$/, '.ino'))) && isCode(file) && READABLE.test(file)) (examples[dirs[depth - 1]] ??= {})[file] = TEXT.decode(entries.get(path));
    } else if (!(dirs.length && ASIDE.test(dirs[0])) && !NOT_CODE.test(rel)) files[rel] = entries.get(path);
  }
  for (const [name, sketch] of Object.entries(examples)) if (!(`${name}.ino` in sketch)) delete examples[name];

  const info = files['library.properties'] ? properties(TEXT.decode(files['library.properties'])) : {};
  const name = info.name || fallback?.name || base.split('/').at(-2) || mark.split('/').at(-1).replace(HEADER, '');
  const recursive = 'library.properties' in files && Object.keys(files).some((f) => f.startsWith('src/'));
  return {
    name, version: info.version || fallback?.version || '0.0.0',
    include: recursive ? 'src' : '',
    sources: Object.keys(files).filter((f) => SOURCE.test(f)
      && (recursive ? f.startsWith('src/') : !f.includes('/') || /^utility\/[^/]+$/.test(f))).sort(),
    headers: Object.keys(files).filter((f) => HEADER.test(f))
      .map((f) => (recursive ? f.replace(/^src\//, '') : f)).filter((f) => !f.includes('/')),
    architectures: list(info.architectures).length ? list(info.architectures) : ['*'],
    depends: list(info.depends).map((d) => d.replace(/\s*\(.*$/, '')),
    archive: info.dot_a_linkage === 'true',
    precompiled: !['', 'false', undefined].includes(info.precompiled),
    files, examples, made: MADE,
  };
}

/** How well a library fits a header: arduino-cli's rule. The higher one is taken */
export function priority({ name, architectures, bundled }, header) {
  const simple = (s) => s.toLowerCase().replaceAll('_', ' ');
  const wanted = simple(header.replace(/\.[^.]*$/, ''));
  const [real, folder] = [simple(name), simple(folderOf(name))];
  let points = architectures.includes('mcx') ? 1010 : architectures.includes('*') ? 1000 : 0;
  if (real === wanted && folder === wanted) points += 700;
  else if (real === wanted || folder === wanted) points += 600;
  else if (folder.startsWith(wanted)) points += 300;
  else if (folder.endsWith(wanted)) points += 200;
  else if (folder.includes(wanted)) points += 100;
  return points + (bundled ? 2 : 3);
}

/** <0, 0, >0. 1.0 is 1.0.0, and 1.1.0-beta comes before 1.1.0 */
export function compareVersions(a, b) {
  const parts = (v) => {
    const [, numbers, pre] = /^([\d.]*)(?:-([^+]*))?/.exec(v);
    return { n: numbers.split('.').map(Number), pre: pre ?? '' };
  };
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if ((x.n[i] ?? 0) !== (y.n[i] ?? 0)) return (x.n[i] ?? 0) - (y.n[i] ?? 0);
  if (!x.pre || !y.pre) return (x.pre ? 0 : 1) - (y.pre ? 0 : 1);
  return x.pre.localeCompare(y.pre, 'en', { numeric: true });
}

/** Whether a version meets a dependency's condition, as in ">=1.2.0 && <2.0.0" */
export function satisfies(version, condition) {
  if (!condition) return true;
  return condition.split('||').some((all) => all.split('&&').every((one) => {
    const [, op, wanted] = /^[\s(]*(\^|~|[<>]=?|=)?\s*([^\s()]+)[\s)]*$/.exec(one) ?? [];
    if (!wanted) throw new Error(say('library.condition', { condition }));
    const order = compareVersions(version, wanted);
    const [major, minor] = [version, wanted].map((v) => v.split('.')).reduce((v, w) => [v[0] === w[0], v[0] === w[0] && v[1] === w[1]]);
    return { '=': order === 0, '>=': order >= 0, '<=': order <= 0, '>': order > 0, '<': order < 0, '^': order >= 0 && major, '~': order >= 0 && minor }[op ?? '='];
  }));
}
