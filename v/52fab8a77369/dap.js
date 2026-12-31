// Whether an MCX C chip is locked, and erasing all of it to open it again. Talks to the MCU-Link by itself, over
// CMSIS-DAP, as probe-rs reaches nothing of a locked chip. What is left open is a second door to the debug port,
// the MDM-AP: reference manual MCX C44X RM, 8.1.2.1 and 9.3. notes/BOARDS.md
import { Told, say } from './lang.js';

const u32 = (n) => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
// Registers, as DAP_Transfer wants them: bit 0: of an AP, bit 1: read, bits 2 and 3: the address
const ABORT = 0x0, POWER = 0x4, SELECT = 0x8, IDR = 0xc, STATUS = 0x0, CONTROL = 0x4;
const MDM = 0x01000000; // the MDM-AP is AP 1
const [READY, SECURED, ERASABLE] = [1 << 1, 1 << 2, 1 << 5]; // of STATUS
const [ERASE, HALT, HOLD] = [1 << 0, 1 << 2, 1 << 4]; // of CONTROL

class Dap {
  #device; #interface; #out; #in;

  /** @param {USBDevice} device one that the browser has allowed */
  async open(device) {
    this.#device = device;
    await device.open();
    if (!device.configuration) await device.selectConfiguration(1);
    for (const { interfaceNumber, alternate: { interfaceClass, interfaceName, endpoints } } of device.configuration.interfaces) {
      const end = (way) => endpoints.find((e) => e.type === 'bulk' && e.direction === way);
      if (interfaceClass !== 0xff || !/CMSIS-DAP/.test(interfaceName ?? '') || !end('out') || !end('in')) continue;
      await device.claimInterface(interfaceNumber);
      [this.#interface, this.#out, this.#in] = [interfaceNumber, end('out'), end('in')];
      return;
    }
    throw new Error('no CMSIS-DAP');
  }

  async close() {
    if (!this.#device?.opened) return;
    if (this.#interface !== undefined) {
      await this.reset(false).catch(() => {}); // never left held
      await this.#send(0x03).catch(() => {}); // DAP_Disconnect
    }
    await this.#device.close().catch(() => {});
  }

  async #send(...bytes) {
    await this.#device.transferOut(this.#out.endpointNumber, new Uint8Array(bytes));
    const { data } = await this.#device.transferIn(this.#in.endpointNumber, this.#in.packetSize);
    if (data.getUint8(0) !== bytes[0]) throw new Error(`answers ${data.getUint8(0)} to ${bytes[0]}`);
    return data;
  }

  async #transfer(request, value = []) {
    const data = await this.#send(0x05, 0, 1, request, ...value);
    if (data.getUint8(1) !== 1 || data.getUint8(2) !== 1) throw new Error(`transfer ${request}: ${data.getUint8(2)}`);
    return request & 2 ? data.getUint32(3, true) : 0;
  }
  readDp(at) { return this.#transfer(at | 2); }
  writeDp(at, value) { return this.#transfer(at, u32(value)); }
  readAp(at) { return this.#transfer(at | 3); }
  writeAp(at, value) { return this.#transfer(at | 1, u32(value)); }

  /** The chip's reset pin: on holds it */
  async reset(on) { await this.#send(0x10, on ? 0 : 0x80, 0x80, ...u32(0)); }

  /** As far as the MDM-AP, with the chip held in reset: a chip with nothing in its flash resets itself all the time */
  async connect() {
    if ((await this.#send(0x02, 1)).getUint8(1) !== 1) throw new Error('no SWD');
    await this.#send(0x11, ...u32(1000000));
    await this.#send(0x04, 0, 100, 0, 0, 0);
    await this.#send(0x13, 0);
    await this.reset(true);
    await pause(20);
    const line = [255, 255, 255, 255, 255, 255, 255];
    await this.#send(0x12, 56, ...line);
    await this.#send(0x12, 16, 0x9e, 0xe7); // from JTAG to SWD
    await this.#send(0x12, 56, ...line);
    await this.#send(0x12, 8, 0);
    await this.readDp(0);
    await this.writeDp(ABORT, 0x1e);
    await this.writeDp(SELECT, 0);
    await this.writeDp(POWER, 0x50000000);
    await until(async () => (await this.readDp(POWER)) >>> 28 === 15, 1000);
    await this.writeDp(SELECT, MDM | 0xf0);
    const id = await this.readAp(IDR);
    if ((id & 0xfff0000) !== 0x1c0000) throw Object.assign(new Error(`no MDM-AP: ${id.toString(16)}`), { other: true });
    await this.writeDp(SELECT, MDM);
    await until(async () => await this.readAp(STATUS) & READY, 1000);
  }
}

async function until(is, ms) {
  for (const end = performance.now() + ms; !await is();) {
    if (performance.now() > end) throw new Error('it takes too long');
    await pause(10);
  }
}

const stateOf = (status) => (!(status & SECURED) ? 'open' : status & ERASABLE ? 'locked' : 'closed');

async function using(device, work) {
  const dap = new Dap();
  try {
    await dap.open(device);
    await dap.connect();
    return await work(dap);
  } finally { await dap.close(); }
}

/**
 * Only looks, but the chip is reset.
 * @returns {Promise<'open' | 'locked' | 'closed'>} locked: eraseAll() opens it; closed: that has been forbidden too
 */
export const lockOf = (device) => using(device, async (dap) => stateOf(await dap.readAp(STATUS)));

/**
 * Erases all of the flash of a locked chip, what the EEPROM library keeps included. A chip that is not locked is left as it is.
 * @returns {Promise<'open' | 'locked' | 'closed'>} what it is after a reset
 */
export const eraseAll = (device) => using(device, async (dap) => {
  const before = stateOf(await dap.readAp(STATUS));
  if (before !== 'locked') return before;
  await dap.writeAp(CONTROL, ERASE | HALT | HOLD);
  // 0.2 s, and up to 1.3 s by the data sheet. The bit goes when it is done
  await until(async () => !(await dap.readAp(CONTROL) & ERASE), 5000);
  await dap.writeAp(CONTROL, 0);
  // What counts is what the chip takes from its flash at the next reset
  await dap.reset(false);
  await pause(50);
  await dap.reset(true);
  await pause(20);
  await until(async () => await dap.readAp(STATUS) & READY, 1000);
  return stateOf(await dap.readAp(STATUS));
});

/** Throws if the .elf would lock the chip. @param {{ address: number, value: number }} open the word that keeps it open */
export function mustStayOpen(parts, { address, value }) {
  const part = parts.find((p) => p.address <= address && address + 4 <= p.address + p.bytes.length);
  const at = address - (part?.address ?? 0);
  if (!part || new DataView(part.bytes.buffer, part.bytes.byteOffset + at, 4).getUint32(0, true) !== value) throw new Told(say('flash.wouldLock'));
}
