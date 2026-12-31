// The examples for a first try, in their order: what to look at on the board, and what to change next.
// They need nothing but the board. Each sketch is in examples/<language>/<name>/, and what is said of it in
// lang/<language>.json: lessons.<name>.title, .about and .look, which is what there is to see
import { LANGUAGES, language, say, sayIn } from './lang.js';

/** tries: by name, what tells whether the change has been made; code is without comments and strings, text is all of it */
export const LESSONS = {
  BlinkSerial: { tries: { faster: (code) => !/delay\(500\)/.test(code), red: (code) => !/LED_BUILTIN/.test(code) }, next: 'ButtonLed' },
  ButtonLed: { tries: { other: (code) => !/\bSW2\b/.test(code) }, next: 'TemperatureGraph' },
  TemperatureGraph: { tries: { often: (code) => !/delay\(200\)/.test(code) }, next: 'ColorBySerial' },
  ColorBySerial: { tries: { yellow: (code, text) => /'y'/.test(text) }, next: null },
};

async function lessonIn(language, name) {
  const response = await fetch(`./examples/${language}/${name}/${name}.ino`);
  if (!response.ok) throw new Error(say('lessons.notLoaded', { status: response.status }));
  return response.text();
}
export const lessonFiles = async (name) => ({ [`${name}.ino`]: await lessonIn(language(), name) });

/** What a new program begins with */
export const empty = () => `void setup() {
  // ${say('lessons.emptySetup')}

}

void loop() {
  // ${say('lessons.emptyLoop')}

}
`;

const plain = (text) => text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
const comment = (line) => /\/\/ .*$/.exec(line)?.[0];

/** What a lesson says in one language and in another: the lines that differ, those next to each other in one; then the comments alone */
function differences(old, now) {
  const [was, is] = [old, now].map((text) => text.split('\n'));
  const lines = [];
  const comments = [];
  was.forEach((line, i) => {
    if (line === is[i]) return;
    if (i && was[i - 1] !== is[i - 1]) lines.push(lines.pop().map((text, n) => `${text}\n${[line, is[i]][n]}`));
    else lines.push([line, is[i]]);
    if (comment(line) && comment(is[i])) comments.push([comment(line), comment(is[i])]);
  });
  return [...lines.map(([a, b]) => [`^${plain(a)}$`, b]), ...comments.map(([a, b]) => [`${plain(a)}$`, b])];
}

/**
 * A program that began as a lesson, or as empty(), in the language of the page: what is still as it was
 * there, line by line. All that somebody has written stays
 * @template {import('./programs.js').Program} P @param {P} program @returns {Promise<P>} the same one when there is nothing to do
 */
export async function inThisLanguage(program) {
  const main = `${program.name}.ino`;
  const { [main]: code } = program.files;
  const lesson = program.from in LESSONS ? program.from : null;
  if (!lesson && (program.folder || program.project !== null)) return program; // it is from somebody's folder
  let text = code;
  let { title } = program;
  try {
    for (const other of Object.keys(LANGUAGES).filter((l) => l !== language())) {
      const swaps = lesson ? differences(await lessonIn(other, lesson), await lessonIn(language(), lesson)) : [];
      for (const key of ['lessons.emptySetup', 'lessons.emptyLoop']) swaps.push([`// ${plain(await sayIn(other, key))}$`, `// ${await sayIn(language(), key)}`]);
      for (const [old, now] of swaps) text = text.replace(new RegExp(old, 'gm'), () => now);
      const called = lesson ? `lessons.${lesson}.title` : 'shelf.newTitle';
      const now = await sayIn(language(), called);
      title = title.replace(new RegExp(`^${plain(await sayIn(other, called))}(?= \\d+$|$)`), () => now);
    }
  } catch {
    return program; // without a connection
  }
  return text === code && title === program.title ? program : { ...program, title, files: { ...program.files, [main]: text } };
}
