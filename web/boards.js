// The boards of the page, and what differs from one to another. A new one also needs its core
// (tools/make_sdk.py --board) and its chip for probe-rs: notes/BOARDS.md
//   menus: those of the core that the board has, of MENUS in cores.js
//   lessons: the first examples that it has the parts for, in their order
//   sensor: the one on it    thermometer: what a temperature sensor is on
//   probe: what the board's MCU-Link calls itself    settings: the chip for probe-rs
//   own: the page's probe-rs does not know the chip by itself
//   die: where the number of the chip is (SYSCON's DIEID, without the revision), looked at before anything is written
//      mask, shift: which part of it, if another
//   open: the word of the flash without which the chip would lock itself: dap.js
//   uart: the LPUART behind Serial, which goes to the MCU-Link: see nudge() in flash.js
//   uartKind: where its registers are and what clocks it, if not as in the others
//   speed: kHz of the wires to the chip; without it, flash.js has one    tries: how often, if it fails
//   facts: what an AI is told of it (ai.js), from the core's PIN_MAPPING_*.md. cpu: if not Cortex-M33; flash, ram: KB for a sketch; adc, pwm: the pins for analogRead()
//     and analogWrite(); adcAfter, spiAfter: [pins, resistors] that have to be changed on the board first; serial1: its RX and TX, if there is one;
//     pwmOne: only one of these at a time; shared: pins that parts of the board are on too
const WITH_THERMOMETER = ['BlinkSerial', 'ButtonLed', 'TemperatureGraph', 'ColorBySerial'];
const WITH_ACCELEROMETER = ['BlinkSerial', 'ButtonLed', 'TiltGraph', 'ColorBySerial'];
export const BOARDS = {
  frdm_mcxa153: { name: 'FRDM-MCXA153', menus: ['opt', 'eeprom'], lessons: WITH_THERMOMETER, sensor: 'thermometer', thermometer: 'Wire1',
    chip: 'MCXA153', uart: 0x4009f000, probe: /MCXA153/i, settings: './mcxa153.yaml',
    facts: { mhz: 96, flash: 112, ram: 24, adc: 'A0-A3', pwm: 'PWM0-PWM5', serial1: 'D0, D1' } },
  // The MCU-Link of some FRDM-MCXA156 does not give the board's name, only "on-board". Others may do the same.
  frdm_mcxa156: { name: 'FRDM-MCXA156', menus: ['opt'], lessons: WITH_THERMOMETER, sensor: 'thermometer', thermometer: 'Wire',
    chip: 'MCXA156', uart: 0x4009f000, probe: /MCXA156|on-board/i, settings: './mcxa156.yaml',
    die: { address: 0x40091ffc, value: 0x59da },
    facts: { mhz: 96, flash: 1008, ram: 120, adc: 'A0-A3', adcAfter: ['A4, A5', 'R75, R76'], pwm: 'PWM0-PWM5, D3, D5, D6, D9', serial1: 'D0, D1', spiAfter: ['D10, D11', 'R59, R60'] } },
  // The chip is not called MCXC444 for probe-rs, see its .yaml. Its number is SIM_SDID: the family C44x with 32 KB of RAM
  frdm_mcxc444: { name: 'FRDM-MCXC444', menus: ['opt'], lessons: WITH_ACCELEROMETER, sensor: 'accelerometer',
    chip: 'C444', uart: 0x40054000, uartKind: { baud: 0, data: 0xc, clock: 48e6 }, probe: /MCXC444/i, settings: './mcxc444.yaml', own: true,
    die: { address: 0x40048024, mask: 0x3ff0000, shift: 16, value: 0x216 }, open: { address: 0x40c, value: 0xffff3bfe }, speed: 4000, tries: 3,
    facts: { cpu: 'Cortex-M0+', mhz: 48, flash: 248, ram: 32, adc: 'A0-A5', pwm: 'D3, D5, D6, D9, D10', pwmOne: 'D5, D6, D9', shared: { green: 'D13', blue: 'D6', SW3: 'D4' } } },
  // While a sketch runs, stopping these chips fails now and then, and goes
  // well the next time; at 4 MHz it did not fail (the core's tools/upload_probe-rs.sh)
  frdm_mcxn236: { name: 'FRDM-MCXN236', menus: ['opt'], lessons: WITH_ACCELEROMETER, sensor: 'accelerometer',
    chip: 'MCXN236', uart: 0x400b4000, probe: /MCXN236/i, settings: './mcxn236.yaml', own: true,
    die: { address: 0x40000ffc, value: 0x59d9 }, speed: 4000, tries: 3,
    facts: { mhz: 150, flash: 960, ram: 224, adc: 'A0, A4, A5', adcAfter: ['A1, A2', 'R25, R67'], pwm: 'PWM0-PWM5, D3, D5, D6, D9', serial1: 'D0, D1' } },
  frdm_mcxn947: { name: 'FRDM-MCXN947', menus: ['opt'], lessons: WITH_THERMOMETER, sensor: 'thermometer', thermometer: 'Wire1',
    chip: 'MCXN947', uart: 0x400b4000, probe: /MCXN947/i, settings: './mcxn947.yaml', own: true,
    die: { address: 0x40000ffc, value: 0x5209 }, speed: 4000, tries: 3,
    facts: { mhz: 150, flash: 1984, ram: 384, adc: 'A2-A5', pwm: 'PWM0-PWM5', serial1: 'MB_RX, MB_TX' } },
};
/** That of a program which does not say, as those from before there were others */
export const USUAL_BOARD = 'frdm_mcxa153';
