// The boards of the page, and what differs from one to another. A new one also needs its core
// (tools/make_sdk.py --board) and its chip for probe-rs: notes/BOARDS.md
//   menus: those of the core that the board has, of MENUS in cores.js
//   lessons: the first examples that it has the parts for, in their order
//   sensor: the one on it    thermometer: what a temperature sensor is on
//   probe: what the board's MCU-Link calls itself    settings: the chip for probe-rs
//   own: the page's probe-rs does not know the chip by itself
//   die: where the number of the chip is (SYSCON's DIEID, without the revision), looked at before anything is written
//   uart: the LPUART behind Serial, which goes to the MCU-Link: see nudge() in flash.js
//   speed: kHz of the wires to the chip; without it, flash.js has one    tries: how often, if it fails
const WITH_THERMOMETER = ['BlinkSerial', 'ButtonLed', 'TemperatureGraph', 'ColorBySerial'];
export const BOARDS = {
  frdm_mcxa153: { name: 'FRDM-MCXA153', menus: ['opt', 'eeprom'], lessons: WITH_THERMOMETER, sensor: 'thermometer', thermometer: 'Wire1',
    chip: 'MCXA153', uart: 0x4009f000, probe: /MCXA153/i, settings: './mcxa153.yaml' },
  // The MCU-Link of some FRDM-MCXA156 does not give the board's name, only "on-board". Others may do the same.
  frdm_mcxa156: { name: 'FRDM-MCXA156', menus: ['opt'], lessons: WITH_THERMOMETER, sensor: 'thermometer', thermometer: 'Wire',
    chip: 'MCXA156', uart: 0x4009f000, probe: /MCXA156|on-board/i, settings: './mcxa156.yaml',
    die: { address: 0x40091ffc, value: 0x59da } },
  // While a sketch runs, stopping these chips fails now and then, and goes
  // well the next time; at 4 MHz it did not fail (the core's tools/upload_probe-rs.sh)
  frdm_mcxn236: { name: 'FRDM-MCXN236', menus: ['opt'], lessons: ['BlinkSerial', 'ButtonLed', 'TiltGraph', 'ColorBySerial'], sensor: 'accelerometer',
    chip: 'MCXN236', uart: 0x400b4000, probe: /MCXN236/i, settings: './mcxn236.yaml', own: true,
    die: { address: 0x40000ffc, value: 0x59d9 }, speed: 4000, tries: 3 },
  frdm_mcxn947: { name: 'FRDM-MCXN947', menus: ['opt'], lessons: WITH_THERMOMETER, sensor: 'thermometer', thermometer: 'Wire1',
    chip: 'MCXN947', uart: 0x400b4000, probe: /MCXN947/i, settings: './mcxn947.yaml', own: true,
    die: { address: 0x40000ffc, value: 0x5209 }, speed: 4000, tries: 3 },
};
/** That of a program which does not say, as those from before there were others */
export const USUAL_BOARD = 'frdm_mcxa153';
