// The files that a sketch can have: those that arduino-cli takes, and .txt for notes

const CODE = ['ino', 'h', 'hpp', 'hh', 'cpp', 'cc', 'cxx', 'c', 'S', 'tpp', 'ipp'];
export const KINDS = [...CODE, 'md', 'adoc', 'json', 'txt'];

const PART = '[A-Za-z0-9_][\\w.-]*';
/** A file beside the main one; or in src, or a folder in that, where the Arduino IDE compiles all but an .ino */
export const SOURCE = new RegExp(`^(?:src/(?!.*\\.ino$)(?:${PART}/)*)?${PART}\\.(${KINDS.join('|')})$`);
/** A sketch's file in the compiler's messages, for a pattern */
export const PLACE = '(?:src/[\\w./-]+|[\\w.-]+)';

/** C++, C or assembler, and not only words or data */
export const isCode = (name) => CODE.includes(name.split('.').at(-1));
/** What the compiler is given; the others are read by these */
export const isSource = (name) => /\.(cpp|cc|cxx|c|S)$/.test(name);
/** What clang-format can put in order */
export const isC = (name) => isCode(name) && !name.endsWith('.S');
