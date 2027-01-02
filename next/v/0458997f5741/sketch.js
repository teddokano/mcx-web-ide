// Turns a sketch into C++, as arduino-cli does: its .ino files one after another, Arduino.h on
// top, and a prototype for each function, so that a function can be called above the place where
// it is written.
// Not covered: functions with default arguments and templates get no prototype.

// Blanks out comments, strings and preprocessor lines, keeping every position
function mask(src) {
  const blank = (s) => s.replace(/[^\n]/g, ' ');
  return src.replace(
    /\/\*[\s\S]*?\*\/|\/\/[^\n]*|R"([^()\\\s]*)\([\s\S]*?\)\1"|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'|^[ \t]*#(?:\\\r?\n|[^\n])*/gm,
    (m, _delim, at) => {
      // The ' in 1'000'000 opens no character literal
      if (m[0] === "'" && /[0-9a-fA-F]/.test(src[at - 1] ?? '')) return m;
      return blank(m);
    });
}

/** @param {[string, string][]} files name and text of each .ino, the sketch's own first */
export function inoToCpp(files) {
  let src = '';
  const parts = files.map(([name, text]) => {
    src += `#line 1 "${name}"\n`;
    const part = { name, at: src.length };
    src += `${text}\n`;
    return part;
  });
  const text = mask(src);
  const line = (at) => {
    const part = parts.findLast((p) => p.at <= at);
    return `#line ${src.slice(part.at, at).split('\n').length} "${part.name}"\n`;
  };
  const found = [];
  let depth = 0;
  let start = 0; // of the statement being read, outside any braces
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '{') {
      if (depth++ === 0) {
        const at = start + text.slice(start, i).search(/\S|$/);
        const m = /^([\w\s:<>,*&\[\]]*[\s*&>])([A-Za-z_]\w*)\s*\(([^{};=]*)\)\s*(?:noexcept\s*)?$/.exec(text.slice(at, i));
        if (m && !/^(?:template|struct|class|union|enum|namespace|typedef|using)\b/.test(m[1]))
          found.push({ at, proto: src.slice(at, i).trim().replace(/\s*\n\s*/g, ' ') });
      }
    } else if (c === '}') {
      if (depth > 0 && --depth === 0) start = i + 1;
    } else if (c === ';' && depth === 0) {
      start = i + 1;
    }
  }
  const head = '#include <Arduino.h>\n';
  if (found.length === 0) return head + src;
  const first = found[0].at;
  // A #line needs a line of its own
  const before = src.slice(0, first);
  return head + before + (/(^|\n)[ \t]*$/.test(before) ? '' : '\n')
    + found.map((f) => line(f.at) + f.proto + ';\n').join('')
    + line(first) + src.slice(first);
}
