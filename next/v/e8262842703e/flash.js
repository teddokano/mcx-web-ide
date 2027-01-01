// Writes a sketch to the board over WebUSB, with probe-rs compiled to WebAssembly (probe-web).
import { BOARDS, USUAL_BOARD } from './boards.js';
import { awake, pause } from './clock.js';
import { lockOf, mustStayOpen } from './dap.js';
import { Told, say } from './lang.js';

const NXP = 0x1fc9;
const USUAL = BOARDS[USUAL_BOARD];

const isMcuLink = (d) => d.vendorId === NXP;
const isOf = (board, d) => board.probe.test(d.productName ?? '');

/** @param {(other: object) => boolean} is whether it is that one */
function notThis(board, name, is, serial = null) {
  const id = Object.keys(BOARDS).find((other) => is(BOARDS[other]));
  return Object.assign(new Told(say('flash.otherBoard', { board: board.name, name })), { board: id, serial });
}
/** The board that has been chosen in place of the program's, if that is why it failed and it is known: as in boards.js */
export const boardIn = (error) => error.board ?? null;

/**
 * The board to write to: the one allowed before, else the one chosen in the browser's list.
 * Call it from a click; the browser shows its list only then. serial: which one, when there are several of them
 */
export async function chooseBoard({ again = false, board = USUAL, serial = null } = {}) {
  if (!('usb' in navigator)) throw new Told(say('flash.noUsb'));
  const known = again ? [] : (await navigator.usb.getDevices()).filter((d) => isMcuLink(d) && isOf(board, d));
  const device = known.find((d) => d.serialNumber === serial) ?? (known.length === 1 ? known[0] : null) ?? await navigator.usb.requestDevice({ filters: [{ vendorId: NXP }] });
  // An MCU-Link gives its board's name. Another FRDM board has another chip, and this is no sketch for it
  if (!isOf(board, device)) throw notThis(board, device.productName || say('flash.nameless'), (other) => isOf(other, device), device.serialNumber);
  return device;
}

/** Whether a board that was allowed before is plugged in: the browser does not tell of others */
export async function boardIsHere(board = USUAL) {
  return 'usb' in navigator && (await navigator.usb.getDevices()).some((d) => isMcuLink(d) && isOf(board, d));
}

/** @returns {string | null} as in boards.js */
export const boardOfDevice = (device) => (isMcuLink(device) && Object.keys(BOARDS).find((id) => isOf(BOARDS[id], device))) || null;

/** @returns {Promise<{ board: string, serial: string }[]>} those that are plugged in, of the ones allowed before; board: as in boards.js */
export async function boardsHere() {
  const devices = 'usb' in navigator ? await navigator.usb.getDevices() : [];
  return devices.map((d) => ({ board: boardOfDevice(d), serial: d.serialNumber ?? '', product: d.productName ?? '' })).filter(({ board }) => board);
}

// kHz of the wires between the MCU-Link and the chip. probe-rs takes 1 MHz if it is not told; reading the
// flash went well up to 20 MHz, and above 8 MHz little is gained
const SPEED = 8000;
let careful = false; // after a failure: 1 MHz, and all as probe-rs does it by itself

/** The A153 and A156: has probe-rs write 4 KB at a time instead of 128 bytes, see tools/make_flash_algo.py */
async function describeChip(client, board) {
  const response = await fetch(new URL(board.settings, import.meta.url));
  if (!response.ok) throw new Told(say('flash.noSettings'));
  await client.loadChipFamily(await response.text());
}

/** What the .elf puts into the flash, and where */
export function flashParts(elf) {
  const view = new DataView(elf.buffer, elf.byteOffset, elf.byteLength);
  const u32 = (at) => view.getUint32(at, true);
  const parts = [];
  for (let i = 0; i < view.getUint16(44, true); i++) {
    const at = u32(28) + i * view.getUint16(42, true);
    const [type, offset, , address, size] = [0, 4, 8, 12, 16].map((o) => u32(at + o));
    if (type === 1 && size > 0) parts.push({ address, bytes: elf.subarray(offset, offset + size) });
  }
  return parts;
}

