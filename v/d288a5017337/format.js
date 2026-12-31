// Puts the code in order, with LLVM's clang-format (tools/make_format.py). It is fetched when it is
// first asked for
import { load } from './assets.js';
import { say } from './lang.js';

/** Only spaces and the ends of lines change. The includes keep their order, and nothing is cut to a width */
const STYLE = JSON.stringify({
  BasedOnStyle: 'LLVM',
  IndentWidth: 2,
  ColumnLimit: 0,
  SortIncludes: 'Never',
  ReflowComments: 'Never',
  SpacesInLineCommentPrefix: { Minimum: 0, Maximum: -1 }, // code that is switched off stays as it is
  FixNamespaceComments: false,
  SpacesBeforeTrailingComments: 2,
  IndentCaseLabels: true,
  EmptyLineBeforeAccessModifier: 'Leave',
  MaxEmptyLinesToKeep: 2,
  KeepEmptyLines: { AtStartOfBlock: true, AtEndOfFile: true, AtStartOfFile: true },
  AllowShortFunctionsOnASingleLine: 'All',
  AllowShortIfStatementsOnASingleLine: 'AllIfsAndElse',
  AllowShortLoopsOnASingleLine: true,
  AllowShortBlocksOnASingleLine: 'Always',
  AllowShortCaseLabelsOnASingleLine: true,
  AllowShortEnumsOnASingleLine: false,
  AlignEscapedNewlines: 'DontAlign',
});

let tool = null;
async function start() {
  const [{ createFormatter }, module] = await Promise.all([
    import('./format/clang-format.js'),
    load('format/clang-format.wasm').then((response) => WebAssembly.compileStreaming(response)),
  ]);
  return createFormatter(module);
}

/** Without what may change: the spaces, and in a macro the \ that joins two lines */
const bare = (text) => text.replace(/\\\r?\n|\s+/g, '');

/** @param {string} code of one file @returns {Promise<string>} the same, in order */
export async function format(code) {
  tool ??= start();
  try {
    const result = (await tool).format(code, 'sketch.cpp', STYLE);
    if (bare(result) !== bare(code)) throw new Error(say('note.tidyMore'));
    return result;
  } catch (error) {
    tool = null; // after a failed download, or in a state that nobody knows: from the beginning next time
    throw error;
  }
}
