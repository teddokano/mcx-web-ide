// wasm/probe_web_core.js
var ProbeWebClient = class _ProbeWebClient {
  static __wrap(ptr) {
    const obj = Object.create(_ProbeWebClient.prototype);
    obj.__wbg_ptr = ptr;
    ProbeWebClientFinalization.register(obj, obj.__wbg_ptr, obj);
    return obj;
  }
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    ProbeWebClientFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_probewebclient_free(ptr, 0);
  }
  /**
   * Open a probe and attach to a target. `request` is an `AttachRequest`.
   * Rejects with `kind` = `probe-not-found` | `probe-in-use` | `open-failed` | `attach-failed`.
   * @param {any} request
   * @returns {Promise<ProbeWebSession>}
   */
  attach(request) {
    const ret = wasm.probewebclient_attach(this.__wbg_ptr, request);
    return ret;
  }
  /**
   * Endpoint/topic paths this client knows but the server does not
   * implement: `{ unsupportedEndpoints: string[], unsupportedTopics: string[] }`.
   * @returns {any}
   */
  capabilities() {
    const ret = wasm.probewebclient_capabilities(this.__wbg_ptr);
    if (ret[2]) {
      throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
  }
  /**
   * @param {string} name
   * @returns {Promise<any>}
   */
  chipInfo(name) {
    const ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebclient_chipInfo(this.__wbg_ptr, ptr0, len0);
    return ret;
  }
  /**
   * Close the connection now (WebSocket: the server ends the session and releases the probe).
   */
  close() {
    wasm.probewebclient_close(this.__wbg_ptr);
  }
  /**
   * Connect to a native `probe-rs serve` over WebSocket.
   * @param {string} url
   * @param {string} token
   * @returns {Promise<ProbeWebClient>}
   */
  static connectWebSocket(url, token) {
    const ptr0 = passStringToWasm0(url, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(token, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.probewebclient_connectWebSocket(ptr0, len0, ptr1, len1);
    return ret;
  }
  /**
   * Connect to a Worker running the probe-web local server (probe-rs in wasm over WebUSB).
   * @param {Worker} worker
   * @returns {Promise<ProbeWebClient>}
   */
  static connectWorker(worker) {
    const ret = wasm.probewebclient_connectWorker(worker);
    return ret;
  }
  /**
   * Scan the debug port(s) behind a probe without a chip definition: DP/AP
   * enumeration, ROM tables, JTAG IDCODEs. `request` is a `TargetInfoRequest`;
   * every `InfoEvent` goes to `on_event`.
   * @param {any} request
   * @param {Function} on_event
   * @returns {Promise<void>}
   */
  info(request, on_event) {
    const ret = wasm.probewebclient_info(this.__wbg_ptr, request, on_event);
    return ret;
  }
  /**
   * True for the in-browser (WebUSB) transport.
   * @returns {boolean}
   */
  isLocal() {
    const ret = wasm.probewebclient_isLocal(this.__wbg_ptr);
    return ret !== 0;
  }
  /**
   * @returns {Promise<any>}
   */
  listChipFamilies() {
    const ret = wasm.probewebclient_listChipFamilies(this.__wbg_ptr);
    return ret;
  }
  /**
   * @returns {Promise<any>}
   */
  listProbes() {
    const ret = wasm.probewebclient_listProbes(this.__wbg_ptr);
    return ret;
  }
  /**
   * Register a chip family described in probe-rs target YAML for this connection.
   * @param {string} yaml
   * @returns {Promise<void>}
   */
  loadChipFamily(yaml) {
    const ptr0 = passStringToWasm0(yaml, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebclient_loadChipFamily(this.__wbg_ptr, ptr0, len0);
    return ret;
  }
};
if (Symbol.dispose) ProbeWebClient.prototype[Symbol.dispose] = ProbeWebClient.prototype.free;
var ProbeWebCore = class _ProbeWebCore {
  static __wrap(ptr) {
    const obj = Object.create(_ProbeWebCore.prototype);
    obj.__wbg_ptr = ptr;
    ProbeWebCoreFinalization.register(obj, obj.__wbg_ptr, obj);
    return obj;
  }
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    ProbeWebCoreFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_probewebcore_free(ptr, 0);
  }
  /**
   * @param {BigUint64Array} addresses
   * @returns {Promise<void>}
   */
  clearHwBreakpoints(addresses) {
    const ptr0 = passArray64ToWasm0(addresses, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebcore_clearHwBreakpoints(this.__wbg_ptr, ptr0, len0);
    return ret;
  }
  /**
   * The same dump as a coredump *file*, in the MessagePack encoding native `probe-rs`
   * reads, so a snapshot taken in a browser can be opened by the usual tools.
   * @param {any} ranges
   * @returns {Promise<Uint8Array>}
   */
  dumpCoreFile(ranges) {
    const ret = wasm.probewebcore_dumpCoreFile(this.__wbg_ptr, ranges);
    return ret;
  }
  /**
   * Registers plus the memory in `ranges` (`[[start, end], …]`), as for a coredump file.
   * @param {any} ranges
   * @returns {Promise<any>}
   */
  dumpCore(ranges) {
    const ret = wasm.probewebcore_dumpCore(this.__wbg_ptr, ranges);
    return ret;
  }
  /**
   * `condition`: "HardFault" | "CoreReset" | "SecureFault" | "All" | "Svc" | "Hlt".
   * @param {any} condition
   * @returns {Promise<void>}
   */
  enableVectorCatch(condition) {
    const ret = wasm.probewebcore_enableVectorCatch(this.__wbg_ptr, condition);
    return ret;
  }
  /**
   * @param {number} timeout_ms
   * @returns {Promise<any>}
   */
  halt(timeout_ms) {
    const ret = wasm.probewebcore_halt(this.__wbg_ptr, timeout_ms);
    return ret;
  }
  /**
   * Service a semihosting request the core is halted on (console/file writes); the server
   * resumes the core when it handled the call. Returns `{status, events}`.
   * @returns {Promise<any>}
   */
  handleSemihosting() {
    const ret = wasm.probewebcore_handleSemihosting(this.__wbg_ptr);
    return ret;
  }
  /**
   * @returns {Promise<any>}
   */
  metadata() {
    const ret = wasm.probewebcore_metadata(this.__wbg_ptr);
    return ret;
  }
  /**
   * Reads up to `count` bytes; stops early (shorter result) at unreadable memory.
   * @param {bigint} address
   * @param {number} count
   * @returns {Promise<Uint8Array>}
   */
  readBytes(address, count) {
    const ret = wasm.probewebcore_readBytes(this.__wbg_ptr, address, count);
    return ret;
  }
  /**
   * @param {bigint} address
   * @param {number} count
   * @returns {Promise<Uint16Array>}
   */
  readMemory16(address, count) {
    const ret = wasm.probewebcore_readMemory16(this.__wbg_ptr, address, count);
    return ret;
  }
  /**
   * @param {bigint} address
   * @param {number} count
   * @returns {Promise<Uint32Array>}
   */
  readMemory32(address, count) {
    const ret = wasm.probewebcore_readMemory32(this.__wbg_ptr, address, count);
    return ret;
  }
  /**
   * @param {bigint} address
   * @param {number} count
   * @returns {Promise<BigUint64Array>}
   */
  readMemory64(address, count) {
    const ret = wasm.probewebcore_readMemory64(this.__wbg_ptr, address, count);
    return ret;
  }
  /**
   * @param {bigint} address
   * @param {number} count
   * @returns {Promise<Uint8Array>}
   */
  readMemory8(address, count) {
    const ret = wasm.probewebcore_readMemory8(this.__wbg_ptr, address, count);
    return ret;
  }
  /**
   * `ids`: register ids (probe-rs `RegisterId`). Each result carries `Ok` or `Err`.
   * @param {Uint16Array} ids
   * @returns {Promise<any>}
   */
  readRegisters(ids) {
    const ptr0 = passArray16ToWasm0(ids, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebcore_readRegisters(this.__wbg_ptr, ptr0, len0);
    return ret;
  }
  /**
   * @param {number} timeout_ms
   * @returns {Promise<any>}
   */
  resetAndHalt(timeout_ms) {
    const ret = wasm.probewebcore_resetAndHalt(this.__wbg_ptr, timeout_ms);
    return ret;
  }
  /**
   * @returns {Promise<void>}
   */
  reset() {
    const ret = wasm.probewebcore_reset(this.__wbg_ptr);
    return ret;
  }
  /**
   * @returns {Promise<void>}
   */
  run() {
    const ret = wasm.probewebcore_run(this.__wbg_ptr);
    return ret;
  }
  /**
   * One result per address (`Ok` or `Err(message)`, e.g. no free comparator).
   * @param {BigUint64Array} addresses
   * @returns {Promise<any>}
   */
  setHwBreakpoints(addresses) {
    const ptr0 = passArray64ToWasm0(addresses, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebcore_setHwBreakpoints(this.__wbg_ptr, ptr0, len0);
    return ret;
  }
  /**
   * @returns {Promise<any>}
   */
  status() {
    const ret = wasm.probewebcore_status(this.__wbg_ptr);
    return ret;
  }
  /**
   * @param {bigint} address
   * @param {Uint16Array} data
   * @returns {Promise<void>}
   */
  writeMemory16(address, data) {
    const ptr0 = passArray16ToWasm0(data, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebcore_writeMemory16(this.__wbg_ptr, address, ptr0, len0);
    return ret;
  }
  /**
   * @param {bigint} address
   * @param {Uint32Array} data
   * @returns {Promise<void>}
   */
  writeMemory32(address, data) {
    const ptr0 = passArray32ToWasm0(data, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebcore_writeMemory32(this.__wbg_ptr, address, ptr0, len0);
    return ret;
  }
  /**
   * @param {bigint} address
   * @param {BigUint64Array} data
   * @returns {Promise<void>}
   */
  writeMemory64(address, data) {
    const ptr0 = passArray64ToWasm0(data, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebcore_writeMemory64(this.__wbg_ptr, address, ptr0, len0);
    return ret;
  }
  /**
   * @param {bigint} address
   * @param {Uint8Array} data
   * @returns {Promise<void>}
   */
  writeMemory8(address, data) {
    const ptr0 = passArray8ToWasm0(data, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebcore_writeMemory8(this.__wbg_ptr, address, ptr0, len0);
    return ret;
  }
  /**
   * `value`: `{ U32: number } | { U64: bigint } | { U128: bigint }`.
   * @param {number} id
   * @param {any} value
   * @returns {Promise<void>}
   */
  writeRegister(id, value) {
    const ret = wasm.probewebcore_writeRegister(this.__wbg_ptr, id, value);
    return ret;
  }
};
if (Symbol.dispose) ProbeWebCore.prototype[Symbol.dispose] = ProbeWebCore.prototype.free;
var ProbeWebSession = class _ProbeWebSession {
  static __wrap(ptr) {
    const obj = Object.create(_ProbeWebSession.prototype);
    obj.__wbg_ptr = ptr;
    ProbeWebSessionFinalization.register(obj, obj.__wbg_ptr, obj);
    return obj;
  }
  __destroy_into_raw() {
    const ptr = this.__wbg_ptr;
    this.__wbg_ptr = 0;
    ProbeWebSessionFinalization.unregister(this);
    return ptr;
  }
  free() {
    const ptr = this.__destroy_into_raw();
    wasm.__wbg_probewebsession_free(ptr, 0);
  }
  /**
   * Reset/boot the target according to `boot_info` (from `flash()`) on `core`.
   * @param {any} boot_info
   * @param {number} core
   * @returns {Promise<void>}
   */
  boot(boot_info, core) {
    const ret = wasm.probewebsession_boot(this.__wbg_ptr, boot_info, core);
    return ret;
  }
  /**
   * Ask the server to stop the running `monitor()`.
   * @returns {Promise<void>}
   */
  cancel() {
    const ret = wasm.probewebsession_cancel(this.__wbg_ptr);
    return ret;
  }
  /**
   * @param {number} core
   * @returns {Promise<void>}
   */
  clearCoreDebugState(core) {
    const ret = wasm.probewebsession_clearCoreDebugState(this.__wbg_ptr, core);
    return ret;
  }
  /**
   * Forget the RTT client so the next `monitor` runs without RTT polling
   * (e.g. firmware that only uses semihosting).
   */
  clearRttClient() {
    wasm.probewebsession_clearRttClient(this.__wbg_ptr);
  }
  /**
   * @param {number} core
   * @returns {Promise<void>}
   */
  clearSvd(core) {
    const ret = wasm.probewebsession_clearSvd(this.__wbg_ptr, core);
    return ret;
  }
  /**
   * @param {number} index
   * @returns {ProbeWebCore}
   */
  core(index) {
    const ret = wasm.probewebsession_core(this.__wbg_ptr, index);
    return ProbeWebCore.__wrap(ret);
  }
  /**
   * @param {Uint32Array | null} [cores]
   * @returns {Promise<any>}
   */
  coresStatus(cores) {
    var ptr0 = isLikeNone(cores) ? 0 : passArray32ToWasm0(cores, wasm.__wbindgen_malloc);
    var len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebsession_coresStatus(this.__wbg_ptr, ptr0, len0);
    return ret;
  }
  /**
   * Create the server-side RTT client. `scan_region` is a `ScanRegion`,
   * `configs` an array of `RttChannelConfig`, `default_config` one
   * `RttChannelConfig`. Must precede `flash()` when the image contains an
   * RTT control block, and `monitor()`.
   * @param {any} scan_region
   * @param {any} configs
   * @param {any} default_config
   * @returns {Promise<any>}
   */
  createRttClient(scan_region, configs, default_config) {
    const ret = wasm.probewebsession_createRttClient(this.__wbg_ptr, scan_region, configs, default_config);
    return ret;
  }
  /**
   * @param {number} core
   * @param {bigint} memory_reference
   * @param {bigint} byte_offset
   * @param {bigint} instruction_offset
   * @param {bigint} instruction_count
   * @returns {Promise<any>}
   */
  disassemble(core, memory_reference, byte_offset, instruction_offset, instruction_count) {
    const ret = wasm.probewebsession_disassemble(this.__wbg_ptr, core, memory_reference, byte_offset, instruction_offset, instruction_count);
    return ret;
  }
  /**
   * @param {Function | null} [on_progress]
   * @returns {Promise<void>}
   */
  eraseAll(on_progress) {
    const ret = wasm.probewebsession_eraseAll(this.__wbg_ptr, isLikeNone(on_progress) ? 0 : addToExternrefTable0(on_progress));
    return ret;
  }
  /**
   * @param {number} core
   * @param {number | null | undefined} frame_id
   * @param {string} expression
   * @returns {Promise<any>}
   */
  evaluate(core, frame_id, expression) {
    const ptr0 = passStringToWasm0(expression, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebsession_evaluate(this.__wbg_ptr, core, isLikeNone(frame_id) ? Number.MAX_SAFE_INTEGER : frame_id >>> 0, ptr0, len0);
    return ret;
  }
  /**
   * Upload `image` (named `name` for caching/logging), build a flash loader
   * for it and program it. `format` is a `FormatOptions`, `options` a
   * `DownloadOptions`; `on_progress` receives every `ProgressEvent`.
   * Resolves with the image's `BootInfo`.
   * @param {Uint8Array} image
   * @param {string} name
   * @param {any} format
   * @param {any} options
   * @param {Function | null} [on_progress]
   * @returns {Promise<any>}
   */
  flash(image, name, format, options, on_progress) {
    const ptr0 = passArray8ToWasm0(image, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.probewebsession_flash(this.__wbg_ptr, ptr0, len0, ptr1, len1, format, options, isLikeNone(on_progress) ? 0 : addToExternrefTable0(on_progress));
    return ret;
  }
  /**
   * `cores`: `null` for all cores.
   * @param {Uint32Array | null | undefined} cores
   * @param {number} timeout_ms
   * @returns {Promise<any>}
   */
  haltCores(cores, timeout_ms) {
    var ptr0 = isLikeNone(cores) ? 0 : passArray32ToWasm0(cores, wasm.__wbindgen_malloc);
    var len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebsession_haltCores(this.__wbg_ptr, ptr0, len0, timeout_ms);
    return ret;
  }
  /**
   * The tests an `embedded-test` firmware declares.
   *
   * `bootInfo` says how to get the firmware to its reset vector, exactly as `monitor`
   * takes it. Console output produced while listing is forwarded to `onEvent`.
   * @param {any} boot_info
   * @param {Function} on_event
   * @returns {Promise<any>}
   */
  listTests(boot_info, on_event) {
    const ret = wasm.probewebsession_listTests(this.__wbg_ptr, boot_info, on_event);
    return ret;
  }
  /**
   * Upload an ELF (content-hash cached) and load its DWARF for this session.
   * @param {Uint8Array} elf
   * @param {string} name
   * @returns {Promise<void>}
   */
  loadDebugInfo(elf, name) {
    const ptr0 = passArray8ToWasm0(elf, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.probewebsession_loadDebugInfo(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    return ret;
  }
  /**
   * Replace the SVD for `core` (upload, then load; a failed parse clears it).
   * @param {number} core
   * @param {Uint8Array} svd
   * @param {string} name
   * @returns {Promise<void>}
   */
  loadSvd(core, svd, name) {
    const ptr0 = passArray8ToWasm0(svd, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.probewebsession_loadSvd(this.__wbg_ptr, core, ptr0, len0, ptr1, len1);
    return ret;
  }
  /**
   * Run the monitor loop: boot (or attach to a running target), stream RTT
   * and semihosting output to `on_event`, resolve with the exit reason.
   * `mode` is a `MonitorMode`; `options` carries the vector-catch flags.
   * Events: `{kind:"rtt-discovered", up, down}`, `{kind:"text"|"defmt"|"bytes", channel, …}`,
   * `{kind:"semihosting", stream, data}`.
   * @param {any} mode
   * @param {any} options
   * @param {Function} on_event
   * @returns {Promise<any>}
   */
  monitor(mode, options, on_event) {
    const ret = wasm.probewebsession_monitor(this.__wbg_ptr, mode, options, on_event);
    return ret;
  }
  /**
   * Read the given up channels once (without the monitor loop, e.g. while debugging) and
   * decode what arrived. Returns the decoded outputs (`{kind: text|defmt|bytes, channel, …}`);
   * channels with nothing new are omitted, failed reads are returned as `{kind: "error", channel, message}`.
   * @param {Uint32Array} channels
   * @returns {Promise<Array<any>>}
   */
  pollRtt(channels) {
    const ptr0 = passArray32ToWasm0(channels, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebsession_pollRtt(this.__wbg_ptr, ptr0, len0);
    return ret;
  }
  /**
   * @param {any} locations
   * @returns {Promise<any>}
   */
  resolveSourceBreakpoints(locations) {
    const ret = wasm.probewebsession_resolveSourceBreakpoints(this.__wbg_ptr, locations);
    return ret;
  }
  /**
   * @param {BigUint64Array} addresses
   * @returns {Promise<any>}
   */
  resolveSourceLocations(addresses) {
    const ptr0 = passArray64ToWasm0(addresses, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebsession_resolveSourceLocations(this.__wbg_ptr, ptr0, len0);
    return ret;
  }
  /**
   * @param {Uint32Array | null} [cores]
   * @returns {Promise<any>}
   */
  resumeCores(cores) {
    var ptr0 = isLikeNone(cores) ? 0 : passArray32ToWasm0(cores, wasm.__wbindgen_malloc);
    var len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebsession_resumeCores(this.__wbg_ptr, ptr0, len0);
    return ret;
  }
  /**
   * `stack_trace/rich` for one core (replaces the server's frame/variable caches).
   * @param {number} core
   * @param {number} limit
   * @returns {Promise<any>}
   */
  richStackTrace(core, limit) {
    const ret = wasm.probewebsession_richStackTrace(this.__wbg_ptr, core, limit);
    return ret;
  }
  /**
   * RTT channels of the client from `createRttClient` (attaches if needed; errors until the
   * firmware has set up its control block).
   * @returns {Promise<any>}
   */
  rttChannels() {
    const ret = wasm.probewebsession_rttChannels(this.__wbg_ptr);
    return ret;
  }
  /**
   * Write to an RTT down channel; resolves with the number of bytes accepted.
   * @param {number} channel
   * @param {Uint8Array} data
   * @param {number} timeout_ms
   * @returns {Promise<number>}
   */
  rttWrite(channel, data, timeout_ms) {
    const ptr0 = passArray8ToWasm0(data, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebsession_rttWrite(this.__wbg_ptr, channel, ptr0, len0, timeout_ms);
    return ret;
  }
  /**
   * Run one test from `listTests` and resolve with its result.
   * @param {any} test
   * @param {Function} on_event
   * @returns {Promise<any>}
   */
  runTest(test, on_event) {
    const ret = wasm.probewebsession_runTest(this.__wbg_ptr, test, on_event);
    return ret;
  }
  /**
   * @param {number} core
   * @param {number} frame_id
   * @returns {Promise<any>}
   */
  scopes(core, frame_id) {
    const ret = wasm.probewebsession_scopes(this.__wbg_ptr, core, frame_id);
    return ret;
  }
  /**
   * Provide the ELF whose defmt table decodes `Defmt` channels. Resolves
   * with whether the ELF contains a defmt table.
   * @param {Uint8Array} elf
   * @returns {boolean}
   */
  setDefmtElf(elf) {
    const ptr0 = passArray8ToWasm0(elf, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebsession_setDefmtElf(this.__wbg_ptr, ptr0, len0);
    if (ret[2]) {
      throw takeFromExternrefTable0(ret[1]);
    }
    return ret[0] !== 0;
  }
  /**
   * @param {number} core
   * @param {bigint} parent_key
   * @param {string} name
   * @param {string} value
   * @returns {Promise<any>}
   */
  setVariable(core, parent_key, name, value) {
    const ptr0 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(value, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.probewebsession_setVariable(this.__wbg_ptr, core, parent_key, ptr0, len0, ptr1, len1);
    return ret;
  }
  /**
   * `mode`: "StepInstruction" | "OverStatement" | "IntoStatement" | "OutOfStatement".
   * @param {number} core
   * @param {any} mode
   * @returns {Promise<any>}
   */
  step(core, mode) {
    const ret = wasm.probewebsession_step(this.__wbg_ptr, core, mode);
    return ret;
  }
  /**
   * @returns {Promise<any>}
   */
  targetMetadata() {
    const ret = wasm.probewebsession_targetMetadata(this.__wbg_ptr);
    return ret;
  }
  /**
   * @param {number} core
   * @param {number} reference
   * @param {string | null} [filter]
   * @returns {Promise<any>}
   */
  variables(core, reference, filter) {
    var ptr0 = isLikeNone(filter) ? 0 : passStringToWasm0(filter, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    var len0 = WASM_VECTOR_LEN;
    const ret = wasm.probewebsession_variables(this.__wbg_ptr, core, reference, ptr0, len0);
    return ret;
  }
  /**
   * Compare `image` against flash without writing. Resolves with a `VerifyResult`.
   * @param {Uint8Array} image
   * @param {string} name
   * @param {any} format
   * @param {Function | null} [on_progress]
   * @returns {Promise<any>}
   */
  verify(image, name, format, on_progress) {
    const ptr0 = passArray8ToWasm0(image, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.probewebsession_verify(this.__wbg_ptr, ptr0, len0, ptr1, len1, format, isLikeNone(on_progress) ? 0 : addToExternrefTable0(on_progress));
    return ret;
  }
};
if (Symbol.dispose) ProbeWebSession.prototype[Symbol.dispose] = ProbeWebSession.prototype.free;
function __wbg_get_imports() {
  const import0 = {
    __proto__: null,
    __wbg_Error_67e7344beaa85059: function(arg0, arg1) {
      const ret = Error(getStringFromWasm0(arg0, arg1));
      return ret;
    },
    __wbg_Number_c54e7112a3fa7e3e: function(arg0) {
      const ret = Number(arg0);
      return ret;
    },
    __wbg___wbindgen_bigint_get_as_i64_b482365c149396c8: function(arg0, arg1) {
      const v = arg1;
      const ret = typeof v === "bigint" ? v : void 0;
      getDataViewMemory0().setBigInt64(arg0 + 8 * 1, isLikeNone(ret) ? BigInt(0) : ret, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, !isLikeNone(ret), true);
    },
    __wbg___wbindgen_boolean_get_7a12af2b3f899c5a: function(arg0) {
      const v = arg0;
      const ret = typeof v === "boolean" ? v : void 0;
      return isLikeNone(ret) ? 16777215 : ret ? 1 : 0;
    },
    __wbg___wbindgen_debug_string_0e68cf47c9cbd9b0: function(arg0, arg1) {
      const ret = debugString(arg1);
      const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      const len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
    },
    __wbg___wbindgen_in_50072d4d6e45c193: function(arg0, arg1) {
      const ret = arg0 in arg1;
      return ret;
    },
    __wbg___wbindgen_is_bigint_60fc0336cb14f5d7: function(arg0) {
      const ret = typeof arg0 === "bigint";
      return ret;
    },
    __wbg___wbindgen_is_function_fcda5e3902d732fe: function(arg0) {
      const ret = typeof arg0 === "function";
      return ret;
    },
    __wbg___wbindgen_is_object_edb6b15aa3afe12e: function(arg0) {
      const val = arg0;
      const ret = typeof val === "object" && val !== null;
      return ret;
    },
    __wbg___wbindgen_is_string_c4f7cb494a2a21f1: function(arg0) {
      const ret = typeof arg0 === "string";
      return ret;
    },
    __wbg___wbindgen_is_undefined_8c687d0b90d5b524: function(arg0) {
      const ret = arg0 === void 0;
      return ret;
    },
    __wbg___wbindgen_jsval_eq_9fdcd3c0a860dd3b: function(arg0, arg1) {
      const ret = arg0 === arg1;
      return ret;
    },
    __wbg___wbindgen_jsval_loose_eq_3c30021c243b64cd: function(arg0, arg1) {
      const ret = arg0 == arg1;
      return ret;
    },
    __wbg___wbindgen_number_get_1dc732b810cb937c: function(arg0, arg1) {
      const obj = arg1;
      const ret = typeof obj === "number" ? obj : void 0;
      getDataViewMemory0().setFloat64(arg0 + 8 * 1, isLikeNone(ret) ? 0 : ret, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, !isLikeNone(ret), true);
    },
    __wbg___wbindgen_shr_56cae1eadababcab: function(arg0, arg1) {
      const ret = arg0 >> arg1;
      return ret;
    },
    __wbg___wbindgen_string_get_92ab86bb19cbc12f: function(arg0, arg1) {
      const obj = arg1;
      const ret = typeof obj === "string" ? obj : void 0;
      var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      var len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
    },
    __wbg___wbindgen_throw_5d9e815e6fdf150f: function(arg0, arg1) {
      throw new Error(getStringFromWasm0(arg0, arg1));
    },
    __wbg__wbg_cb_unref_997e73d32238e655: function(arg0) {
      arg0._wbg_cb_unref();
    },
    __wbg_call_269c5566fbede3eb: function() {
      return handleError(function(arg0, arg1) {
        const ret = arg0.call(arg1);
        return ret;
      }, arguments);
    },
    __wbg_call_6bcf8d3e20937e46: function() {
      return handleError(function(arg0, arg1, arg2) {
        const ret = arg0.call(arg1, arg2);
        return ret;
      }, arguments);
    },
    __wbg_call_7bbd9cceba9949ad: function() {
      return handleError(function(arg0, arg1, arg2, arg3) {
        const ret = arg0.call(arg1, arg2, arg3);
        return ret;
      }, arguments);
    },
    __wbg_clearTimeout_113b1cde814ec762: function(arg0) {
      const ret = clearTimeout(arg0);
      return ret;
    },
    __wbg_close_3cb89fcbf300af36: function() {
      return handleError(function(arg0, arg1) {
        arg0.close(arg1);
      }, arguments);
    },
    __wbg_code_6bc89190cbffee9e: function(arg0) {
      const ret = arg0.code;
      return ret;
    },
    __wbg_data_aa7ba49b34c0d883: function(arg0) {
      const ret = arg0.data;
      return ret;
    },
    __wbg_done_cffed884d87aa22e: function(arg0) {
      const ret = arg0.done;
      return ret;
    },
    __wbg_entries_972a87586902cf87: function(arg0) {
      const ret = Object.entries(arg0);
      return ret;
    },
    __wbg_error_757e9472f8410341: function(arg0, arg1) {
      let deferred0_0;
      let deferred0_1;
      try {
        deferred0_0 = arg0;
        deferred0_1 = arg1;
        console.error(getStringFromWasm0(arg0, arg1));
      } finally {
        wasm.__wbindgen_free(deferred0_0, deferred0_1, 1);
      }
    },
    __wbg_get_6cf5a4d4d8ad3c5a: function() {
      return handleError(function(arg0, arg1) {
        const ret = Reflect.get(arg0, arg1);
        return ret;
      }, arguments);
    },
    __wbg_get_989d0a1309644f2b: function() {
      return handleError(function(arg0, arg1) {
        const ret = Reflect.get(arg0, arg1);
        return ret;
      }, arguments);
    },
    __wbg_get_b1f0ab13c737f856: function(arg0, arg1) {
      const ret = arg0[arg1 >>> 0];
      return ret;
    },
    __wbg_get_unchecked_363572bdd397d473: function(arg0, arg1) {
      const ret = arg0[arg1 >>> 0];
      return ret;
    },
    __wbg_get_with_ref_key_6412cf3094599694: function(arg0, arg1) {
      const ret = arg0[arg1];
      return ret;
    },
    __wbg_instanceof_ArrayBuffer_d4ff01f8247925ae: function(arg0) {
      let result;
      try {
        result = arg0 instanceof ArrayBuffer;
      } catch (_) {
        result = false;
      }
      const ret = result;
      return ret;
    },
    __wbg_instanceof_Uint8Array_598adc0fef426aa8: function(arg0) {
      let result;
      try {
        result = arg0 instanceof Uint8Array;
      } catch (_) {
        result = false;
      }
      const ret = result;
      return ret;
    },
    __wbg_isArray_5674713bb7b79043: function(arg0) {
      const ret = Array.isArray(arg0);
      return ret;
    },
    __wbg_isSafeInteger_8f51c743827d1ec5: function(arg0) {
      const ret = Number.isSafeInteger(arg0);
      return ret;
    },
    __wbg_iterator_22ddeb808cf55a6f: function() {
      const ret = Symbol.iterator;
      return ret;
    },
    __wbg_length_31bdaf014f5fbde2: function(arg0) {
      const ret = arg0.length;
      return ret;
    },
    __wbg_length_4e1adc0d42e23620: function(arg0) {
      const ret = arg0.length;
      return ret;
    },
    __wbg_log_363d83b9114c8831: function(arg0) {
      console.log(arg0);
    },
    __wbg_new_1da3429bc3c4541c: function(arg0) {
      const ret = new Uint8Array(arg0);
      return ret;
    },
    __wbg_new_227d7c05414eb861: function() {
      const ret = new Error();
      return ret;
    },
    __wbg_new_8f72ed7c652bf5a2: function(arg0, arg1) {
      try {
        var state0 = { a: arg0, b: arg1 };
        var cb0 = (arg02, arg12) => {
          const a = state0.a;
          state0.a = 0;
          try {
            return wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke___js_sys_f47b6a27c5581bbb___Function_fn_wasm_bindgen_6ded4d2ca8032970___JsValue_____wasm_bindgen_6ded4d2ca8032970___sys__Undefined___js_sys_f47b6a27c5581bbb___Function_fn_wasm_bindgen_6ded4d2ca8032970___JsValue_____wasm_bindgen_6ded4d2ca8032970___sys__Undefined_______true_(a, state0.b, arg02, arg12);
          } finally {
            state0.a = a;
          }
        };
        const ret = new Promise(cb0);
        return ret;
      } finally {
        state0.a = 0;
      }
    },
    __wbg_new_a32a1ab6c6655abe: function(arg0, arg1) {
      const ret = new Error(getStringFromWasm0(arg0, arg1));
      return ret;
    },
    __wbg_new_bebc3f4757acf305: function() {
      const ret = new Object();
      return ret;
    },
    __wbg_new_ffa92086ea89f79c: function() {
      const ret = new Array();
      return ret;
    },
    __wbg_new_from_slice_4ee02165f9de919e: function(arg0, arg1) {
      const ret = new Uint8Array(getArrayU8FromWasm0(arg0, arg1));
      return ret;
    },
    __wbg_new_typed_6f8b0d724fe26c07: function(arg0, arg1) {
      try {
        var state0 = { a: arg0, b: arg1 };
        var cb0 = (arg02, arg12) => {
          const a = state0.a;
          state0.a = 0;
          try {
            return wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke___js_sys_f47b6a27c5581bbb___Function_fn_wasm_bindgen_6ded4d2ca8032970___JsValue_____wasm_bindgen_6ded4d2ca8032970___sys__Undefined___js_sys_f47b6a27c5581bbb___Function_fn_wasm_bindgen_6ded4d2ca8032970___JsValue_____wasm_bindgen_6ded4d2ca8032970___sys__Undefined_______true_(a, state0.b, arg02, arg12);
          } finally {
            state0.a = a;
          }
        };
        const ret = new Promise(cb0);
        return ret;
      } finally {
        state0.a = 0;
      }
    },
    __wbg_new_with_str_a2b51a3eb1b4686f: function() {
      return handleError(function(arg0, arg1, arg2, arg3) {
        const ret = new WebSocket(getStringFromWasm0(arg0, arg1), getStringFromWasm0(arg2, arg3));
        return ret;
      }, arguments);
    },
    __wbg_next_95053e306b1c3aed: function(arg0) {
      const ret = arg0.next;
      return ret;
    },
    __wbg_next_f31ecb8646d2c605: function() {
      return handleError(function(arg0) {
        const ret = arg0.next();
        return ret;
      }, arguments);
    },
    __wbg_postMessage_14c07434f6b7e150: function() {
      return handleError(function(arg0, arg1) {
        arg0.postMessage(arg1);
      }, arguments);
    },
    __wbg_probewebclient_new: function(arg0) {
      const ret = ProbeWebClient.__wrap(arg0);
      return ret;
    },
    __wbg_probewebsession_new: function(arg0) {
      const ret = ProbeWebSession.__wrap(arg0);
      return ret;
    },
    __wbg_protocol_b76b26f89befc411: function(arg0, arg1) {
      const ret = arg1.protocol;
      const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      const len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
    },
    __wbg_prototypesetcall_ae9f5e7459250748: function(arg0, arg1, arg2) {
      Uint8Array.prototype.set.call(getArrayU8FromWasm0(arg0, arg1), arg2);
    },
    __wbg_push_bfdf956ba476f65b: function(arg0, arg1) {
      const ret = arg0.push(arg1);
      return ret;
    },
    __wbg_queueMicrotask_85c90f6987555d65: function(arg0) {
      const ret = arg0.queueMicrotask;
      return ret;
    },
    __wbg_queueMicrotask_f6a1fa10b81d1fc0: function(arg0) {
      queueMicrotask(arg0);
    },
    __wbg_reason_9b593bf440970929: function(arg0, arg1) {
      const ret = arg1.reason;
      const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      const len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
    },
    __wbg_resolve_35ec7e0c6af4c82c: function(arg0) {
      const ret = Promise.resolve(arg0);
      return ret;
    },
    __wbg_send_af811d92e7aea5c4: function() {
      return handleError(function(arg0, arg1, arg2) {
        arg0.send(getArrayU8FromWasm0(arg1, arg2));
      }, arguments);
    },
    __wbg_setTimeout_ef24d2fc3ad97385: function() {
      return handleError(function(arg0, arg1) {
        const ret = setTimeout(arg0, arg1);
        return ret;
      }, arguments);
    },
    __wbg_set_13d25b81ab403f5e: function(arg0, arg1, arg2) {
      arg0[arg1 >>> 0] = arg2;
    },
    __wbg_set_6be42768c690e380: function(arg0, arg1, arg2) {
      arg0[arg1] = arg2;
    },
    __wbg_set_a377297433dfea63: function() {
      return handleError(function(arg0, arg1, arg2) {
        const ret = Reflect.set(arg0, arg1, arg2);
        return ret;
      }, arguments);
    },
    __wbg_set_binaryType_f88804219cea0f9e: function(arg0, arg1) {
      arg0.binaryType = __wbindgen_enum_BinaryType[arg1];
    },
    __wbg_set_onclose_97aab74a1c2662f7: function(arg0, arg1) {
      arg0.onclose = arg1;
    },
    __wbg_set_onerror_30dd5b507c57e96f: function(arg0, arg1) {
      arg0.onerror = arg1;
    },
    __wbg_set_onmessage_0f0d391465909a45: function(arg0, arg1) {
      arg0.onmessage = arg1;
    },
    __wbg_set_onmessage_d7e69fe35723df1e: function(arg0, arg1) {
      arg0.onmessage = arg1;
    },
    __wbg_set_onmessageerror_8debc79aa376cb8c: function(arg0, arg1) {
      arg0.onmessageerror = arg1;
    },
    __wbg_set_onopen_e91e64af99b7966d: function(arg0, arg1) {
      arg0.onopen = arg1;
    },
    __wbg_stack_3b0d974bbf31e44f: function(arg0, arg1) {
      const ret = arg1.stack;
      const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
      const len1 = WASM_VECTOR_LEN;
      getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
      getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
    },
    __wbg_static_accessor_GLOBAL_8eb4cd83130a11a0: function() {
      const ret = typeof global === "undefined" ? null : global;
      return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
    },
    __wbg_static_accessor_GLOBAL_THIS_1e7044f654e934db: function() {
      const ret = typeof globalThis === "undefined" ? null : globalThis;
      return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
    },
    __wbg_static_accessor_SELF_d8b50611246a6d92: function() {
      const ret = typeof self === "undefined" ? null : self;
      return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
    },
    __wbg_static_accessor_WINDOW_fd0bc376bf0f8b42: function() {
      const ret = typeof window === "undefined" ? null : window;
      return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
    },
    __wbg_then_7a850dae4493f353: function(arg0, arg1, arg2) {
      const ret = arg0.then(arg1, arg2);
      return ret;
    },
    __wbg_then_b830475380919203: function(arg0, arg1) {
      const ret = arg0.then(arg1);
      return ret;
    },
    __wbg_value_c227f843d21da141: function(arg0) {
      const ret = arg0.value;
      return ret;
    },
    __wbindgen_generic_0000000000000001: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke___wasm_bindgen_6ded4d2ca8032970___JsValue__core_ed718c3d60ebd546___result__Result_____wasm_bindgen_6ded4d2ca8032970___JsError___true_);
      return ret;
    },
    __wbindgen_generic_0000000000000002: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke___web_sys_d20a90eb4728186f___features__gen_CloseEvent__CloseEvent______true_);
      return ret;
    },
    __wbindgen_generic_0000000000000003: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke___web_sys_d20a90eb4728186f___features__gen_CloseEvent__CloseEvent______true__71);
      return ret;
    },
    __wbindgen_generic_0000000000000004: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke___web_sys_d20a90eb4728186f___features__gen_CloseEvent__CloseEvent______true__72);
      return ret;
    },
    __wbindgen_generic_0000000000000005: function(arg0, arg1) {
      const ret = makeMutClosure(arg0, arg1, wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke_______true_);
      return ret;
    },
    __wbindgen_generic_0000000000000006: function(arg0) {
      const ret = arg0;
      return ret;
    },
    __wbindgen_generic_0000000000000007: function(arg0) {
      const ret = arg0;
      return ret;
    },
    __wbindgen_generic_0000000000000008: function(arg0, arg1) {
      const ret = getStringFromWasm0(arg0, arg1);
      return ret;
    },
    __wbindgen_generic_0000000000000009: function(arg0, arg1) {
      const ret = BigInt.asUintN(64, arg0) | BigInt.asUintN(64, arg1) << BigInt(64);
      return ret;
    },
    __wbindgen_generic_000000000000000a: function(arg0) {
      const ret = BigInt.asUintN(64, arg0);
      return ret;
    },
    __wbindgen_generic_000000000000000b: function(arg0, arg1) {
      var v0 = getArrayU16FromWasm0(arg0, arg1).slice();
      wasm.__wbindgen_free(arg0, arg1 * 2, 2);
      const ret = v0;
      return ret;
    },
    __wbindgen_generic_000000000000000c: function(arg0, arg1) {
      var v0 = getArrayU32FromWasm0(arg0, arg1).slice();
      wasm.__wbindgen_free(arg0, arg1 * 4, 4);
      const ret = v0;
      return ret;
    },
    __wbindgen_generic_000000000000000d: function(arg0, arg1) {
      var v0 = getArrayU64FromWasm0(arg0, arg1).slice();
      wasm.__wbindgen_free(arg0, arg1 * 8, 8);
      const ret = v0;
      return ret;
    },
    __wbindgen_generic_000000000000000e: function(arg0, arg1) {
      var v0 = getArrayU8FromWasm0(arg0, arg1).slice();
      wasm.__wbindgen_free(arg0, arg1 * 1, 1);
      const ret = v0;
      return ret;
    },
    __wbindgen_init_externref_table: function() {
      const table = wasm.__wbindgen_externrefs;
      const offset = table.grow(4);
      table.set(0, void 0);
      table.set(offset + 0, void 0);
      table.set(offset + 1, null);
      table.set(offset + 2, true);
      table.set(offset + 3, false);
    }
  };
  return {
    __proto__: null,
    "./probe_web_core_bg.js": import0
  };
}
function wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke_______true_(arg0, arg1) {
  wasm.wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke_______true_(arg0, arg1);
}
function wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke___web_sys_d20a90eb4728186f___features__gen_CloseEvent__CloseEvent______true_(arg0, arg1, arg2) {
  wasm.wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke___web_sys_d20a90eb4728186f___features__gen_CloseEvent__CloseEvent______true_(arg0, arg1, arg2);
}
function wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke___web_sys_d20a90eb4728186f___features__gen_CloseEvent__CloseEvent______true__71(arg0, arg1, arg2) {
  wasm.wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke___web_sys_d20a90eb4728186f___features__gen_CloseEvent__CloseEvent______true__71(arg0, arg1, arg2);
}
function wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke___web_sys_d20a90eb4728186f___features__gen_CloseEvent__CloseEvent______true__72(arg0, arg1, arg2) {
  wasm.wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke___web_sys_d20a90eb4728186f___features__gen_CloseEvent__CloseEvent______true__72(arg0, arg1, arg2);
}
function wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke___wasm_bindgen_6ded4d2ca8032970___JsValue__core_ed718c3d60ebd546___result__Result_____wasm_bindgen_6ded4d2ca8032970___JsError___true_(arg0, arg1, arg2) {
  const ret = wasm.wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke___wasm_bindgen_6ded4d2ca8032970___JsValue__core_ed718c3d60ebd546___result__Result_____wasm_bindgen_6ded4d2ca8032970___JsError___true_(arg0, arg1, arg2);
  if (ret[1]) {
    throw takeFromExternrefTable0(ret[0]);
  }
}
function wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke___js_sys_f47b6a27c5581bbb___Function_fn_wasm_bindgen_6ded4d2ca8032970___JsValue_____wasm_bindgen_6ded4d2ca8032970___sys__Undefined___js_sys_f47b6a27c5581bbb___Function_fn_wasm_bindgen_6ded4d2ca8032970___JsValue_____wasm_bindgen_6ded4d2ca8032970___sys__Undefined_______true_(arg0, arg1, arg2, arg3) {
  wasm.wasm_bindgen_6ded4d2ca8032970___convert__closures_____invoke___js_sys_f47b6a27c5581bbb___Function_fn_wasm_bindgen_6ded4d2ca8032970___JsValue_____wasm_bindgen_6ded4d2ca8032970___sys__Undefined___js_sys_f47b6a27c5581bbb___Function_fn_wasm_bindgen_6ded4d2ca8032970___JsValue_____wasm_bindgen_6ded4d2ca8032970___sys__Undefined_______true_(arg0, arg1, arg2, arg3);
}
var __wbindgen_enum_BinaryType = ["blob", "arraybuffer"];
var ProbeWebClientFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((ptr) => wasm.__wbg_probewebclient_free(ptr, 1));
var ProbeWebCoreFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((ptr) => wasm.__wbg_probewebcore_free(ptr, 1));
var ProbeWebSessionFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((ptr) => wasm.__wbg_probewebsession_free(ptr, 1));
function addToExternrefTable0(obj) {
  const idx = wasm.__externref_table_alloc();
  wasm.__wbindgen_externrefs.set(idx, obj);
  return idx;
}
var CLOSURE_DTORS = typeof FinalizationRegistry === "undefined" ? { register: () => {
}, unregister: () => {
} } : new FinalizationRegistry((state) => wasm.__wbindgen_destroy_closure(state.a, state.b));
function debugString(val) {
  const type = typeof val;
  if (type == "number" || type == "boolean" || val == null) {
    return `${val}`;
  }
  if (type == "string") {
    return `"${val}"`;
  }
  if (type == "symbol") {
    const description = val.description;
    if (description == null) {
      return "Symbol";
    } else {
      return `Symbol(${description})`;
    }
  }
  if (type == "function") {
    const name = val.name;
    if (typeof name == "string" && name.length > 0) {
      return `Function(${name})`;
    } else {
      return "Function";
    }
  }
  if (Array.isArray(val)) {
    const length = val.length;
    let debug = "[";
    if (length > 0) {
      debug += debugString(val[0]);
    }
    for (let i = 1; i < length; i++) {
      debug += ", " + debugString(val[i]);
    }
    debug += "]";
    return debug;
  }
  const builtInMatches = /\[object ([^\]]+)\]/.exec(toString.call(val));
  let className;
  if (builtInMatches && builtInMatches.length > 1) {
    className = builtInMatches[1];
  } else {
    return toString.call(val);
  }
  if (className == "Object") {
    try {
      return "Object(" + JSON.stringify(val) + ")";
    } catch (_) {
      return "Object";
    }
  }
  if (val instanceof Error) {
    return `${val.name}: ${val.message}
${val.stack}`;
  }
  return className;
}
function getArrayU16FromWasm0(ptr, len) {
  ptr = ptr >>> 0;
  return getUint16ArrayMemory0().subarray(ptr / 2, ptr / 2 + len);
}
function getArrayU32FromWasm0(ptr, len) {
  ptr = ptr >>> 0;
  return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}
function getArrayU64FromWasm0(ptr, len) {
  ptr = ptr >>> 0;
  return getBigUint64ArrayMemory0().subarray(ptr / 8, ptr / 8 + len);
}
function getArrayU8FromWasm0(ptr, len) {
  ptr = ptr >>> 0;
  return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}
var cachedBigUint64ArrayMemory0 = null;
function getBigUint64ArrayMemory0() {
  if (cachedBigUint64ArrayMemory0 === null || cachedBigUint64ArrayMemory0.byteLength === 0) {
    cachedBigUint64ArrayMemory0 = new BigUint64Array(wasm.memory.buffer);
  }
  return cachedBigUint64ArrayMemory0;
}
var cachedDataViewMemory0 = null;
function getDataViewMemory0() {
  if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || cachedDataViewMemory0.buffer.detached === void 0 && cachedDataViewMemory0.buffer !== wasm.memory.buffer) {
    cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
  }
  return cachedDataViewMemory0;
}
function getStringFromWasm0(ptr, len) {
  return decodeText(ptr >>> 0, len);
}
var cachedUint16ArrayMemory0 = null;
function getUint16ArrayMemory0() {
  if (cachedUint16ArrayMemory0 === null || cachedUint16ArrayMemory0.byteLength === 0) {
    cachedUint16ArrayMemory0 = new Uint16Array(wasm.memory.buffer);
  }
  return cachedUint16ArrayMemory0;
}
var cachedUint32ArrayMemory0 = null;
function getUint32ArrayMemory0() {
  if (cachedUint32ArrayMemory0 === null || cachedUint32ArrayMemory0.byteLength === 0) {
    cachedUint32ArrayMemory0 = new Uint32Array(wasm.memory.buffer);
  }
  return cachedUint32ArrayMemory0;
}
var cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
  if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
    cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
  }
  return cachedUint8ArrayMemory0;
}
function handleError(f, args) {
  try {
    return f.apply(this, args);
  } catch (e) {
    const idx = addToExternrefTable0(e);
    wasm.__wbindgen_exn_store(idx);
  }
}
function isLikeNone(x) {
  return x === void 0 || x === null;
}
function makeMutClosure(arg0, arg1, f) {
  const state = { a: arg0, b: arg1, cnt: 1 };
  const real = (...args) => {
    state.cnt++;
    const a = state.a;
    state.a = 0;
    try {
      return f(a, state.b, ...args);
    } finally {
      state.a = a;
      real._wbg_cb_unref();
    }
  };
  real._wbg_cb_unref = () => {
    if (--state.cnt === 0) {
      wasm.__wbindgen_destroy_closure(state.a, state.b);
      state.a = 0;
      CLOSURE_DTORS.unregister(state);
    }
  };
  CLOSURE_DTORS.register(real, state, state);
  return real;
}
function passArray16ToWasm0(arg, malloc) {
  const ptr = malloc(arg.length * 2, 2) >>> 0;
  getUint16ArrayMemory0().set(arg, ptr / 2);
  WASM_VECTOR_LEN = arg.length;
  return ptr;
}
function passArray32ToWasm0(arg, malloc) {
  const ptr = malloc(arg.length * 4, 4) >>> 0;
  getUint32ArrayMemory0().set(arg, ptr / 4);
  WASM_VECTOR_LEN = arg.length;
  return ptr;
}
function passArray64ToWasm0(arg, malloc) {
  const ptr = malloc(arg.length * 8, 8) >>> 0;
  getBigUint64ArrayMemory0().set(arg, ptr / 8);
  WASM_VECTOR_LEN = arg.length;
  return ptr;
}
function passArray8ToWasm0(arg, malloc) {
  const ptr = malloc(arg.length * 1, 1) >>> 0;
  getUint8ArrayMemory0().set(arg, ptr / 1);
  WASM_VECTOR_LEN = arg.length;
  return ptr;
}
function passStringToWasm0(arg, malloc, realloc) {
  if (realloc === void 0) {
    const buf = cachedTextEncoder.encode(arg);
    const ptr2 = malloc(buf.length, 1) >>> 0;
    getUint8ArrayMemory0().subarray(ptr2, ptr2 + buf.length).set(buf);
    WASM_VECTOR_LEN = buf.length;
    return ptr2;
  }
  let len = arg.length;
  let ptr = malloc(len, 1) >>> 0;
  const mem = getUint8ArrayMemory0();
  let offset = 0;
  for (; offset < len; offset++) {
    const code = arg.charCodeAt(offset);
    if (code > 127) break;
    mem[ptr + offset] = code;
  }
  if (offset !== len) {
    if (offset !== 0) {
      arg = arg.slice(offset);
    }
    ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
    const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
    const ret = cachedTextEncoder.encodeInto(arg, view);
    offset += ret.written;
    ptr = realloc(ptr, len, offset, 1) >>> 0;
  }
  WASM_VECTOR_LEN = offset;
  return ptr;
}
function takeFromExternrefTable0(idx) {
  const value = wasm.__wbindgen_externrefs.get(idx);
  wasm.__externref_table_dealloc(idx);
  return value;
}
var cachedTextDecoder = new TextDecoder("utf-8", { ignoreBOM: true, fatal: true });
cachedTextDecoder.decode();
var MAX_SAFARI_DECODE_BYTES = 2146435072;
var numBytesDecoded = 0;
function decodeText(ptr, len) {
  numBytesDecoded += len;
  if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
    cachedTextDecoder = new TextDecoder("utf-8", { ignoreBOM: true, fatal: true });
    cachedTextDecoder.decode();
    numBytesDecoded = len;
  }
  return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}
var cachedTextEncoder = new TextEncoder();
if (!("encodeInto" in cachedTextEncoder)) {
  cachedTextEncoder.encodeInto = function(arg, view) {
    const buf = cachedTextEncoder.encode(arg);
    view.set(buf);
    return {
      read: arg.length,
      written: buf.length
    };
  };
}
var WASM_VECTOR_LEN = 0;
var wasmModule;
var wasmInstance;
var wasm;
function __wbg_finalize_init(instance, module) {
  wasmInstance = instance;
  wasm = instance.exports;
  wasmModule = module;
  cachedBigUint64ArrayMemory0 = null;
  cachedDataViewMemory0 = null;
  cachedUint16ArrayMemory0 = null;
  cachedUint32ArrayMemory0 = null;
  cachedUint8ArrayMemory0 = null;
  wasm.__wbindgen_start();
  return wasm;
}
async function __wbg_load(module, imports) {
  if (typeof Response === "function" && module instanceof Response) {
    if (!module.ok) {
      throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
    }
    if (typeof WebAssembly.instantiateStreaming === "function") {
      try {
        return await WebAssembly.instantiateStreaming(module, imports);
      } catch (e) {
        const validResponse = expectedResponseType(module.type);
        if (validResponse && module.headers.get("Content-Type") !== "application/wasm") {
          console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);
        } else {
          throw e;
        }
      }
    }
    const bytes = await module.arrayBuffer();
    return await WebAssembly.instantiate(bytes, imports);
  } else {
    const instance = await WebAssembly.instantiate(module, imports);
    if (instance instanceof WebAssembly.Instance) {
      return { instance, module };
    } else {
      return instance;
    }
  }
  function expectedResponseType(type) {
    switch (type) {
      case "basic":
      case "cors":
      case "default":
        return true;
    }
    return false;
  }
}
async function __wbg_init(module_or_path) {
  if (wasm !== void 0) return wasm;
  if (module_or_path !== void 0) {
    if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
      ({ module_or_path } = module_or_path);
    } else {
      console.warn("using deprecated parameters for the initialization function; pass a single object instead");
    }
  }
  if (module_or_path === void 0) {
    module_or_path = new URL("probe_web_core_bg.wasm", import.meta.url);
  }
  const imports = __wbg_get_imports();
  if (typeof module_or_path === "string" || typeof Request === "function" && module_or_path instanceof Request || typeof URL === "function" && module_or_path instanceof URL) {
    module_or_path = fetch(module_or_path);
  }
  const { instance, module } = await __wbg_load(await module_or_path, imports);
  return __wbg_finalize_init(instance, module);
}

// src/elf.ts
var RTT_SYMBOL = "_SEGGER_RTT";
var SHT_SYMTAB = 2;
var SHT_DYNSYM = 11;
var u16 = (e, at) => e.view.getUint16(at, e.little);
var u32 = (e, at) => e.view.getUint32(at, e.little);
var off = (e, at) => e.bits64 ? Number(e.view.getBigUint64(at, e.little)) : u32(e, at);
function open(elf) {
  if (elf.length < 64 || elf[0] !== 127 || elf[1] !== 69 || elf[2] !== 76 || elf[3] !== 70) return null;
  const bits64 = elf[4] === 2;
  const little = elf[5] === 1;
  if (elf[4] !== 1 && !bits64 || elf[5] !== 1 && elf[5] !== 2) return null;
  return { view: new DataView(elf.buffer, elf.byteOffset, elf.byteLength), little, bits64 };
}
function elfSymbol(elf, name) {
  const e = open(elf);
  if (!e) return void 0;
  const shoff = off(e, e.bits64 ? 40 : 32);
  const shentsize = u16(e, e.bits64 ? 58 : 46);
  let shnum = u16(e, e.bits64 ? 60 : 48);
  if (!shoff || !shentsize) return void 0;
  if (shnum === 0) shnum = off(e, shoff + (e.bits64 ? 32 : 20));
  if (shoff + shnum * shentsize > elf.length) return void 0;
  const wanted = new TextEncoder().encode(name);
  for (const type of [SHT_SYMTAB, SHT_DYNSYM]) {
    for (let i = 0; i < shnum; i++) {
      const sh = shoff + i * shentsize;
      if (u32(e, sh + 4) !== type) continue;
      const link = u32(e, sh + (e.bits64 ? 40 : 24));
      if (link >= shnum) continue;
      const strSh = shoff + link * shentsize;
      const strOff = off(e, strSh + (e.bits64 ? 24 : 16));
      const strSize = off(e, strSh + (e.bits64 ? 32 : 20));
      const symOff = off(e, sh + (e.bits64 ? 24 : 16));
      const symSize = off(e, sh + (e.bits64 ? 32 : 20));
      const entSize = off(e, sh + (e.bits64 ? 56 : 36)) || (e.bits64 ? 24 : 16);
      if (symOff + symSize > elf.length || strOff + strSize > elf.length) continue;
      for (let s = 0; s + entSize <= symSize; s += entSize) {
        const sym = symOff + s;
        const nameOff = strOff + u32(e, sym);
        if (nameOff + wanted.length + 1 > strOff + strSize) continue;
        let hit = elf[nameOff + wanted.length] === 0;
        for (let c = 0; hit && c < wanted.length; c++) hit = elf[nameOff + c] === wanted[c];
        if (!hit) continue;
        const value = e.bits64 ? e.view.getBigUint64(sym + 8, e.little) : BigInt(u32(e, sym + 4));
        if (value !== 0n) return value;
      }
    }
  }
  return void 0;
}
function elfHasRtt(elf) {
  return elfSymbol(elf, RTT_SYMBOL) !== void 0;
}

// src/registers.generated.ts
var armCommon = [
  { id: 0, name: "R0", bits: 32, float: false, roles: ["Argument", "Return"] },
  { id: 1, name: "R1", bits: 32, float: false, roles: ["Argument", "Return"] },
  { id: 2, name: "R2", bits: 32, float: false, roles: ["Argument"] },
  { id: 3, name: "R3", bits: 32, float: false, roles: ["Argument"] },
  { id: 4, name: "R4", bits: 32, float: false, roles: [] },
  { id: 5, name: "R5", bits: 32, float: false, roles: [] },
  { id: 6, name: "R6", bits: 32, float: false, roles: [] },
  { id: 7, name: "R7", bits: 32, float: false, roles: ["FramePointer"] },
  { id: 8, name: "R8", bits: 32, float: false, roles: [] },
  { id: 9, name: "R9", bits: 32, float: false, roles: [] },
  { id: 10, name: "R10", bits: 32, float: false, roles: [] },
  { id: 11, name: "R11", bits: 32, float: false, roles: [] },
  { id: 12, name: "R12", bits: 32, float: false, roles: [] },
  { id: 13, name: "R13", bits: 32, float: false, roles: ["StackPointer"] },
  { id: 14, name: "R14", bits: 32, float: false, roles: ["ReturnAddress"] },
  { id: 15, name: "R15", bits: 32, float: false, roles: ["ProgramCounter"] }
];
var cortexM = [
  { id: 17, name: "MSP", bits: 32, float: false, roles: ["MainStackPointer"] },
  { id: 18, name: "PSP", bits: 32, float: false, roles: ["ProcessStackPointer"] },
  { id: 20, name: "EXTRA", bits: 32, float: false, roles: ["Other"] },
  { id: 16, name: "XPSR", bits: 32, float: false, roles: ["ProcessorStatus"] }
];
var cortexMFp = [
  { id: 33, name: "FPSCR", bits: 32, float: false, roles: ["FloatingPointStatus"] },
  { id: 64, name: "S0", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 65, name: "S1", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 66, name: "S2", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 67, name: "S3", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 68, name: "S4", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 69, name: "S5", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 70, name: "S6", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 71, name: "S7", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 72, name: "S8", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 73, name: "S9", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 74, name: "S10", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 75, name: "S11", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 76, name: "S12", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 77, name: "S13", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 78, name: "S14", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 79, name: "S15", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 80, name: "S16", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 81, name: "S17", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 82, name: "S18", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 83, name: "S19", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 84, name: "S20", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 85, name: "S21", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 86, name: "S22", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 87, name: "S23", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 88, name: "S24", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 89, name: "S25", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 90, name: "S26", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 91, name: "S27", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 92, name: "S28", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 93, name: "S29", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 94, name: "S30", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 95, name: "S31", bits: 32, float: true, roles: ["FloatingPoint"] }
];
var v8mMain = [
  { id: 30, name: "MSPLIM_NS", bits: 32, float: false, roles: ["Other"] },
  { id: 31, name: "PSPLIM_NS", bits: 32, float: false, roles: ["Other"] }
];
var v8mSecurity = [
  { id: 24, name: "MSP_NS", bits: 32, float: false, roles: ["Other"] },
  { id: 25, name: "PSP_NS", bits: 32, float: false, roles: ["Other"] },
  { id: 26, name: "MSP_S", bits: 32, float: false, roles: ["Other"] },
  { id: 27, name: "PSP_S", bits: 32, float: false, roles: ["Other"] },
  { id: 28, name: "MSPLIM_S", bits: 32, float: false, roles: ["Other"] },
  { id: 29, name: "PSPLIM_S", bits: 32, float: false, roles: ["Other"] },
  { id: 34, name: "EXTRA_S", bits: 32, float: false, roles: ["Other"] },
  { id: 35, name: "EXTRA_NS", bits: 32, float: false, roles: ["Other"] }
];
var riscv = [
  { id: 1969, name: "pc", bits: 64, float: false, roles: ["ProgramCounter"] },
  { id: 4096, name: "x0", bits: 32, float: false, roles: ["Other"] },
  { id: 4097, name: "x1", bits: 32, float: false, roles: ["ReturnAddress"] },
  { id: 4098, name: "x2", bits: 32, float: false, roles: ["StackPointer"] },
  { id: 4099, name: "x3", bits: 32, float: false, roles: ["Other"] },
  { id: 4100, name: "x4", bits: 32, float: false, roles: ["Other"] },
  { id: 4101, name: "x5", bits: 32, float: false, roles: ["Other"] },
  { id: 4102, name: "x6", bits: 32, float: false, roles: ["Other"] },
  { id: 4103, name: "x7", bits: 32, float: false, roles: ["Other"] },
  { id: 4104, name: "x8", bits: 32, float: false, roles: ["FramePointer", "Other"] },
  { id: 4105, name: "x9", bits: 32, float: false, roles: ["Other"] },
  { id: 4106, name: "x10", bits: 32, float: false, roles: ["Argument", "Return"] },
  { id: 4107, name: "x11", bits: 32, float: false, roles: ["Argument", "Return"] },
  { id: 4108, name: "x12", bits: 32, float: false, roles: ["Argument"] },
  { id: 4109, name: "x13", bits: 32, float: false, roles: ["Argument"] },
  { id: 4110, name: "x14", bits: 32, float: false, roles: ["Argument"] },
  { id: 4111, name: "x15", bits: 32, float: false, roles: ["Argument"] },
  { id: 4112, name: "x16", bits: 32, float: false, roles: ["Argument"] },
  { id: 4113, name: "x17", bits: 32, float: false, roles: ["Argument"] },
  { id: 4114, name: "x18", bits: 32, float: false, roles: ["Other"] },
  { id: 4115, name: "x19", bits: 32, float: false, roles: ["Other"] },
  { id: 4116, name: "x20", bits: 32, float: false, roles: ["Other"] },
  { id: 4117, name: "x21", bits: 32, float: false, roles: ["Other"] },
  { id: 4118, name: "x22", bits: 32, float: false, roles: ["Other"] },
  { id: 4119, name: "x23", bits: 32, float: false, roles: ["Other"] },
  { id: 4120, name: "x24", bits: 32, float: false, roles: ["Other"] },
  { id: 4121, name: "x25", bits: 32, float: false, roles: ["Other"] },
  { id: 4122, name: "x26", bits: 32, float: false, roles: ["Other"] },
  { id: 4123, name: "x27", bits: 32, float: false, roles: ["Other"] },
  { id: 4124, name: "x28", bits: 32, float: false, roles: ["Other"] },
  { id: 4125, name: "x29", bits: 32, float: false, roles: ["Other"] },
  { id: 4126, name: "x30", bits: 32, float: false, roles: ["Other"] },
  { id: 4127, name: "x31", bits: 32, float: false, roles: ["Other"] },
  { id: 1, name: "fflags", bits: 32, float: false, roles: [] },
  { id: 2, name: "frm", bits: 32, float: false, roles: [] },
  { id: 3, name: "fcsr", bits: 32, float: false, roles: ["FloatingPointStatus"] },
  { id: 4128, name: "f0", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4129, name: "f1", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4130, name: "f2", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4131, name: "f3", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4132, name: "f4", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4133, name: "f5", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4134, name: "f6", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4135, name: "f7", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4136, name: "f8", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4137, name: "f9", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4138, name: "f10", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4139, name: "f11", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4140, name: "f12", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4141, name: "f13", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4142, name: "f14", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4143, name: "f15", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4144, name: "f16", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4145, name: "f17", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4146, name: "f18", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4147, name: "f19", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4148, name: "f20", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4149, name: "f21", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4150, name: "f22", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4151, name: "f23", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4152, name: "f24", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4153, name: "f25", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4154, name: "f26", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4155, name: "f27", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4156, name: "f28", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4157, name: "f29", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4158, name: "f30", bits: 32, float: true, roles: ["FloatingPoint", "Other"] },
  { id: 4159, name: "f31", bits: 32, float: true, roles: ["FloatingPoint", "Other"] }
];
var xtensa = [
  { id: 65280, name: "pc", bits: 32, float: false, roles: ["ProgramCounter"] },
  { id: 0, name: "a0", bits: 32, float: false, roles: ["ReturnAddress"] },
  { id: 1, name: "sp", bits: 32, float: false, roles: ["StackPointer"] },
  { id: 7, name: "fp", bits: 32, float: false, roles: ["FramePointer"] },
  { id: 65281, name: "ps", bits: 32, float: false, roles: ["ProcessorStatus"] },
  { id: 2, name: "a2", bits: 32, float: false, roles: ["Argument", "Return"] },
  { id: 3, name: "a3", bits: 32, float: false, roles: ["Argument", "Return"] },
  { id: 4, name: "a4", bits: 32, float: false, roles: ["Argument", "Return"] },
  { id: 5, name: "a5", bits: 32, float: false, roles: ["Argument", "Return"] },
  { id: 6, name: "a6", bits: 32, float: false, roles: ["Argument"] },
  { id: 8, name: "a8", bits: 32, float: false, roles: [] },
  { id: 9, name: "a9", bits: 32, float: false, roles: [] },
  { id: 10, name: "a10", bits: 32, float: false, roles: [] },
  { id: 11, name: "a11", bits: 32, float: false, roles: [] },
  { id: 12, name: "a12", bits: 32, float: false, roles: [] },
  { id: 13, name: "a13", bits: 32, float: false, roles: [] },
  { id: 14, name: "a14", bits: 32, float: false, roles: [] },
  { id: 15, name: "a15", bits: 32, float: false, roles: [] },
  { id: 512, name: "f0", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 513, name: "f1", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 514, name: "f2", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 515, name: "f3", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 516, name: "f4", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 517, name: "f5", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 518, name: "f6", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 519, name: "f7", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 520, name: "f8", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 521, name: "f9", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 522, name: "f10", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 523, name: "f11", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 524, name: "f12", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 525, name: "f13", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 526, name: "f14", bits: 32, float: true, roles: ["FloatingPoint"] },
  { id: 527, name: "f15", bits: 32, float: true, roles: ["FloatingPoint"] }
];

// src/debugger.ts
var STEP_MODES = {
  instruction: "StepInstruction",
  over: "OverStatement",
  into: "IntoStatement",
  out: "OutOfStatement"
};
function wireSourceLocation(l) {
  const column = l.column === null ? null : l.column === "LeftEdge" ? 1 : Number(l.column.Column);
  return { path: l.path, line: l.line === null ? null : Number(l.line), column };
}
function isSemihostingHalt(s) {
  if (typeof s !== "object" || !("Halted" in s)) return false;
  const r = s.Halted;
  return typeof r === "object" && "Breakpoint" in r && typeof r.Breakpoint === "object" && "Semihosting" in r.Breakpoint;
}
function runState(s) {
  if (s === "Running") return "running";
  if (s === "Sleeping") return "sleeping";
  if (s === "LockedUp") return "locked-up";
  if (typeof s === "object" && "Halted" in s) return "halted";
  return "unknown";
}
function registerValueToBigInt(v) {
  if ("U32" in v) return BigInt(v.U32 >>> 0);
  if ("U64" in v) return v.U64;
  return v.U128;
}
function registerValueFromBigInt(info, value) {
  if (info.bits <= 32) return { U32: Number(BigInt.asUintN(32, value)) };
  if (info.bits <= 64) return { U64: BigInt.asUintN(64, value) };
  return { U128: BigInt.asUintN(128, value) };
}
function registerTable(coreType, fpu) {
  switch (coreType) {
    case "Armv6m":
      return [...armCommon, ...cortexM];
    case "Armv7m":
    case "Armv7em":
      return [...armCommon, ...cortexM, ...fpu ? cortexMFp : []];
    case "Armv8m":
      return [...armCommon, ...cortexM, ...v8mMain, ...v8mSecurity, ...fpu ? cortexMFp : []];
    case "Riscv":
    case "Riscv64":
      return riscv;
    case "Xtensa":
      return xtensa;
    default:
      return armCommon;
  }
}
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
var Debugger = class extends EventTarget {
  /** Apps normally use {@link Session.debugger}; tests can pass a fake session here. */
  constructor(session, options = {}) {
    super();
    this.rttBusy = false;
    this.queue = Promise.resolve();
    this.polling = false;
    this.disposed = false;
    this.lastState = null;
    this.registers = null;
    this.coreType = null;
    /** Increments whenever the core resumes; results tied to a stop carry it. */
    this.epoch = 0;
    this.frames = null;
    this.framesEpoch = -1;
    /** Variable references handed out during the current epoch (the server panics on unknown ones). */
    this.liveRefs = /* @__PURE__ */ new Set();
    this.hasDebugInfo = false;
    this.sourceBreakpoints = /* @__PURE__ */ new Map();
    this.instructionBreakpoints = [];
    /** Hardware breakpoint addresses set on the target, with how many breakpoints use each. */
    this.hwRefs = /* @__PURE__ */ new Map();
    this.nextBreakpointId = 1;
    this.rtt = null;
    /** The core's state as last seen (by the poller, or by the debugger's own calls). */
    this.state = "unknown";
    /** The current stop, or `null` while the core is not halted. */
    this.lastStop = null;
    this.session = session;
    this.coreIndex = options.core ?? 0;
    this.core = session.core(this.coreIndex);
    this.opts = {
      pollRunningMs: options.pollRunningMs ?? 50,
      pollHaltedMs: options.pollHaltedMs ?? 200,
      haltTimeoutMs: options.haltTimeoutMs ?? 500,
      stepOut: options.stepOut ?? "auto",
      stepOutTimeoutMs: options.stepOutTimeoutMs ?? 5e3
    };
  }
  /** The core is about to move: frame and variable handles from the last stop become stale. */
  invalidate() {
    this.epoch++;
    this.frames = null;
    this.liveRefs.clear();
  }
  /** Serialize a call behind every earlier one. */
  exclusive(fn) {
    const next = this.queue.then(fn, fn);
    this.queue = next.catch(() => {
    });
    return next;
  }
  emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
  /** Record a new state; emits `stopped`/`continued` only on transitions. */
  noteStatus(status, pc) {
    const next = runState(status);
    const prev = this.lastState;
    this.lastState = next;
    this.state = next;
    if (next === prev) return;
    if (next === "halted" && typeof status === "object") {
      if (prev !== null && prev !== "halted") {
        this.epoch++;
        this.frames = null;
        this.liveRefs.clear();
      }
      const at = pc ?? this.lastStop?.pc ?? 0n;
      const isBreakpoint = typeof status.Halted === "object" && "Breakpoint" in status.Halted;
      this.lastStop = { reason: status.Halted, pc: at, breakpoints: isBreakpoint ? this.breakpointsAt(at) : [] };
      if (this.rtt) this.rtt.flushAfterStop = true;
      this.emit("stopped", this.lastStop);
    } else if (next === "running" || next === "sleeping") {
      this.lastStop = null;
      this.emit("continued");
    } else if (next === "locked-up") {
      this.emit("locked-up");
    }
    this.emit("state", next);
  }
  /** Current status, read now (not from the poller). */
  refresh() {
    return this.exclusive(async () => {
      let status = await this.core.raw.status();
      if (isSemihostingHalt(status) && this.core.raw.handleSemihosting) {
        const result = await this.core.raw.handleSemihosting();
        for (const ev of result.events) {
          const text = typeof ev === "object" && "LogToConsole" in ev ? ev.LogToConsole + "\n" : typeof ev === "object" && "RttOutput" in ev ? ev.RttOutput.data : null;
          if (text !== null) this.emit("output", { source: "semihosting", text });
        }
        status = result.status;
      }
      const pc = runState(status) === "halted" && this.lastState !== "halted" ? await this.readPcUnlocked() : void 0;
      this.noteStatus(status, pc);
      return this.state;
    });
  }
  /** Start polling `core/status` (idempotent). Stops on `dispose()`. */
  start() {
    if (this.polling || this.disposed) return;
    this.polling = true;
    void (async () => {
      while (!this.disposed) {
        try {
          await this.refresh();
          if (this.rtt && (this.state === "running" || this.state === "sleeping" || this.rtt.flushAfterStop)) {
            this.rtt.flushAfterStop = false;
            await this.pollRtt();
          }
        } catch (e) {
          this.emit("error", e);
        }
        await sleep(this.state === "halted" ? this.opts.pollHaltedMs : this.opts.pollRunningMs);
      }
      this.polling = false;
    })();
  }
  /** Stop the poller. The debugger does not detach or resume the core. */
  dispose() {
    this.disposed = true;
  }
  async readPcUnlocked() {
    const table = await this.registerTableUnlocked();
    const pc = table.find((r) => r.roles.includes("ProgramCounter"));
    if (!pc) return 0n;
    const [res] = await this.core.raw.readRegisters(new Uint16Array([pc.id]));
    return res && "Ok" in res.result ? registerValueToBigInt(res.result.Ok) : 0n;
  }
  async registerTableUnlocked() {
    if (!this.registers) {
      const meta = await this.session.targetMetadata();
      const coreType = meta.cores.find((c) => c.index === this.coreIndex)?.core_type ?? "Armv7m";
      this.coreType = coreType;
      const coreMeta = await this.core.raw.metadata();
      let table = registerTable(coreType, coreMeta.fpu_support);
      const fpCount = coreMeta.floating_point_register_count;
      if (fpCount !== null) {
        let seen = 0;
        table = table.filter((r) => !(r.roles.includes("FloatingPoint") && seen++ >= Number(fpCount)));
      }
      this.registers = table;
    }
    return this.registers;
  }
  /** Register names, ids and widths for this core. */
  registerTable() {
    return this.exclusive(() => this.registerTableUnlocked());
  }
  // ------------------------------------------------------------ run control
  /** Halt; emits `stopped` with reason `Request`. */
  pause() {
    return this.exclusive(async () => {
      const info = await this.core.raw.halt(this.opts.haltTimeoutMs);
      this.noteStatus({ Halted: "Request" }, info.pc);
      return this.lastStop;
    });
  }
  /** Resume. Clears the server's per-core debug state first, so no stale frame or variable ids survive. */
  continue() {
    return this.exclusive(async () => {
      await this.session.raw.clearCoreDebugState(this.coreIndex);
      this.invalidate();
      await this.core.raw.run();
      this.noteStatus("Running");
    });
  }
  /**
   * Step (`instruction` needs no debug info; the others need `loadDebugInfo`). Emits `stopped` with reason `Step`.
   * Resolves with the new program counter and, when the step did not go exactly as asked (e.g.
   * step out timed out before reaching the caller), a `warning` to show the user.
   */
  step(mode) {
    return this.exclusive(async () => {
      if (mode === "out" && await this.stepOutStrategyUnlocked() === "caller-breakpoint") {
        const stepped = await this.stepOutToCallerUnlocked();
        if (stepped) return stepped;
      }
      await this.session.raw.clearCoreDebugState(this.coreIndex);
      this.invalidate();
      const pc = this.lastStop?.pc;
      const lifted = mode !== "instruction" && pc !== void 0 && this.hwRefs.has(pc) ? pc : null;
      if (lifted !== null) await this.core.raw.clearHwBreakpoints(new BigUint64Array([lifted]));
      let res;
      try {
        res = await this.session.raw.step(this.coreIndex, STEP_MODES[mode]);
      } finally {
        if (lifted !== null) await this.core.raw.setHwBreakpoints(new BigUint64Array([lifted]));
      }
      this.lastState = null;
      this.noteStatus({ Halted: "Step" }, res.program_counter);
      return { pc: res.program_counter, warning: res.warning };
    });
  }
  async stepOutStrategyUnlocked() {
    const configured = this.opts.stepOut;
    if (configured !== "auto") return configured;
    await this.registerTableUnlocked();
    return this.coreType === "Xtensa" ? "caller-breakpoint" : "server";
  }
  /**
   * Step out by running to the caller's return address, which the stack trace already knows.
   *
   * Returns null when it cannot be done — no caller frame, or no comparator free — so the caller
   * can fall back to probe-rs's own step out. A recursive function can hit the same address in a
   * deeper frame, so the stop only counts once the stack pointer is above where it started.
   */
  async stepOutToCallerUnlocked() {
    const frames = await this.framesUnlocked(8);
    const caller = frames.slice(1).find((f) => !f.inlined);
    if (!caller) return null;
    const table = await this.registerTableUnlocked();
    const spId = table.find((r) => r.roles.includes("StackPointer"))?.id;
    const spBefore = spId === void 0 ? null : await this.readRegisterUnlocked(spId);
    const already = this.hwRefs.has(caller.pc);
    if (!already) {
      const failed = await this.acquire([caller.pc]);
      if (failed.has(caller.pc)) return null;
    }
    const deadline = Date.now() + this.opts.stepOutTimeoutMs;
    try {
      for (; ; ) {
        await this.session.raw.clearCoreDebugState(this.coreIndex);
        this.invalidate();
        await this.core.raw.run();
        const status = Date.now() >= deadline ? null : await this.waitForHaltUnlocked(deadline);
        if (!status) {
          const info = await this.core.raw.halt(this.opts.haltTimeoutMs);
          this.lastState = null;
          this.noteStatus({ Halted: "Request" }, info.pc);
          return { pc: info.pc, warning: "step out timed out; the caller was not reached" };
        }
        const pc = await this.readPcUnlocked();
        const sp = spId === void 0 ? null : await this.readRegisterUnlocked(spId);
        const returned = spBefore === null || sp === null || sp > spBefore;
        if (pc !== caller.pc || returned) {
          this.lastState = null;
          this.noteStatus(pc === caller.pc ? { Halted: "Step" } : { Halted: { Breakpoint: "Hardware" } }, pc);
          return { pc, warning: null };
        }
        if (Date.now() >= deadline) {
          const info = await this.core.raw.halt(this.opts.haltTimeoutMs);
          this.lastState = null;
          this.noteStatus({ Halted: "Request" }, info.pc);
          return { pc: info.pc, warning: "step out timed out; the caller was not reached" };
        }
      }
    } finally {
      if (!already) await this.release([caller.pc]);
    }
  }
  async readRegisterUnlocked(id) {
    const [res] = await this.core.raw.readRegisters(new Uint16Array([id]));
    return res && "Ok" in res.result ? registerValueToBigInt(res.result.Ok) : null;
  }
  /** Poll until the core halts, or `deadline` passes (in which case: null). */
  async waitForHaltUnlocked(deadline) {
    for (; ; ) {
      const status = await this.core.raw.status();
      if (runState(status) === "halted") return status;
      if (Date.now() >= deadline) return null;
      await sleep(this.opts.pollRunningMs);
    }
  }
  /** Reset and keep running. Breakpoints are armed again (see `resetAndHalt`). */
  reset() {
    return this.exclusive(async () => {
      await this.session.raw.clearCoreDebugState(this.coreIndex);
      this.invalidate();
      if (!this.hasBreakpoints()) {
        await this.core.raw.reset();
        this.noteStatus("Running");
        return false;
      }
      await this.core.raw.resetAndHalt(this.opts.haltTimeoutMs);
      return true;
    }).then(async (rearm) => {
      if (!rearm) return;
      await this.reapplyBreakpoints();
      await this.exclusive(async () => {
        await this.core.raw.run();
        this.noteStatus("Running");
      });
    });
  }
  /**
   * Reset and halt at the reset vector; emits `stopped`. Breakpoints are armed again afterwards:
   * a reset clears the hardware comparators on some targets (MCX family, ESP32-S3).
   */
  resetAndHalt() {
    return this.exclusive(async () => {
      await this.session.raw.clearCoreDebugState(this.coreIndex);
      this.invalidate();
      const info = await this.core.raw.resetAndHalt(this.opts.haltTimeoutMs);
      this.lastState = null;
      this.noteStatus({ Halted: "Request" }, info.pc);
      return this.lastStop;
    }).then(async (stop) => {
      if (this.hasBreakpoints()) await this.reapplyBreakpoints();
      return stop;
    });
  }
  hasBreakpoints() {
    return this.sourceBreakpoints.size > 0 || this.instructionBreakpoints.length > 0;
  }
  /** Halt the core when it takes this exception (e.g. `HardFault`, `CoreReset`). */
  enableVectorCatch(condition) {
    return this.exclusive(() => this.core.raw.enableVectorCatch(condition));
  }
  // ------------------------------------------------------------ debug info, stack, variables
  /** Upload an ELF (content-hash cached on the server) and load its DWARF. Needed for statement
   *  stepping, source breakpoints, stack traces with names, and every variables query. */
  loadDebugInfo(elf, name = "firmware.elf") {
    return this.exclusive(async () => {
      await this.session.raw.loadDebugInfo(elf, name);
      this.hasDebugInfo = true;
      this.frames = null;
      this.liveRefs.clear();
    }).then(async () => {
      if (this.sourceBreakpoints.size) await this.reapplyBreakpoints();
    });
  }
  /** Load a CMSIS-SVD file; its peripherals appear as the Peripherals scope. */
  loadSvd(svd, name = "device.svd") {
    return this.exclusive(() => this.session.raw.loadSvd(this.coreIndex, svd, name));
  }
  /** Unload the SVD, removing the Peripherals scope. */
  clearSvd() {
    return this.exclusive(() => this.session.raw.clearSvd(this.coreIndex));
  }
  requireHalted(what) {
    if (this.state !== "halted") {
      throw Object.assign(new Error(`${what} needs a halted core (state: ${this.state})`), { kind: "not-halted" });
    }
  }
  requireDebugInfo(what) {
    if (!this.hasDebugInfo) {
      throw Object.assign(new Error(`${what} needs debug info: call loadDebugInfo first`), { kind: "no-debug-info" });
    }
  }
  async framesUnlocked(limit) {
    if (this.frames && this.framesEpoch === this.epoch) return this.frames;
    this.requireHalted("a stack trace");
    const traces = await this.session.raw.richStackTrace(this.coreIndex, limit);
    const trace = traces.cores.find((c) => c.core === this.coreIndex) ?? traces.cores[0];
    this.liveRefs.clear();
    this.frames = (trace?.frames ?? []).map((f) => {
      this.liveRefs.add(f.id);
      return {
        id: f.id,
        functionName: f.function_name,
        pc: registerValueToBigInt(f.program_counter),
        inlined: f.is_inlined,
        source: f.location ? { path: f.location.file, line: f.location.line === null ? null : Number(f.location.line), column: f.location.column === null ? null : Number(f.location.column) } : null,
        epoch: this.epoch
      };
    });
    this.framesEpoch = this.epoch;
    return this.frames;
  }
  /** Stack frames of the current stop (taken once per stop, then cached). The core must be halted. */
  stackTrace(limit = 200) {
    return this.exclusive(() => this.framesUnlocked(limit));
  }
  checkFrame(frameId) {
    if (!this.frames || this.framesEpoch !== this.epoch || !this.frames.some((f) => f.id === frameId)) {
      throw Object.assign(new Error(`frame ${frameId} is not part of the current stop`), { kind: "stale-reference" });
    }
  }
  checkRef(reference) {
    if (!this.liveRefs.has(reference)) {
      throw Object.assign(new Error(`variables reference ${reference} is not from the current stop`), { kind: "stale-reference" });
    }
  }
  /** Scopes of a frame: Static, Peripherals (with an SVD), Registers, Variables. */
  scopes(frameId) {
    return this.exclusive(async () => {
      this.requireDebugInfo("scopes");
      await this.framesUnlocked(200);
      this.checkFrame(frameId);
      const scopes = await this.session.raw.scopes(this.coreIndex, frameId);
      return scopes.map((sc) => {
        const reference = Number(sc.variables_reference);
        if (reference) this.liveRefs.add(reference);
        return { name: sc.name, reference, expensive: sc.expensive, hint: sc.presentation_hint };
      });
    });
  }
  /** Children of a scope or variable. `filter`: `indexed` or `named` to page large aggregates. */
  variables(reference, filter) {
    return this.exclusive(async () => {
      this.requireDebugInfo("variables");
      this.checkRef(reference);
      const vars = await this.session.raw.variables(this.coreIndex, reference, filter ?? null);
      return vars.map((v) => {
        const child = Number(v.variables_reference);
        if (child) this.liveRefs.add(child);
        return {
          name: v.name,
          value: v.value,
          type: v.type_,
          reference: child,
          parent: reference,
          evaluateName: v.evaluate_name,
          memoryReference: v.memory_reference,
          namedChildren: v.named_variables === null ? null : Number(v.named_variables),
          indexedChildren: v.indexed_variables === null ? null : Number(v.indexed_variables)
        };
      });
    });
  }
  /** Look up a register, a variable in the frame, or a static by name (probe-rs has no expression parser). */
  evaluate(expression, frameId) {
    return this.exclusive(async () => {
      this.requireDebugInfo("evaluate");
      await this.framesUnlocked(200);
      if (frameId !== void 0) this.checkFrame(frameId);
      const r = await this.session.raw.evaluate(this.coreIndex, frameId ?? null, expression);
      const reference = Number(r.variables_reference);
      if (reference) this.liveRefs.add(reference);
      return { value: r.result, type: r.type_, reference, memoryReference: r.memory_reference };
    });
  }
  /** Write a variable's value (parsed by probe-rs for the variable's type). Registers: use `writeRegister`. */
  setVariable(variable, value) {
    return this.exclusive(async () => {
      this.requireDebugInfo("setVariable");
      this.requireHalted("setVariable");
      this.checkRef(variable.parent);
      const r = await this.session.raw.setVariable(this.coreIndex, BigInt(variable.parent), variable.name, value);
      const reference = Number(r.variables_reference);
      if (reference) this.liveRefs.add(reference);
      return { value: r.value, type: r.type_, reference, memoryReference: r.memory_reference };
    });
  }
  // ------------------------------------------------------------ breakpoints
  breakpointsAt(address) {
    return this.allBreakpoints().filter((b) => b.verified && b.address === address).map((b) => b.id);
  }
  allBreakpoints() {
    return [...[...this.sourceBreakpoints.values()].flat(), ...this.instructionBreakpoints];
  }
  /** Every breakpoint, source then instruction. */
  breakpoints() {
    return this.allBreakpoints();
  }
  /** Set comparators for addresses not yet on the target; returns an error message per failed address. */
  async acquire(addresses) {
    const failed = /* @__PURE__ */ new Map();
    const fresh = [...new Set(addresses)].filter((a) => !this.hwRefs.has(a));
    if (fresh.length) {
      const results = await this.core.raw.setHwBreakpoints(new BigUint64Array(fresh));
      fresh.forEach((a, i) => {
        const r = results[i];
        if (r && "Err" in r) failed.set(a, r.Err);
      });
    }
    for (const a of addresses) {
      if (!failed.has(a)) this.hwRefs.set(a, (this.hwRefs.get(a) ?? 0) + 1);
    }
    return failed;
  }
  /** Drop one use of each address; clears comparators nothing uses any more. */
  async release(addresses) {
    const clear = [];
    for (const a of addresses) {
      const n = (this.hwRefs.get(a) ?? 0) - 1;
      if (n > 0) this.hwRefs.set(a, n);
      else if (this.hwRefs.delete(a)) clear.push(a);
    }
    if (clear.length) await this.core.raw.clearHwBreakpoints(new BigUint64Array(clear));
  }
  verifiedAddresses(list) {
    return list.filter((b) => b.verified && b.address !== null).map((b) => b.address);
  }
  async placeSource(path, specs) {
    if (!specs.length) return [];
    const resolutions = await this.session.raw.resolveSourceBreakpoints(
      specs.map((sp) => ({ path, line: BigInt(sp.line), column: sp.column === void 0 ? null : BigInt(sp.column) }))
    );
    const placed = resolutions.map((r, i) => {
      const bp = r.breakpoint;
      return {
        id: this.nextBreakpointId++,
        kind: "source",
        path,
        line: specs[i].line,
        column: specs[i].column ?? null,
        verified: !!bp,
        address: bp ? bp.address : null,
        source: bp ? wireSourceLocation(bp.source_location) : null,
        message: bp ? null : r.error ?? "no code at this location"
      };
    });
    const failed = await this.acquire(this.verifiedAddresses(placed));
    for (const b of placed) {
      if (b.address !== null && failed.has(b.address)) {
        b.verified = false;
        b.message = failed.get(b.address);
      }
    }
    return placed;
  }
  /**
   * Replace the breakpoints in one source file (as DAP `setBreakpoints` does). `path` may be the
   * absolute build path or a relative suffix such as `src/main.rs`. Needs debug info.
   */
  setSourceBreakpoints(path, specs) {
    return this.exclusive(async () => {
      this.requireDebugInfo("source breakpoints");
      await this.release(this.verifiedAddresses(this.sourceBreakpoints.get(path) ?? []));
      const placed = await this.placeSource(path, specs);
      if (placed.length) this.sourceBreakpoints.set(path, placed);
      else this.sourceBreakpoints.delete(path);
      this.emit("breakpoints", this.allBreakpoints());
      return placed;
    });
  }
  /** Replace all instruction (address) breakpoints. */
  setInstructionBreakpoints(addresses) {
    return this.exclusive(async () => {
      await this.release(this.verifiedAddresses(this.instructionBreakpoints));
      const wanted = addresses.map((a) => BigInt(a));
      const failed = await this.acquire(wanted);
      const locations = this.hasDebugInfo && wanted.length ? await this.session.raw.resolveSourceLocations(new BigUint64Array(wanted)) : [];
      this.instructionBreakpoints = wanted.map((address, i) => ({
        id: this.nextBreakpointId++,
        kind: "instruction",
        path: null,
        line: null,
        column: null,
        verified: !failed.has(address),
        address,
        source: locations[i] ? wireSourceLocation(locations[i]) : null,
        message: failed.get(address) ?? null
      }));
      this.emit("breakpoints", this.allBreakpoints());
      return this.instructionBreakpoints;
    });
  }
  /** Remove every breakpoint from the target. */
  clearBreakpoints() {
    return this.exclusive(async () => {
      const all = [...this.hwRefs.keys()];
      this.hwRefs.clear();
      this.sourceBreakpoints.clear();
      this.instructionBreakpoints = [];
      if (all.length) await this.core.raw.clearHwBreakpoints(new BigUint64Array(all));
      this.emit("breakpoints", []);
    });
  }
  /**
   * Set every breakpoint again: after loading a new ELF (source lines may map elsewhere) or on
   * targets that lose comparators on reset (MCX family, ESP32-S3); `reset`/`resetAndHalt` call it.
   */
  reapplyBreakpoints() {
    return this.exclusive(async () => {
      const sources = [...this.sourceBreakpoints.entries()].map(([path, list]) => [path, list.map((b) => ({ line: b.line, column: b.column ?? void 0 }))]);
      const instructions = this.instructionBreakpoints.map((b) => b.address);
      const all = [...this.hwRefs.keys()];
      this.hwRefs.clear();
      if (all.length) await this.core.raw.clearHwBreakpoints(new BigUint64Array(all)).catch(() => {
      });
      this.sourceBreakpoints.clear();
      if (this.hasDebugInfo) {
        for (const [path, specs] of sources) this.sourceBreakpoints.set(path, await this.placeSource(path, specs));
      }
      const failed = await this.acquire(instructions);
      this.instructionBreakpoints = this.instructionBreakpoints.map((b) => ({ ...b, verified: !failed.has(b.address), message: failed.get(b.address) ?? null }));
      this.emit("breakpoints", this.allBreakpoints());
      return this.allBreakpoints();
    });
  }
  // ------------------------------------------------------------ source & disassembly
  /** Source locations for addresses (null where there is no line information). */
  resolveSourceLocations(addresses) {
    return this.exclusive(async () => {
      this.requireDebugInfo("resolveSourceLocations");
      const locs = await this.session.raw.resolveSourceLocations(new BigUint64Array(addresses.map((a) => BigInt(a))));
      return locs.map((l) => l ? wireSourceLocation(l) : null);
    });
  }
  /**
   * Whether this connection can disassemble. `probe-rs serve` can; the WebUSB worker cannot
   * (probe-rs uses capstone, which is C code). Views should show that instead of an error.
   */
  get canDisassemble() {
    return this.session.supports?.("core/disassemble") ?? true;
  }
  /**
   * Disassemble `count` instructions starting at `address` shifted by `instructionOffset`
   * instructions (negative looks backwards, as DAP `disassemble` does). Needs `probe-rs serve`:
   * over WebUSB it rejects with `kind: 'unsupported'` (see {@link Debugger.canDisassemble}).
   */
  disassemble(address, count, instructionOffset = 0, byteOffset = 0) {
    if (!this.canDisassemble) {
      return Promise.reject(Object.assign(new Error("disassembly is not available on this connection (the WebUSB transport has no disassembler)"), { kind: "unsupported" }));
    }
    return this.exclusive(async () => {
      const list = await this.session.raw.disassemble(this.coreIndex, BigInt(address), BigInt(byteOffset), BigInt(instructionOffset), BigInt(count));
      return list.map((ins) => ({
        address: BigInt(ins.address),
        text: ins.instruction,
        bytes: ins.instruction_bytes,
        source: ins.location?.path ? { path: ins.location.path, line: ins.line === null ? null : Number(ins.line), column: ins.column === null ? null : Number(ins.column) } : null
      }));
    });
  }
  // ------------------------------------------------------------ target output
  /**
   * Show the firmware's RTT output while debugging: creates an RTT client (with an exact scan
   * region when `elf` links `_SEGGER_RTT`) and polls its up channels whenever the poller runs
   * (`start()`); output arrives as `output` events. Semihosting output is reported the same way
   * without calling this.
   */
  enableRtt(options = {}) {
    return this.exclusive(async () => {
      if (!this.session.createRttClient) throw Object.assign(new Error("RTT needs an SDK session"), { kind: "unsupported" });
      await this.session.createRttClient({ elf: options.elf, channels: options.channels });
      this.rtt = { channels: null, flushAfterStop: false };
    });
  }
  /** Read RTT once now (the poller does this while the core runs). */
  pollRtt() {
    return this.exclusive(async () => {
      const rtt = this.rtt;
      const raw = this.session.raw;
      if (!rtt || !raw.rttChannels || !raw.pollRtt || this.rttBusy) return;
      this.rttBusy = true;
      try {
        if (!rtt.channels) {
          try {
            const ch = await raw.rttChannels();
            if (!ch.up.length) return;
            rtt.channels = ch.up.map((c) => c.number);
          } catch {
            return;
          }
        }
        const outputs = await raw.pollRtt(new Uint32Array(rtt.channels));
        for (const o of outputs) {
          if (o.kind === "bytes") {
            this.emit("rtt-bytes", { channel: o.channel, bytes: Uint8Array.from(o.bytes) });
            continue;
          }
          const text = o.kind === "text" ? o.text : o.kind === "defmt" ? o.lines.map((l) => `${l.level ? l.level.toUpperCase() + " " : ""}${l.message}
`).join("") : null;
          if (text) this.emit("output", { source: "rtt", channel: o.channel, text });
        }
      } finally {
        this.rttBusy = false;
      }
    });
  }
  // ------------------------------------------------------------ registers & memory
  /** Read every register in the table; registers the core does not have are left out. */
  readRegisters() {
    return this.exclusive(async () => {
      const table = await this.registerTableUnlocked();
      const results = await this.core.raw.readRegisters(new Uint16Array(table.map((r) => r.id)));
      const byId = new Map(table.map((r) => [r.id, r]));
      const out = [];
      for (const r of results) {
        const info = byId.get(r.id);
        if (info && "Ok" in r.result) out.push({ info, value: registerValueToBigInt(r.result.Ok) });
      }
      return out;
    });
  }
  /** Write a register by name (case-insensitive) or id. The core must be halted. */
  writeRegister(register, value) {
    return this.exclusive(async () => {
      const table = await this.registerTableUnlocked();
      const info = typeof register === "number" ? table.find((r) => r.id === register) : table.find((r) => r.name.toLowerCase() === register.toLowerCase());
      if (!info) throw Object.assign(new Error(`unknown register ${register}`), { kind: "unknown-register" });
      await this.core.raw.writeRegister(info.id, registerValueFromBigInt(info, value));
    });
  }
  /** Read up to `count` bytes; a shorter result means the rest is unreadable. */
  readMemory(address, count) {
    return this.exclusive(() => this.core.raw.readBytes(BigInt(address), count));
  }
  /** Write bytes starting at `address`. */
  writeMemory(address, data) {
    return this.exclusive(() => this.core.raw.writeMemory8(BigInt(address), data));
  }
};

// src/sources.ts
var norm = (p) => p.replace(/\\/g, "/");
function matchSourcePath(path, candidates) {
  const target = norm(path);
  let best = null;
  for (const c of candidates) {
    const cand = norm(c).replace(/^\.?\//, "");
    if (!cand) continue;
    const ok = target === cand || target.endsWith("/" + cand);
    if (ok && (best === null || cand.length > best.length)) best = cand;
  }
  return best;
}
var UrlSourceProvider = class {
  /** `base`: the URL the sources are served under. `prefix`: the build-time directory it corresponds to. */
  constructor(opts) {
    this.cache = /* @__PURE__ */ new Map();
    this.base = opts.base.endsWith("/") ? opts.base : opts.base + "/";
    this.prefix = norm(opts.prefix).replace(/\/?$/, "/");
  }
  /** The path relative to `prefix`, or `null` if `path` is outside it. */
  async resolve(path) {
    const p = norm(path);
    return p.startsWith(this.prefix) ? p.slice(this.prefix.length) : null;
  }
  /** Fetch the file (once; results are cached). `null` if it is outside `prefix` or the fetch fails. */
  read(path) {
    let hit = this.cache.get(path);
    if (!hit) {
      hit = this.resolve(path).then(async (rel) => {
        if (rel === null) return null;
        const res = await fetch(this.base + rel.split("/").map(encodeURIComponent).join("/"));
        return res.ok ? res.text() : null;
      });
      this.cache.set(path, hit);
    }
    return hit;
  }
};
var DirectorySourceProvider = class _DirectorySourceProvider {
  /** `maxFiles` caps how many files are indexed (default 20 000), so picking a huge tree stays cheap. */
  constructor(root, opts = {}) {
    this.index = null;
    this.root = root;
    this.maxFiles = opts.maxFiles ?? 2e4;
  }
  static {
    /** Directory names never indexed (dot-directories are skipped as well). */
    this.SKIP = /* @__PURE__ */ new Set(["target", "node_modules", ".git"]);
  }
  /** Forget the index; the tree is walked again on the next lookup. */
  reindex() {
    this.index = null;
  }
  build() {
    if (!this.index) {
      this.index = (async () => {
        const files = /* @__PURE__ */ new Map();
        const walk = async (dir, prefix) => {
          for await (const entry of dir.values()) {
            if (files.size >= this.maxFiles) return;
            if (entry.kind === "directory") {
              if (_DirectorySourceProvider.SKIP.has(entry.name) || entry.name.startsWith(".")) continue;
              await walk(entry, `${prefix}${entry.name}/`);
            } else {
              files.set(`${prefix}${entry.name}`, entry);
            }
          }
        };
        await walk(this.root, "");
        return files;
      })();
    }
    return this.index;
  }
  /** The workspace-relative file `path` maps to (see {@link matchSourcePath}), or `null`. */
  async resolve(path) {
    return matchSourcePath(path, (await this.build()).keys());
  }
  /** The text of the file `path` maps to, or `null` if none matches. */
  async read(path) {
    const files = await this.build();
    const rel = matchSourcePath(path, files.keys());
    if (rel === null) return null;
    return (await files.get(rel).getFile()).text();
  }
};

// src/config.ts
function protocol(value) {
  if (typeof value !== "string") return void 0;
  const v = value.toLowerCase();
  return v === "swd" ? "Swd" : v === "jtag" ? "Jtag" : void 0;
}
function parseTomlScalars(text) {
  const out = /* @__PURE__ */ new Map();
  let table = "";
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    let quote = null;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quote) {
        if (c === quote) quote = null;
      } else if (c === '"' || c === "'") quote = c;
      else if (c === "#") {
        line = line.slice(0, i);
        break;
      }
    }
    line = line.trim();
    if (!line) continue;
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) {
      table = header[1].trim();
      continue;
    }
    const equals = line.indexOf("=");
    const name = line.slice(0, Math.max(equals, 0)).trim();
    if (!/^[A-Za-z0-9_-]+$/.test(name)) continue;
    const key = table ? `${table}.${name}` : name;
    const value = line.slice(equals + 1).trim();
    if (/^"(.*)"$/.test(value) || /^'(.*)'$/.test(value)) {
      out.set(key, value.slice(1, -1));
    } else if (value === "true" || value === "false") {
      out.set(key, value === "true");
    } else if (/^[+-]?\d+$/.test(value)) {
      out.set(key, Number(value));
    }
  }
  return out;
}
function fromEmbedToml(text, profile = "default") {
  const values = parseTomlScalars(text);
  const applied = [];
  const config = { applied };
  const get = (section, key) => values.get(`${profile}.${section}.${key}`) ?? values.get(`${section}.${key}`);
  const chip = get("general", "chip");
  if (typeof chip === "string" && chip) {
    config.chip = chip;
    applied.push("chip");
  }
  const serial = get("probe", "serial");
  if (typeof serial === "string" && serial) {
    config.probe = serial;
    applied.push("probe");
  }
  const wire = protocol(get("probe", "protocol"));
  if (wire) {
    config.protocol = wire;
    applied.push("protocol");
  }
  const speed = get("probe", "speed");
  if (typeof speed === "number" && speed > 0) {
    config.speed = speed;
    applied.push("speed");
  }
  const underReset = get("general", "connect_under_reset");
  if (typeof underReset === "boolean") {
    config.connectUnderReset = underReset;
    applied.push("connectUnderReset");
  }
  const host = get("remote", "host");
  if (typeof host === "string" && host) {
    config.url = /^wss?:\/\//.test(host) ? host : `ws://${host}`;
    applied.push("url");
  }
  const token = get("remote", "token");
  if (typeof token === "string" && token) {
    config.token = token;
    applied.push("token");
  }
  return config;
}
function fromLaunchJson(text, name) {
  const parsed = JSON.parse(text);
  const root = parsed;
  const candidates = Array.isArray(root.configurations) ? root.configurations : [parsed];
  const chosen = (name ? candidates.find((c) => c.name === name) : void 0) ?? candidates.find((c) => typeof c.chip === "string") ?? candidates[0] ?? {};
  const applied = [];
  const config = { applied };
  if (typeof chosen.chip === "string" && chosen.chip) {
    config.chip = chosen.chip;
    applied.push("chip");
  }
  if (typeof chosen.probe === "string" && chosen.probe) {
    const parts = chosen.probe.split(":");
    config.probe = parts.length === 3 ? parts[2] : chosen.probe;
    applied.push("probe");
  }
  const wire = protocol(chosen.wireProtocol);
  if (wire) {
    config.protocol = wire;
    applied.push("protocol");
  }
  if (typeof chosen.speed === "number" && chosen.speed > 0) {
    config.speed = chosen.speed;
    applied.push("speed");
  }
  if (typeof chosen.connectUnderReset === "boolean") {
    config.connectUnderReset = chosen.connectUnderReset;
    applied.push("connectUnderReset");
  }
  const cores = chosen.coreConfigs;
  const core = Array.isArray(cores) ? cores[0] : void 0;
  if (core && typeof core.programBinary === "string") {
    config.programBinary = core.programBinary;
    applied.push("programBinary");
  }
  if (core && typeof core.svdFile === "string") {
    config.svdFile = core.svdFile;
    applied.push("svdFile");
  }
  return config;
}
function importConfig(name, text) {
  const isToml = name.toLowerCase().endsWith(".toml");
  return isToml ? fromEmbedToml(text) : fromLaunchJson(text);
}

// src/index.ts
var wasmReady = null;
var elfSymbol2 = elfSymbol;
var elfHasRtt2 = elfHasRtt;
var isNode = !!globalThis.process?.versions?.node;
function ensureWasm() {
  if (!wasmReady) {
    wasmReady = isNode ? (async () => {
      const fsName = "node:fs/promises";
      const { readFile } = await import(
        /* @vite-ignore */
        fsName
      );
      return __wbg_init({ module_or_path: await readFile(new URL("../wasm/probe_web_core_bg.wasm", import.meta.url)) });
    })() : __wbg_init();
  }
  return wasmReady;
}
var prefetched = false;
function prefetchWasm() {
  if (prefetched || isNode || typeof document === "undefined") return;
  prefetched = true;
  for (const url of [
    new URL("../wasm/probe_web_core_bg.wasm", import.meta.url),
    new URL("../worker/probe_web_local_bg.wasm", import.meta.url)
  ]) {
    const link = document.createElement("link");
    link.rel = "prefetch";
    link.as = "fetch";
    link.href = url.href;
    document.head.append(link);
  }
}
function createLocalWorker(opts = {}) {
  const worker = new Worker(new URL("../worker/local-worker.js", import.meta.url), { type: "module" });
  worker.postMessage(`init:${workerLogLevel(opts.log) ?? ""}`);
  return worker;
}
function workerLogLevel(explicit) {
  return explicit ?? (typeof location !== "undefined" ? new URLSearchParams(location.search).get("workerLog") ?? void 0 : void 0);
}
async function toBytes(image) {
  if (image instanceof Promise) return image;
  if (image instanceof Uint8Array) return image;
  if (image instanceof ArrayBuffer) return new Uint8Array(image);
  if (typeof image === "string") {
    const res = await fetch(image);
    if (!res.ok) throw new Error(`fetch ${image}: ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }
  return new Uint8Array(await image.arrayBuffer());
}
function formatOptions(job) {
  const kind = job.format ?? "target";
  const binary_format = kind.charAt(0).toUpperCase() + kind.slice(1);
  return {
    binary_format,
    bin_options: {
      base_address: job.baseAddress === void 0 ? null : BigInt(job.baseAddress),
      skip: job.skip ?? 0
    },
    idf_options: {
      idf_bootloader: null,
      idf_partition_table: null,
      idf_target_app_partition: null,
      idf_flash_mode: null,
      idf_flash_freq: null
    },
    elf_options: { skip_section: [] }
  };
}
function downloadOptions(o = {}) {
  return {
    keep_unwritten_bytes: o.keepUnwrittenBytes ?? false,
    do_chip_erase: o.doChipErase ?? false,
    skip_erase: o.skipErase ?? false,
    verify: o.verify ?? true,
    disable_double_buffering: o.disableDoubleBuffering ?? false,
    preferred_algos: o.preferredAlgos ?? [],
    ram_chunk_size: o.ramChunkSize === void 0 ? null : BigInt(o.ramChunkSize)
  };
}
function rttConfig(c = {}) {
  return {
    channelNumber: c.channelNumber ?? null,
    dataFormat: c.dataFormat ?? "String",
    mode: c.mode ?? null,
    showTimestamps: c.showTimestamps ?? true,
    showLocation: c.showLocation ?? false,
    logFormat: null
  };
}
function crashedError(state, cause) {
  if (!state.reason) return cause;
  const err = new Error(`the probe-rs worker crashed: ${state.reason}`);
  err.kind = "worker-crashed";
  err.cause = cause;
  return err;
}
function guardCrash(raw, state) {
  const wrap = (x) => x && typeof x === "object" && "__wbg_ptr" in x ? guardCrash(x, state) : x;
  return new Proxy(raw, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target);
      if (typeof value !== "function" || prop === "constructor" || prop === "free") return value;
      return (...args) => {
        let result;
        try {
          result = value.apply(target, args);
        } catch (e) {
          throw crashedError(state, e);
        }
        if (result instanceof Promise) {
          return result.then(wrap, (e) => {
            throw crashedError(state, e);
          });
        }
        return wrap(result);
      };
    }
  });
}
var Client = class _Client {
  // Plain fields (no parameter properties): Node runs this file with type stripping only.
  constructor(raw, transport) {
    this.worker = null;
    this.releaseLock = null;
    this.crash = null;
    this.raw = raw;
    this.transport = transport;
  }
  /** Why the local worker died, or `null` while it is alive (always `null` over WebSocket). */
  get crashReason() {
    return this.crash?.reason ?? null;
  }
  /** Close the transport: terminates the worker (releasing the USB device and
   *  the cross-tab lock) or drops the WebSocket. The client is unusable after. */
  close() {
    this.releaseLock?.();
    this.releaseLock = null;
    this.worker?.terminate();
    this.worker = null;
    this.raw.close();
    this.raw.free();
  }
  /**
   * Connect to probe-rs. Loads the wasm module first (once per page).
   *
   * Over WebSocket this opens the connection to `probe-rs serve`. Over WebUSB it starts the
   * worker (or uses `transport.worker`) and watches it, so that if it dies later, calls fail
   * with `kind: 'worker-crashed'` and the reason (also in {@link Client.crashReason}).
   *
   * @example
   * ```ts
   * // probe-rs in this tab, over WebUSB (the probe must already be granted to the page) …
   * const client = await Client.connect({ kind: 'webusb' });
   * // … or a native `probe-rs serve`, from any browser or Node
   * const remote = await Client.connect({ kind: 'websocket', url: 'ws://127.0.0.1:3000', token: 'secret' });
   * ```
   */
  static async connect(transport) {
    await ensureWasm();
    if (transport.kind === "websocket") {
      const raw2 = await ProbeWebClient.connectWebSocket(transport.url, transport.token ?? "");
      return new _Client(raw2, "websocket");
    }
    const worker = transport.worker ?? createLocalWorker();
    const crash = { reason: null };
    worker.addEventListener("message", (ev) => {
      if (typeof ev.data === "string" && ev.data.startsWith("fatal:")) crash.reason ??= ev.data.slice("fatal:".length);
    });
    worker.addEventListener("error", (ev) => {
      crash.reason ??= ev.message || "uncaught error in the worker";
    });
    const raw = await ProbeWebClient.connectWorker(worker);
    const client = new _Client(guardCrash(raw, crash), "webusb");
    client.worker = worker;
    client.crash = crash;
    return client;
  }
  /**
   * RPC endpoint and topic paths the connected server does not implement. The WebUSB worker
   * leaves out a few, such as `core/disassemble`.
   */
  capabilities() {
    return this.raw.capabilities();
  }
  /** Whether the server implements an RPC endpoint path, e.g. `"stack_trace/scopes"`. */
  supports(path) {
    return !this.capabilities().unsupportedEndpoints.includes(path);
  }
  /**
   * The probes probe-rs can see. Over WebUSB that is only the probes already granted to the
   * page; over WebSocket, those connected to the server's machine.
   */
  listProbes() {
    return this.raw.listProbes();
  }
  /** Every chip family probe-rs knows, including any added with {@link Client.loadChipFamily}. */
  listChipFamilies() {
    return this.raw.listChipFamilies();
  }
  /** Details (cores, memory map) of one chip by its probe-rs name. */
  chipInfo(name) {
    return this.raw.chipInfo(name);
  }
  /**
   * Teach probe-rs a chip family from target YAML, for chips it does not ship. The YAML can
   * come from a CMSIS pack via `@probe-web/client/targets`.
   */
  loadChipFamily(yaml) {
    return this.raw.loadChipFamily(yaml);
  }
  /** Enumerate what is behind a probe (DP/AP, ROM tables, IDCODEs) with no chip definition. */
  info(opts, onEvent) {
    const req = {
      probe: opts.probe,
      speed: opts.speedKhz ?? null,
      connect_under_reset: opts.connectUnderReset ?? false,
      dry_run: false,
      target_sel: opts.targetSel ?? null,
      protocol: opts.protocol ?? "Swd",
      scan_chain: opts.scanChain ?? []
    };
    return this.raw.info(req, onEvent);
  }
  /**
   * Attach to a target through a probe and return a {@link Session} for it.
   *
   * On WebUSB this also takes a cross-tab lock on the probe, because Chrome claims the USB
   * interface per tab: a second tab gets `kind: 'probe-in-use-other-tab'` rather than an
   * opaque USB failure. The lock is released by {@link Client.close}.
   */
  async attach(opts) {
    if (this.transport === "webusb" && !this.releaseLock) {
      const release = await acquireProbeLock(`${opts.probe.vendor_id}:${opts.probe.product_id}:${opts.probe.serial_number}`);
      if (!release) {
        const e = new Error("this probe is in use by another tab of this site");
        e.kind = "probe-in-use-other-tab";
        throw e;
      }
      this.releaseLock = release;
    }
    const req = {
      chip: opts.chip ?? null,
      protocol: opts.protocol ?? null,
      probe: opts.probe,
      speed: opts.speedKhz ?? null,
      connect_under_reset: opts.connectUnderReset ?? false,
      dry_run: false,
      allow_erase_all: opts.allowEraseAll ?? false,
      resume_target: false,
      wait_for_probe: null
    };
    const raw = await this.raw.attach(req);
    return new Session(raw, (path) => this.supports(path));
  }
};
var DEBUG_ENDPOINTS = ["core/step", "core/read_registers", "stack_trace/rich", "stack_trace/scopes", "debug_state/load_debug_info"];
async function openSession(opts) {
  const client = await Client.connect(
    opts.transport === "webusb" ? { kind: "webusb", worker: opts.worker } : { kind: "websocket", url: opts.url ?? "ws://127.0.0.1:3000", token: opts.token ?? "" }
  );
  try {
    const probes = await client.listProbes();
    const want = (opts.probe ?? "").toLowerCase();
    const probe = probes.find((p) => `${p.identifier} ${p.serial_number}`.toLowerCase().includes(want));
    if (!probe) {
      const where = opts.transport === "webusb" ? "granted to this page" : "on the server";
      throw Object.assign(new Error(`no probe matching "${opts.probe ?? ""}" ${where} (found: ${probes.map((p) => p.identifier).join(", ") || "none"})`), { kind: "probe-not-found" });
    }
    const session = await client.attach({ probe, chip: opts.chip, protocol: opts.protocol, connectUnderReset: opts.connectUnderReset });
    return { client, session, probe };
  } catch (e) {
    client.close();
    throw e;
  }
}
var Session = class {
  /**
   * Wrap a raw session. Apps get sessions from {@link Client.attach} instead.
   * @internal
   */
  constructor(raw, supports = () => true) {
    this.cancelled = false;
    this.raw = raw;
    this.supports = supports;
  }
  /** The attached chip: its name, cores (index and core type) and memory map. */
  targetMetadata() {
    return this.raw.targetMetadata();
  }
  /**
   * Program an image. Resolves with its BootInfo: pass it to {@link Session.boot}, or to
   * {@link Session.monitor} to start the firmware and watch its output.
   *
   * @example
   * ```ts
   * const bootInfo = await session.flash(
   *   { image: elfBytes, name: 'app.elf', format: 'elf', options: { verify: true } },
   *   (e) => { const op = progressOperation(e); if (op) console.log(op); },
   * );
   * ```
   */
  async flash(job, onProgress) {
    const bytes = await toBytes(job.image);
    const name = job.name ?? (typeof job.image === "string" ? job.image : "image");
    return this.raw.flash(bytes, name, formatOptions(job), downloadOptions(job.options), onProgress);
  }
  /** Compare an image with what is in flash, without writing anything. */
  async verify(job, onProgress) {
    const bytes = await toBytes(job.image);
    const name = job.name ?? (typeof job.image === "string" ? job.image : "image");
    return this.raw.verify(bytes, name, formatOptions(job), onProgress);
  }
  /** Erase the whole chip. */
  eraseAll(onProgress) {
    return this.raw.eraseAll(onProgress);
  }
  /** Start the firmware described by `bootInfo` (from {@link Session.flash}) on `core`. */
  boot(bootInfo, core = 0) {
    return this.raw.boot(bootInfo, core);
  }
  /** Configure RTT before flashing an image that contains a control block, and before `monitor`. */
  createRttClient(opts = {}) {
    let region = opts.scanRegion ?? "Ram";
    if (!opts.scanRegion && opts.elf) {
      const addr = elfSymbol(opts.elf, "_SEGGER_RTT");
      if (addr !== void 0) region = { Exact: addr };
    }
    return this.raw.createRttClient(
      region,
      (opts.channels ?? []).map(rttConfig),
      rttConfig(opts.defaults)
    );
  }
  /** Monitor without RTT from now on (the server stops scanning for a control block). */
  clearRttClient() {
    this.raw.clearRttClient();
  }
  /**
   * Provide the ELF whose defmt table decodes `Defmt` channels. Returns whether the ELF has a
   * defmt table. Call it after {@link Session.createRttClient}.
   */
  setDefmtElf(elf) {
    return this.raw.setDefmtElf(elf);
  }
  /**
   * Run until cancelled or the core halts, delivering RTT and semihosting output as
   * {@link MonitorEvent}s. `mode` is `'attach'` (watch firmware that is already running) or the
   * BootInfo from {@link Session.flash} (start it first). Set up RTT with
   * {@link Session.createRttClient} beforehand; stop with {@link Session.cancel}, which resolves
   * this with `'UserExit'`. The `catch*` options halt (and end the monitor) on reset, hard fault,
   * `svc` or `hlt`.
   *
   * @example
   * ```ts
   * if (elfHasRtt(elf)) await session.createRttClient({ elf });
   * const exit = await session.monitor(bootInfo, (e) => {
   *   if (e.kind === 'text') console.log(e.text);
   *   else if (e.kind === 'semihosting') console.log(e.data);
   * });
   * ```
   */
  async monitor(mode, onEvent, opts = {}) {
    const wireMode = mode === "attach" ? "AttachToRunning" : { Run: mode };
    this.cancelled = false;
    try {
      return await this.raw.monitor(wireMode, opts, onEvent);
    } catch (e) {
      if (this.cancelled && /channel closed|Failed to send/i.test(String(e.message))) return "UserExit";
      throw e;
    }
  }
  /**
   * The tests an `embedded-test` firmware declares.
   *
   * The firmware is asked over semihosting, so it has to be on the chip and at its reset
   * vector: `boot` says how to get it there, exactly as `monitor` takes it. Console output
   * produced while listing arrives on `onEvent`.
   */
  listTests(boot, onEvent = () => {
  }) {
    return this.raw.listTests(boot, onEvent);
  }
  /**
   * Run one of the tests from `listTests`.
   *
   * Each run resets the target and runs that test alone, which is what makes a failure
   * attributable — and why running a suite takes one call per test.
   */
  runTest(test, onEvent = () => {
  }) {
    return this.raw.runTest(test, onEvent);
  }
  /**
   * Write to an RTT down channel while {@link Session.monitor} runs. Strings are sent as UTF-8.
   * Resolves with the number of bytes written, which can be fewer when the buffer is full.
   */
  rttWrite(channel, data, timeoutMs = 1e3) {
    const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
    return this.raw.rttWrite(channel, bytes, timeoutMs);
  }
  /** Stop a running `monitor`. */
  cancel() {
    this.cancelled = true;
    return this.raw.cancel();
  }
  /** Raw access to one core: halt, run, reset, memory and core dumps. */
  core(index = 0) {
    return new Core(this.raw.core(index));
  }
  /**
   * A {@link Debugger} for one core: run control, breakpoints, stepping, stack traces and
   * variables. Works over both transports, except that disassembly needs `probe-rs serve`
   * (see {@link Debugger.canDisassemble}). Throws with `kind: 'unsupported'` when the server
   * lacks the debug endpoints.
   *
   * @example
   * ```ts
   * const dbg = session.debugger();
   * dbg.addEventListener('stopped', (e) => console.log((e as CustomEvent<StoppedDetail>).detail.reason));
   * dbg.start();
   * await dbg.loadDebugInfo(elfBytes, 'app.elf');
   * await dbg.setSourceBreakpoints('src/main.rs', [{ line: 42 }]);
   * await dbg.continue();
   * ```
   */
  debugger(options = {}) {
    const missing = DEBUG_ENDPOINTS.filter((e) => !this.supports(e));
    if (missing.length) {
      throw Object.assign(
        new Error(`debugging is not available on this connection (missing ${missing.join(", ")}); connect to probe-rs serve over WebSocket`),
        { kind: "unsupported", missing }
      );
    }
    return new Debugger(this, options);
  }
};
var Core = class {
  /**
   * Wrap a raw core. Apps get cores from {@link Session.core} instead.
   * @internal
   */
  constructor(raw) {
    this.raw = raw;
  }
  /** Halt the core, waiting up to `timeoutMs`. Resolves with the program counter. */
  halt(timeoutMs = 500) {
    return this.raw.halt(timeoutMs);
  }
  /** Resume the core. */
  run() {
    return this.raw.run();
  }
  /** Whether the core is running, halted (and why), sleeping or locked up. */
  status() {
    return this.raw.status();
  }
  /** Reset the core and let it run. */
  reset() {
    return this.raw.reset();
  }
  /** Reset the core and halt it at the reset vector, waiting up to `timeoutMs`. */
  resetAndHalt(timeoutMs = 500) {
    return this.raw.resetAndHalt(timeoutMs);
  }
  /** Read `count` bytes starting at `address`. */
  readMemory8(address, count) {
    return this.raw.readMemory8(BigInt(address), count);
  }
  /** Read `count` 32-bit words starting at `address` (which must be word aligned). */
  readMemory32(address, count) {
    return this.raw.readMemory32(BigInt(address), count);
  }
  /** Write bytes starting at `address`. */
  writeMemory8(address, data) {
    return this.raw.writeMemory8(BigInt(address), data);
  }
  /** Write 32-bit words starting at `address` (which must be word aligned). */
  writeMemory32(address, data) {
    return this.raw.writeMemory32(BigInt(address), data);
  }
  /**
   * Registers plus the memory in `ranges`, as structured data.
   *
   * Ranges are `[start, end)` pairs. Reading is not free — the memory comes back over the
   * probe — so ask for the regions you care about, typically the stack and any RAM a
   * postmortem needs.
   */
  dumpCore(ranges) {
    return this.raw.dumpCore(ranges.map(([a, b]) => [BigInt(a), BigInt(b)]));
  }
  /**
   * The same snapshot as a coredump *file*, in the encoding native `probe-rs` reads.
   *
   * Pair it with `downloadBytes` from `@probe-web/artifacts` to save it, then open it with
   * the usual tools — a dump taken in a browser is not a dead end.
   */
  dumpCoreFile(ranges) {
    return this.raw.dumpCoreFile(ranges.map(([a, b]) => [BigInt(a), BigInt(b)]));
  }
};
function acquireProbeLock(key) {
  if (typeof navigator === "undefined" || !("locks" in navigator)) return Promise.resolve(() => {
  });
  return new Promise((resolve) => {
    let release;
    const held = new Promise((r) => release = r);
    void navigator.locks.request(`probe-web:${key}`, { ifAvailable: true }, (lock) => {
      if (!lock) {
        resolve(null);
        return;
      }
      resolve(release);
      return held;
    });
  });
}
function progressOperation(e) {
  if (typeof e === "string") return null;
  if ("Started" in e) return e.Started;
  if ("Finished" in e) return e.Finished;
  if ("Failed" in e) return e.Failed;
  if ("Progress" in e) return e.Progress.operation;
  if ("AddProgressBar" in e) return e.AddProgressBar.operation;
  return null;
}
export {
  Client,
  Core,
  Debugger,
  DirectorySourceProvider,
  Session,
  UrlSourceProvider,
  createLocalWorker,
  elfHasRtt2 as elfHasRtt,
  elfSymbol2 as elfSymbol,
  ensureWasm,
  fromEmbedToml,
  fromLaunchJson,
  importConfig,
  matchSourcePath,
  openSession,
  prefetchWasm,
  progressOperation,
  registerTable,
  registerValueToBigInt,
  workerLogLevel
};