/**
 * Reads back what has been written and compares every byte. probe-rs can check too, but it sends all of it
 * to the board once more, 128 bytes at a time with several exchanges for each
 */
async function check(session, elf, onProgress) {
  const core = session.core(0);
  const parts = flashParts(elf);
  const total = parts.reduce((n, { bytes }) => n + bytes.length, 0);
  if (!total) throw new Told(say('flash.nothing'));
  let done = 0;
  onProgress(done, total);
  for (const { address, bytes } of parts) {
    for (let at = 0; at < bytes.length;) {
      const from = (address + at) & ~3; // it reads whole words
      const skip = address + at - from;
      const want = bytes.subarray(at, at + 4096 - skip);
      const words = await core.readMemory32(from, Math.ceil((skip + want.length) / 4));
      const got = new Uint8Array(words.buffer, words.byteOffset, words.byteLength).subarray(skip, skip + want.length);
      const wrong = got.length !== want.length ? 0 : want.findIndex((byte, i) => byte !== got[i]);
      if (wrong >= 0) {
        // Where, and whether it is still so when read again: for the console and web/trial.html
        const place = address + at + wrong;
        const [again] = await core.readMemory32(place & ~3, 1).catch(() => []);
        const hex = (n) => `0x${n?.toString(16)}`;
        throw Object.assign(new Told(say('flash.different')), { detail: `at ${hex(place)}: ${hex(want[wrong])} written, ${hex(got[wrong])} read, ${hex(again >>> 8 * (place & 3) & 0xff)} read again` });
      }
      at += want.length;
      done += want.length;
      onProgress(done, total);
    }
  }
}

/**
 * Writes the .elf, checks it, and starts it.
 * @param {{ elf: Uint8Array, serial: string, board?: object, onProgress?: (operation: string, done: number, total: number | null) => void, onRetry?: (error: Error) => void }} job
 * @returns {Promise<{ connect: number, erase: number, program: number, verify: number }>} the seconds each has taken.
 *   If it fails as the chip is locked, the error has { locked: true }: eraseAll() of dap.js opens it
 */
export const writeSketch = (job) => awake(() => write(job));
async function write(job) {
  for (let left = job.board?.tries ?? 1; ; left--) {
    try {
      return await writeOnce(job);
    } catch (error) {
      if (job.board?.open && !(error instanceof Told)) await lookAtLock(job.serial);
      if (left <= 1) throw error;
      console.warn('once more, as writing failed:', error);
      job.onRetry?.(error);
      await pause(300);
    }
  }
}

/** The MCU-Link with this serial number, of those allowed */
export const deviceWith = async (serial) => (await navigator.usb.getDevices()).find((d) => isMcuLink(d) && d.serialNumber === serial);

/** Throws if the chip is locked, as after a cable that was pulled out in the middle of writing */
async function lookAtLock(serial) {
  const state = await deviceWith(serial).then(lockOf).catch((error) => { console.warn('the lock:', error); return null; });
  if (state === 'locked') throw Object.assign(new Told(say('flash.locked')), { locked: true });
  if (state === 'closed') throw new Told(say('flash.closed'));
}

export const connect = async () => (await import('../../../parts/29dd265e0721-probe/wasm/index.js')).Client.connect({ kind: 'webusb' });

/** @returns the session, with the chip that is meant */
export async function attach(client, serial, board, onFound = () => {}) {
  const probes = await client.listProbes();
  const probe = probes.find((p) => p.serial_number === serial);
  if (!probe) throw new Told(say('flash.notFound'));
  onFound();
  if (!careful || board.own) await describeChip(client, board);
  const session = await client.attach({ probe, chip: board.chip, protocol: 'Swd', speedKhz: board.speed ?? (careful ? 1000 : SPEED) });
  if (board.die) {
    const [id] = await session.core(0).readMemory32(board.die.address, 1);
    const is = ({ value, mask = 0xfffff00, shift = 8 }) => (id & mask) >>> shift === value;
    if (!is(board.die)) {
      const same = (other) => other.die?.address === board.die.address && is(other.die);
      throw notThis(board, Object.values(BOARDS).find(same)?.name ?? `0x${id.toString(16)}`, same);
    }
  }
  return session;
}

