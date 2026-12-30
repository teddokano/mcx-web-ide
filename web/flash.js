// Writes a sketch to the board over WebUSB, with probe-rs compiled to WebAssembly (probe-web).
const NXP = 0x1fc9;
const CHIP = 'MCXA153';
const BOARD = /MCXA153/i;

const isMcuLink = (d) => d.vendorId === NXP;

/**
 * The board to write to: the one allowed before, else the one chosen in the browser's list.
 * Call it from a click; the browser shows its list only then.
 */
export async function chooseBoard({ again = false } = {}) {
  if (!('usb' in navigator)) throw new Error('このブラウザーはWebUSBに対応していません。PCのChromeかEdgeで開いてください。');
  const known = again ? [] : (await navigator.usb.getDevices()).filter((d) => isMcuLink(d) && BOARD.test(d.productName ?? ''));
  const device = known.length === 1 ? known[0] : await navigator.usb.requestDevice({ filters: [{ vendorId: NXP }] });
  // An MCU-Link gives its board's name. Another FRDM board has another chip, and this is no sketch for it
  if (!BOARD.test(device.productName ?? ''))
    throw new Error(`FRDM-MCXA153ではありません: ${device.productName || '名前のない機器'}。書き込みを中止しました。`);
  return device;
}

/** Whether a board that was allowed before is plugged in: the browser does not tell of others */
export async function boardIsHere() {
  return 'usb' in navigator && (await navigator.usb.getDevices()).some((d) => isMcuLink(d) && BOARD.test(d.productName ?? ''));
}

/**
 * Writes the .elf, checks it, and starts it.
 * @param {{ elf: Uint8Array, serial: string, onProgress?: (operation: string, done: number, total: number | null) => void }} job
 */
export async function writeSketch({ elf, serial, onProgress }) {
  const { Client } = await import('./probe/wasm/index.js');
  const client = await Client.connect({ kind: 'webusb' });
  try {
    const probes = await client.listProbes();
    const probe = probes.find((p) => p.serial_number === serial);
    if (!probe) throw new Error('ボードが見つかりません。USBケーブルを挿し直してください。');
    const session = await client.attach({ probe, chip: CHIP, protocol: 'Swd' });
    const bars = new Map();
    const boot = await session.flash(
      // Erases only the sectors the sketch takes, so what the EEPROM library has stored stays
      { image: elf, name: 'sketch.elf', format: 'elf', options: { verify: true, doChipErase: false } },
      (event) => {
        if (event.AddProgressBar) {
          const { operation, total } = event.AddProgressBar;
          bars.set(operation, { done: 0, total: total === null ? null : Number(total) });
        } else if (event.Progress) {
          const bar = bars.get(event.Progress.operation);
          if (!bar) return;
          bar.done += Number(event.Progress.size);
          onProgress?.(event.Progress.operation, bar.done, bar.total);
        }
      });
    // flash() leaves the board stopped: start the sketch
    await session.boot(boot);
  } finally {
    client.close(); // so that other programs can use the board
  }
}
