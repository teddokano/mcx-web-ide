// The examples for a first try; boards.js has which of them a board has, in their order: what to look at on the board, and what to change next.
// They need nothing but the board. Each sketch is in examples/<language>/<name>/, and what is said of it in
// lang/<language>.json: lessons.<name>.title, .about and .look, which is what there is to see
import { BOARDS, USUAL_BOARD } from './boards.js';
import { LANGUAGES, language, say, sayIn } from './lang.js';

/** tries: by name, what tells whether the change has been made; code is without comments and strings, text is all of it */
export const LESSONS = {
  BlinkSerial: { tries: { faster: (code) => !/delay\(500\)/.test(code), red: (code) => !/LED_BUILTIN/.test(code) } },
  ButtonLed: { tries: { other: (code) => !/\bSW2\b/.test(code) } },
  TemperatureGraph: { tries: { often: (code) => !/delay\(200\)/.test(code) } },
  TiltGraph: { tries: { often: (code) => !/delay\(100\)/.test(code) } },
  ColorBySerial: { tries: { yellow: (code, text) => /'y'/.test(text) } },
};

/** The lessons that need what this board does not have, each with those of the boards that do have it */
export const lessonsElsewhere = (board, boards) => Object.keys(LESSONS).filter((name) => !BOARDS[board].lessons.includes(name))
  .map((name) => ({ name, boards: boards.filter((b) => BOARDS[b].lessons.includes(name)) })).filter((l) => l.boards.length);

/** The bus that the temperature sensor is on, in the code of a lesson */
const onBus = (text, board) => { const bus = BOARDS[board].thermometer; return bus ? text.replace(/\bWire1?\b(?!\.h)/g, bus) : text; };

async function lessonIn(language, name, board) {
  const response = await fetch(`./examples/${language}/${name}/${name}.ino`);
  if (!response.ok) throw new Error(say('lessons.notLoaded', { status: response.status }));
  const text = await response.text();
  return name === 'TemperatureGraph' ? onBus(text, board) : text;
}
export const lessonFiles = async (name, board = USUAL_BOARD) => ({ [`${name}.ino`]: await lessonIn(language(), name, board) });

/** The files of a program that began as a lesson, for another board */
export const filesFor = ({ from, files }, board) => (from === 'TemperatureGraph' ? Object.fromEntries(Object.entries(files).map(([f, text]) => [f, onBus(text, board)])) : files);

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
      const swaps = lesson ? differences(await lessonIn(other, lesson, program.board ?? USUAL_BOARD), await lessonIn(language(), lesson, program.board ?? USUAL_BOARD)) : [];
      for (const key of ['lessons.emptySetup', 'lessons.emptyLoop']) swaps.push([`// ${plain(await sayIn(other, key))}$`, `// ${await sayIn(language(), key)}`]);
      for (const [old, now] of swaps) text = text.replace(new RegExp(old, 'gm'), () => now);
      const called = lesson ? `lessons.${lesson}.title` : 'shelf.newTitle';
      const now = await sayIn(language(), called);
      title = title.replace(new RegExp(`^${plain(await sayIn(other, called))}(?= \\d+$|$)`), () => now);
    }
    if (lesson && !program.kept) text = await lessonIn(language(), lesson, program.board ?? USUAL_BOARD); // nobody has changed it, but a release may have
  } catch {
    return program; // without a connection
  }
  return text === code && title === program.title ? program : { ...program, title, files: { ...program.files, [main]: text } };
}
