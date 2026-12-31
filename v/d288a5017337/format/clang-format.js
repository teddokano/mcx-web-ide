// clang-format-binding.js
var encoder = new TextEncoder();
var decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
function byteRanges(size, ranges) {
  return ranges.map(({ offset, length = size - offset }) => {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset >= size) {
      throw new RangeError(`offset ${offset} is outside the file`);
    }
    if (!Number.isSafeInteger(length) || length < 0 || length > size - offset) {
      throw new RangeError(`invalid length ${length}, offset + length (${offset + length}) is outside the file.`);
    }
    return { start: offset, end: offset + length };
  });
}
function create(wasm, host) {
  const runtime = host.createRuntime(wasm, {
    encodeConfig: (options) => encoder.encode(JSON.stringify(options))
  });
  function run(content, { filename, ranges, ...config }) {
    const binary = content instanceof Uint8Array;
    if (!binary && typeof content !== "string") throw new TypeError("expected source text or UTF-8 bytes");
    const source = binary ? decoder.decode(content) : content;
    const request = { source, filename, config };
    if (ranges && source.length) {
      request.ranges = byteRanges(binary ? content.length : encoder.encode(source).length, ranges);
    }
    const result = runtime.invoke(request);
    if (!binary || config.mode) return result;
    return result === source ? content : encoder.encode(result);
  }
  function version() {
    return run("", { mode: "version" });
  }
  function dump_config({ style = "file", filename = "<stdin>", code = "" } = {}) {
    return run(code, { style, filename, mode: "config" });
  }
  class ClangFormat {
    #options = { style: "file", fallback: "LLVM" };
    #getOptions() {
      if (!this.#options) throw new Error("ClangFormat has been disposed");
      return this.#options;
    }
    with_style(style) {
      this.#getOptions().style = style;
      return this;
    }
    with_fallback_style(style) {
      this.#getOptions().fallback = style;
      return this;
    }
    format(content, filename = "<stdin>") {
      return run(content, { ...this.#getOptions(), filename });
    }
    format_range(content, offset, length, filename = "<stdin>") {
      const ranges = [{ offset, length: length === 0 ? void 0 : length }];
      return run(content, { ...this.#getOptions(), filename, ranges });
    }
    format_line(content, from, to, filename = "<stdin>") {
      return run(content, { ...this.#getOptions(), filename, lines: [{ from, to }] });
    }
    static version() {
      return version();
    }
    static dump_config(options) {
      return dump_config(options);
    }
    [Symbol.dispose]() {
      this.#options = null;
    }
  }
  function format(content, filename = "<stdin>", style = "LLVM") {
    return run(content, { filename, style });
  }
  function format_line_range(content, from, to, filename = "<stdin>", style = "LLVM") {
    return new ClangFormat().with_style(style).format_line(content, from, to, filename);
  }
  function format_byte_range(content, offset, length, filename = "<stdin>", style = "LLVM") {
    return new ClangFormat().with_style(style).format_range(content, offset, length, filename);
  }
  return { format, format_byte_range, format_line_range, dump_config, version, ClangFormat };
}
var clang_format_binding_default = { create };

// node_modules/@wasm-fmt/runtime/src/host.js
var FORMATTER = "wasm-fmt:bridge/formatter@0.2.0";
var HOST = "wasm-fmt:bridge/host@0.2.0";
var enc = new TextEncoder();
var dec = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
var u32 = (n) => Number.isInteger(n) && n >= 0 && n <= 4294967295;
var GuestError = class extends Error {
};
function expect(condition) {
  if (!condition) throw new Error("malformed canonical ABI response");
}
function discardAsyncResult(value) {
  if (value instanceof Promise) Promise.prototype.then.call(value, void 0, () => {
  });
}
function valid(s) {
  if (typeof s !== "string" || /[\ud800-\udfff]/u.test(s)) throw new TypeError("expected well-formed UTF-16 string");
}
function lengthOf(s) {
  if (typeof Buffer !== "undefined") return Buffer.byteLength(s, "utf8");
  let len = s.length;
  for (let i = 0; i < s.length; ++i) {
    const b = s.charCodeAt(i);
    if (b > 127) len += b < 2048 || b >= 55296 && b <= 57343 ? 1 : 2;
  }
  return len;
}
function span(input, start, end) {
  const boundary = (p) => p === input.length || (input[p] & 192) !== 128;
  if (!u32(start) || !u32(end) || start > end || end > input.length || !boundary(start) || !boundary(end))
    throw new RangeError("invalid UTF-8 byte range");
}
function rangeBytes(input, ranges) {
  if (ranges === void 0) return;
  if (!Array.isArray(ranges) || ranges.length > 536870911) throw new TypeError("invalid ranges");
  const out = new Uint8Array(ranges.length * 8);
  if (!out.length) return out;
  const view = new DataView(out.buffer);
  for (let i = 0; i < ranges.length; ++i) {
    const { start, end } = ranges[i];
    span(input, start, end);
    view.setUint32(i * 8, start, true);
    view.setUint32(i * 8 + 4, end, true);
  }
  return out;
}
var ownedMemories = /* @__PURE__ */ new WeakSet();
function createBridgeHost() {
  let memory, alloc, run, register, after, afterRegister, destroy;
  const ids = /* @__PURE__ */ new Map();
  const handles = /* @__PURE__ */ new Map();
  let state = "ready";
  let next = 1;
  let callback;
  let acceptingCallback = false;
  function drop(id) {
    const rep = ids.get(id);
    expect(rep !== void 0);
    ids.delete(id);
    destroy(rep);
  }
  const imports = {
    ["[export]" + FORMATTER]: {
      "[resource-new]config"(rep) {
        expect(state === "register" && next < 2147483648);
        ids.set(next, rep);
        return next++;
      },
      "[resource-drop]config": drop,
      "[resource-rep]config"(id) {
        expect(ids.has(id));
        return ids.get(id);
      }
    },
    [HOST]: { "format-embedded": embedded }
  };
  const bytes = (p, n) => new Uint8Array(memory.buffer, p >>> 0, n >>> 0);
  const read = (p, n) => dec.decode(bytes(p, n));
  const view = (p, n) => {
    expect((p & 3) === 0);
    return new DataView(memory.buffer, p >>> 0, n);
  };
  function send(s) {
    const n = lengthOf(s);
    if (!u32(n)) throw new RangeError("string too long for wasm32");
    if (!n) return [1, 0];
    const p = alloc(0, 0, 1, n);
    expect(enc.encodeInto(s, bytes(p, n)).written === n);
    return [p, n];
  }
  function copy(b, align = 1) {
    if (!b.length) return align;
    const p = alloc(0, 0, align, b.length);
    expect((p & align - 1) === 0);
    bytes(p, b.length).set(b);
    return p;
  }
  function stringAt(v, i) {
    return read(v.getUint32(i, true), v.getUint32(i + 4, true));
  }
  function edits(source, encoded, p, count) {
    const v = view(p, count * 16);
    if (!count) return source;
    const input = encoded ?? enc.encode(source);
    let at = 0;
    const chunks = [];
    for (let i = 0; i < count * 16; i += 16) {
      const a = v.getUint32(i, true);
      const b = v.getUint32(i + 4, true);
      span(input, a, b);
      expect(a >= at);
      chunks.push(dec.decode(input.subarray(at, a)), stringAt(v, i + 8));
      at = b;
    }
    chunks.push(dec.decode(input.subarray(at)));
    return chunks.join("");
  }
  function lift(p, source, encoded) {
    const v = view(p, 16);
    if (v.getUint8(0) === 1) return new GuestError(stringAt(v, 4));
    expect(v.getUint8(0) === 0);
    switch (v.getUint8(4)) {
      case 0:
        return source;
      case 1:
        return stringAt(v, 8);
      case 2:
        return edits(source, encoded, v.getUint32(8, true), v.getUint32(12, true));
      default:
        throw new Error("bad update tag");
    }
  }
  function embedded(s, n, f, m, hasWidth, width, out) {
    expect(acceptingCallback && m && (hasWidth === 0 || hasWidth === 1 && width !== 0));
    acceptingCallback = false;
    const req = { source: read(s, n), filename: read(f, m), lineWidth: hasWidth ? width >>> 0 : void 0 };
    let failed = false;
    let result;
    try {
      result = callback?.(req);
      if (result instanceof Promise) {
        discardAsyncResult(result);
        throw new TypeError("embedded formatter must return synchronously");
      }
      if (result !== void 0) valid(result);
    } catch (e) {
      failed = true;
      try {
        result = String(e?.message ?? e).replace(/[\ud800-\udfff]/gu, "\uFFFD");
      } catch {
        result = "embedded formatter failed";
      }
    }
    const [ptr, len] = result === void 0 ? [0, 0] : send(result);
    const v = view(out, 16);
    v.setUint8(0, Number(failed));
    if (!failed) v.setUint8(4, Number(result !== void 0));
    v.setUint32(failed ? 4 : 8, ptr, true);
    v.setUint32(failed ? 8 : 12, len, true);
    acceptingCallback = true;
  }
  function enter(operation, fn) {
    if (state === "retired") throw new Error("unusable instance");
    if (state !== "ready") throw new Error("reentrant formatter invocation");
    state = "preflight";
    try {
      const result = fn(() => {
        state = operation;
      });
      state = "ready";
      if (result instanceof GuestError) throw result;
      return result;
    } catch (e) {
      if (state === "preflight") state = "ready";
      if (state !== "ready") {
        state = "retired";
        handles.clear();
        ids.clear();
      }
      throw e;
    } finally {
      callback = void 0;
      acceptingCallback = false;
    }
  }
  function createRuntime(wasm, { encodeConfig } = {}) {
    if (memory || ownedMemories.has(wasm.memory)) throw new Error("instance already has a runtime owner");
    if (!(wasm.memory instanceof WebAssembly.Memory) || !(wasm.memory.buffer instanceof ArrayBuffer)) {
      throw new TypeError("Bridge requires an unshared WebAssembly memory");
    }
    if (encodeConfig !== void 0 && typeof encodeConfig !== "function") {
      throw new TypeError("encodeConfig must be a function");
    }
    alloc = wasm.cabi_realloc;
    run = wasm[FORMATTER + "#format"];
    register = wasm[FORMATTER + "#register-config"];
    after = wasm["cabi_post_" + FORMATTER + "#format"];
    afterRegister = wasm["cabi_post_" + FORMATTER + "#register-config"];
    destroy = wasm[FORMATTER + "#[dtor]config"];
    for (const [fn, count] of [
      [run, 12],
      [register, 2],
      [after, 1],
      [afterRegister, 1],
      [destroy, 1],
      [alloc, 4]
    ]) {
      if (typeof fn !== "function" || fn.length !== count)
        throw new TypeError("incompatible wasm-fmt canonical ABI");
    }
    memory = wasm.memory;
    ownedMemories.add(memory);
    function encode(value) {
      if (!encodeConfig) throw new TypeError("formatter does not accept configuration");
      const b = encodeConfig(value);
      if (!(b instanceof Uint8Array) || !u32(b.length)) {
        discardAsyncResult(b);
        throw new TypeError("encodeConfig must return a u32-sized Uint8Array");
      }
      return b;
    }
    function invoke(request) {
      return enter("format", (start) => {
        const { source, filename, config, onFormatEmbedded, ranges } = request;
        valid(source);
        if (filename !== void 0) valid(filename);
        if (onFormatEmbedded !== void 0 && typeof onFormatEmbedded !== "function")
          throw new TypeError("expected synchronous callback");
        const encoded = ranges?.length ? enc.encode(source) : void 0;
        const rangeData = rangeBytes(encoded, ranges);
        const borrowed = typeof config === "symbol";
        const rep = borrowed ? ids.get(handles.get(config)) : void 0;
        if (borrowed && rep === void 0) throw new Error("unknown or released config handle");
        const inline = !borrowed && config !== void 0 ? encode(config) : void 0;
        start();
        const [s, n] = encoded ? [copy(encoded), encoded.length] : send(source);
        const [f, m] = filename === void 0 ? [0, 0] : send(filename);
        const c = borrowed ? rep : inline ? copy(inline) : 0;
        const r = rangeData ? copy(rangeData, 4) : 0;
        callback = onFormatEmbedded;
        acceptingCallback = true;
        const ptr = run(
          s,
          n,
          +(filename !== void 0),
          f,
          m,
          +(config !== void 0),
          +borrowed,
          c,
          inline?.length ?? 0,
          +(rangeData !== void 0),
          r,
          (rangeData?.length ?? 0) / 8
        );
        acceptingCallback = false;
        const result = lift(ptr, source, encoded);
        after(ptr);
        return result;
      });
    }
    function format(source, filename, config, ranges) {
      if (filename !== void 0 && typeof filename !== "string") {
        if (config !== void 0) throw new TypeError("filename must be a string");
        config = filename;
        filename = void 0;
      }
      return invoke({ source, filename, config, ranges });
    }
    return {
      format,
      invoke,
      formatRanges: (s, ranges, f, c) => format(s, f, c, ranges),
      createConfig(config) {
        return enter("register", (start) => {
          const data = encode(config);
          start();
          const expected = next;
          const input = copy(data);
          const ptr = register(input, data.length);
          const v = view(ptr, 12);
          const tag = v.getUint8(0);
          expect(tag === 0 || tag === 1);
          const id = v.getUint32(4, true);
          const err = tag ? new GuestError(stringAt(v, 4)) : null;
          afterRegister(ptr);
          if (err) {
            expect(next === expected);
            return err;
          }
          expect(next === expected + 1 && id === expected && ids.has(id));
          const handle = /* @__PURE__ */ Symbol("config");
          handles.set(handle, id);
          return handle;
        });
      },
      releaseConfig(handle) {
        return enter("release", (start) => {
          if (!handles.has(handle)) return;
          start();
          drop(handles.get(handle));
          handles.delete(handle);
        });
      }
    };
  }
  return Object.freeze({ imports, createRuntime });
}

// clang-format-factory.js
function createFormatter(moduleOrBuffer) {
  const __bridge_module = moduleOrBuffer instanceof WebAssembly.Module ? moduleOrBuffer : new WebAssembly.Module(moduleOrBuffer);
  const __bridge_host = createBridgeHost();
  const __bridge_wasm = new WebAssembly.Instance(__bridge_module, __bridge_host.imports).exports;
  __bridge_wasm._initialize();
  const __bridge_api = clang_format_binding_default.create(__bridge_wasm, __bridge_host);
  if (__bridge_api === null || typeof __bridge_api !== "object") {
    throw new TypeError("formatter adapter create(wasm, host) must return an object");
  }
  return {
    ["format"]: __bridge_require_function(__bridge_api["format"], "format"),
    ["format_byte_range"]: __bridge_require_function(__bridge_api["format_byte_range"], "format_byte_range"),
    ["format_line_range"]: __bridge_require_function(__bridge_api["format_line_range"], "format_line_range"),
    ["dump_config"]: __bridge_require_function(__bridge_api["dump_config"], "dump_config"),
    ["version"]: __bridge_require_function(__bridge_api["version"], "version"),
    ["ClangFormat"]: __bridge_require_function(__bridge_api["ClangFormat"], "ClangFormat")
  };
}
function __bridge_require_function(value, name) {
  if (typeof value !== "function") throw new TypeError(`formatter adapter export ${name} must be a function`);
  return value;
}
export {
  createFormatter
};
