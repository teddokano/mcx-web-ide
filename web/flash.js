// Writes a sketch to the board over WebUSB, with probe-rs compiled to WebAssembly (probe-web).
import { Told, say } from './lang.js';

const NXP = 0x1fc9;
const CHIP = 'MCXA153';
const BOARD = /MCXA153/i;

const isMcuLink = (d) => d.vendorId === NXP;

/**
 * The board to write to: the one allowed before, else the one chosen in the browser's list.
 * Call it from a click; the browser shows its list only then.
 */
export async function chooseBoard({ again = false } = {}) {
  if (!('usb' in navigator)) throw new Told(say('flash.noUsb'));
  const known = again ? [] : (await navigator.usb.getDevices()).filter((d) => isMcuLink(d) && BOARD.test(d.productName ?? ''));
  const device = known.length === 1 ? known[0] : await navigator.usb.requestDevice({ filters: [{ vendorId: NXP }] });
  // An MCU-Link gives its board's name. Another FRDM board has another chip, and this is no sketch for it
  if (!BOARD.test(device.productName ?? ''))
    throw new Told(say('flash.otherBoard', { board: 'FRDM-MCXA153', name: device.productName || say('flash.nameless') }));
  return device;
}

/** Whether a board that was allowed before is plugged in: the browser does not tell of others */
export async function boardIsHere() {
  return 'usb' in navigator && (await navigator.usb.getDevices()).some((d) => isMcuLink(d) && BOARD.test(d.productName ?? ''));
}

// kHz of the wires between the MCU-Link and the chip. probe-rs takes 1 MHz if it is not told; reading the
// flash went well up to 20 MHz, and above 8 MHz little is gained
const SPEED = 8000;
let careful = false; // after a failure: 1 MHz, and all as probe-rs does it by itself

/** Has probe-rs write 4 KB at a time instead of 128 bytes: see tools/make_flash_algo.py */
async function writeInLargePieces(client) {
  const response = await fetch(new URL('./mcxa153.yaml', import.meta.url));
  if (!response.ok) throw new Told(say('flash.noSettings'));
  await client.loadChipFamily(await response.text());
}

/** What the .elf puts into the flash, and where */
function flashParts(elf) {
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
      if (got.length !== want.length || want.some((byte, i) => byte !== got[i]))
        throw new Told(say('flash.different'));
      at += want.length;
      done += want.length;
      onProgress(done, total);
    }
  }
}

/**
 * Writes the .elf, checks it, and starts it.
 * @param {{ elf: Uint8Array, serial: string, onProgress?: (operation: string, done: number, total: number | null) => void }} job
 * @returns {Promise<{ connect: number, erase: number, program: number, verify: number }>} the seconds each has taken
 */
export async function writeSketch({ elf, serial, onProgress }) {
  const times = { connect: 0, erase: 0, program: 0, verify: 0 };
  let since = performance.now();
  const passed = () => (performance.now() - since) / 1000;
  let attaching = false;
  const { Client } = await import('./probe/wasm/index.js');
  const client = await Client.connect({ kind: 'webusb' });
  try {
    const probes = await client.listProbes();
    const probe = probes.find((p) => p.serial_number === serial);
    if (!probe) throw new Told(say('flash.notFound'));
    attaching = true;
    if (!careful) await writeInLargePieces(client);
    const session = await client.attach({ probe, chip: CHIP, protocol: 'Swd', speedKhz: careful ? 1000 : SPEED });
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
