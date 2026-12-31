// The serial monitor, over WebSerial
import { say } from './lang.js';

const NXP = 0x1fc9;

export class SerialMonitor {
  #port = null;
  #reader = null;
  #finished = null;
  #onText;
  #onClose;

  constructor({ onText, onClose }) {
    this.#onText = onText;
    this.#onClose = onClose;
  }

  get connected() { return this.#port !== null; }

  /** Call it from a click: the browser may show its list of ports. */
  async open(baudRate) {
    if (!('serial' in navigator)) throw new Error(say('talk.noSerial'));
    const known = (await navigator.serial.getPorts()).filter((p) => p.getInfo().usbVendorId === NXP);
    const port = known.length === 1 ? known[0] : await navigator.serial.requestPort({ filters: [{ usbVendorId: NXP }] });
    await port.open({ baudRate });
    this.#port = port;
    this.#finished = this.#read(port);
  }

  async #read(port) {
    const decoder = new TextDecoder();
    let error = null;
    // A framing error or an overrun ends the stream but not the port: go on with the next one
    while (port.readable && this.#port === port) {
      this.#reader = port.readable.getReader();
      try {
        for (;;) {
          const { value, done } = await this.#reader.read();
          if (done) break;
          this.#onText(decoder.decode(value, { stream: true }));
        }
      } catch (e) {
        error = e;
      } finally {
        this.#reader.releaseLock();
      }
    }
    const lost = this.#port === port; // not closed by close()
    this.#port = null;
    await port.close().catch(() => {});
    this.#onClose(lost ? error : null);
  }

  async send(text) {
    const writer = this.#port.writable.getWriter();
    try {
      await writer.write(new TextEncoder().encode(text));
    } finally {
      writer.releaseLock();
    }
  }

  async close() {
    if (!this.#port) return;
    this.#port = null;
    await this.#reader.cancel().catch(() => {});
    await this.#finished;
  }
}
