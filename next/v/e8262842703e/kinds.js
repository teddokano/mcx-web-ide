// The files that a sketch can have: those that arduino-cli takes, and .txt for notes

const CODE = ['ino', 'h', 'hpp', 'hh', 'cpp', 'cc', 'cxx', 'c', 'S', 'tpp', 'ipp'];
export const KINDS = [...CODE, 'md', 'adoc', 'json', 'txt'];

// arduino-cli reads all folders of a sketch but build, and an .ino only beside the main one
const inFolders = (part) => new RegExp(`^(?!build/|.*/.*\\.ino$)(?:${part}/)*${part}\\.(${KINDS.join('|')})$`);
/** The files that can be made here, with their folders: the Arduino IDE has the same rule for names */
export const SOURCE = inFolders('[A-Za-z0-9_][\\w.-]*');
/** Those that can be read: with any name that all systems can have, and the compiler's messages */
export const READABLE = inFolders('[^./\\\\:*?"<>|\\x00-\\x1f][^/\\\\:*?"<>|\\x00-\\x1f]*');

/** C++, C or assembler, and not only words or data */
export const isCode = (name) => CODE.includes(name.split('.').at(-1));
const TO_COMPILE = /\.(cpp|cc|cxx|c|S)$/;
/** What the compiler is given: beside the main file and in src. The others are only there for an #include */
export const isSource = (path) => TO_COMPILE.test(path) && (!path.includes('/') || path.startsWith('src/'));
export const isLeftOut = (path) => TO_COMPILE.test(path) && !isSource(path);
/** What clang-format can put in order */
export const isC = (name) => isCode(name) && !name.endsWith('.S');