const RATES = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600];
/**
 * Has the board send a few characters 0 from its serial port, whatever sketch runs on it: so the port that they
 * come from can be told from those of other boards. The sketch goes on, and nothing of it is changed.
 * @param {{ board: object, serial: string, listen: (rate: number) => Promise<boolean> }} job listen: called before, with the
 *   speed that the sketch has set; false: there is nothing to listen on
 * @returns {Promise<boolean>} false: they have not been sent, as the sketch does not use its serial port
 */
export const nudge = (job) => awake(() => send(job));
async function send({ board, serial, listen }) {
  const { baud: at = 0x10, data = 0x1c, clock = 12e6 } = board.uartKind ?? {};
  for (let left = board.tries ?? 1; ; left--) {
    const client = await connect();
    try {
      const core = (await attach(client, serial, board)).core(0);
      // After the cable has been put in, the sketch may take a moment. Without a clock the registers cannot be read
      for (const until = performance.now() + 1500; ;) {
        const [baud, , control] = await core.readMemory32(board.uart + at, 3).catch(() => [0, 0, 0]);
        if (control & 1 << 19 && baud & 0x1fff) { // the transmitter is on
          const rate = clock / (((baud >>> 24 & 31) + 1) * (baud & 0x1fff)); // as the core sets it
          if (!await listen(RATES.find((r) => Math.abs(rate / r - 1) < 0.03) ?? Math.round(rate))) return false;
          for (let i = 0; i < 4; i++) {
            await core.writeMemory32(board.uart + data, new Uint32Array(1));
            await pause(20); // it has room for one, at the least
          }
          return true;
        }
        if (performance.now() > until) return false;
        await pause(200);
      }
    } catch (error) {
      if (left <= 1 || error instanceof Told) throw error;
    } finally {
      client.close();
    }
  }
}

/** Has the program that is on the board begin anew */
export const restart = (job, before = () => {}) => awake(() => reset(job, before));
async function reset({ board, serial }, before) {
  for (let left = board.tries ?? 1; ; left--) {
    const client = await connect();
    try {
      const core = (await attach(client, serial, board)).core(0);
      // core.reset() alone leaves it stopped (seen on the A153)
      await core.resetAndHalt(1000);
      before();
      await core.run();
      const [state] = await core.readMemory32(0xe000edf0, 1); // DHCSR
      if (state & 1 << 17) throw new Error('the chip has stayed stopped');
      return;
    } catch (error) {
      if (left <= 1 || error instanceof Told) throw error;
    } finally {
      client.close();
    }
  }
}

async function writeOnce({ elf, serial, board = USUAL, onProgress }) {
  const times = { connect: 0, erase: 0, program: 0, verify: 0 };
  let since = performance.now();
  const passed = () => (performance.now() - since) / 1000;
  let attaching = false;
  if (board.open) mustStayOpen(flashParts(elf), board.open);
  const client = await connect();
  try {
    const session = await attach(client, serial, board, () => { attaching = true; });
    times.connect = passed();
    since = performance.now();
    const bars = new Map();
    const boot = await session.flash(
      // Erases only the sectors the sketch takes, so what the EEPROM library has stored stays
      { image: elf, name: 'sketch.elf', format: 'elf', options: { verify: false, doChipErase: false } },
      (event) => {
        if (event.AddProgressBar) {
          const { operation, total } = event.AddProgressBar;
          bars.set(operation, { done: 0, total: total === null ? null : Number(total) });
        } else if (event.Progress) {
          const bar = bars.get(event.Progress.operation);
          if (!bar) return;
          bar.done += Number(event.Progress.size);
          if (event.Progress.operation === 'Erase') times.erase = passed();
          onProgress?.(event.Progress.operation, bar.done, bar.total);
        }
      });
    times.program = passed() - times.erase;
    since = performance.now();
    await check(session, elf, (done, total) => onProgress?.('Verify', done, total));
    times.verify = passed();
    // flash() leaves the board stopped: start the sketch
    await session.boot(boot);
    return times;
  } catch (error) {
    if (attaching) careful = true; // for the next try
    throw error;
  } finally {
    client.close(); // so that other programs can use the board
  }
}
