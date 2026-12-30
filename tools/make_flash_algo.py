#!/usr/bin/env python3
"""Make web/mcxa153.yaml: the MCXA153 for probe-rs, with a flash program that takes 4 KB at a time.

To write, probe-rs puts a small program into the chip's RAM and calls it for each page. The one it has for
the MCXA153 writes 128 bytes a call, and each call takes several exchanges over USB: 4.7 s for 40 KB from
a browser. This takes that same program out of the probe-rs that the page uses (web/probe/, made by
make_probe.py) and adds an entry that calls its writing routine for each 128 bytes of what it is given.
Nothing that touches the flash is new. Kept in Git, as it changes only with probe-web.
"""
import base64
import re
import struct
from pathlib import Path

root = Path(__file__).resolve().parent.parent
wasm = (root / 'web/probe/worker/probe_web_local_bg.wasm').read_bytes()

PAGE = 0x1000  # what a call takes; a sector is 0x2000
PROGRAM_PAGE = 0x24c  # in the program: the routine for 128 bytes. (address, size, data) -> 0 if it went well
VALUES = (  # what probe-rs has beside the program, as bincode writes it: the values below are from here
    '01 fc08000020 00'  # load_address, no data_load_address
    '01 fb1d01 01 fb8101 fb4d02 fbd901 01 fb8501 01 fba502 00 00'  # init, uninit, program, erase, erase all, verify
    'fb0006 00 00 fc00000200 80 ff fb2c01 fbb80b 01 fb0020 00')  # data, range, page, erased value, timeouts, sectors

found = [m.end() for m in re.finditer(re.escape(b'mcxa15x_128\x17MCXA1XX IAP 128kB Flash\x01\xfb'), wasm)]
if len(found) != 1:
    raise SystemExit(f'the flash program is there {len(found)} times, not once: has probe-web changed?')
size, = struct.unpack_from('<H', wasm, found[0])
program = wasm[found[0] + 2:][:size]
if not wasm.startswith(bytes.fromhex(VALUES), found[0] + 2 + size):
    raise SystemExit('the values of the flash program are not the ones known: has probe-web changed?')


def bl(at, to):
    """The Thumb instruction that calls the routine at `to`"""
    offset = to - (at + 4)
    s, i1, i2 = offset < 0, offset >> 23 & 1, offset >> 22 & 1
    j1, j2 = (not i1) ^ s, (not i2) ^ s
    return struct.pack('<HH', 0xf000 | s << 10 | offset >> 12 & 0x3ff, 0xd000 | j1 << 13 | j2 << 11 | offset >> 1 & 0x7ff)


entry = size + 0xff & ~0xff  # a little after the program, whose data is at its end
code = struct.pack('<4H', 0xb5f8, 0x4604, 0x460d, 0x4616)  # push {r3-r7, lr}; mov r4, r0; mov r5, r1; mov r6, r2
loop = struct.pack('<3H', 0x4620, 0x2180, 0x4632)  # next: mov r0, r4; movs r1, #128; mov r2, r6
code += loop + bl(entry + len(code + loop), PROGRAM_PAGE)
code += struct.pack('<5H', 0xb918,  # cbnz r0, end
                    0x3480, 0x3680, 0x3d80, 0xd8f5)  # adds r4, #128; adds r6, #128; subs r5, #128; bhi next
code += struct.pack('<H', 0xbdf8)  # end: pop {r3-r7, pc}
instructions = program.ljust(entry, b'\0') + code
instructions += bytes(-len(instructions) % 4)  # it is written as words

(root / 'web/mcxa153.yaml').write_text(f"""\
# Made by tools/make_flash_algo.py from probe-rs (MIT or Apache-2.0), which has the flash program from NXP's
# CMSIS pack. It takes the place of probe-rs's own MCXA family, and writes {PAGE} bytes a call instead of 128
name: MCXA
manufacturer:
  id: 0x15
  cc: 0x0
variants:
- name: MCXA153
  cores:
  - name: main
    type: armv8m
    core_access_options: !Arm
      ap: !v1 0
  memory_map:
  - !Nvm
    name: PROGRAM_FLASH
    range:
      start: 0x0
      end: 0x20000
    cores:
    - main
    access:
      write: false
      boot: true
  - !Generic
    name: BootROM
    range:
      start: 0x3000000
      end: 0x3002000
    cores:
    - main
    access:
      write: false
  - !Ram
    name: SRAMX0
    range:
      start: 0x4000000
      end: 0x4002000
    cores:
    - main
  - !Ram
    name: SRAMX1
    range:
      start: 0x4002000
      end: 0x4003000
    cores:
    - main
  - !Ram
    name: SRAM
    range:
      start: 0x20000000
      end: 0x20006000
    cores:
    - main
  flash_algorithms:
  - mcxa15x_128
flash_algorithms:
- name: mcxa15x_128
  description: MCXA1XX IAP 128kB Flash, {PAGE} bytes a call
  default: true
  instructions: {base64.b64encode(instructions).decode()}
  load_address: 0x20000008
  pc_init: 0x11d
  pc_uninit: 0x181
  pc_program_page: {entry | 1:#x}
  pc_erase_sector: 0x1d9
  data_section_offset: 0x600
  flash_properties:
    address_range:
      start: 0x0
      end: 0x20000
    page_size: {PAGE:#x}
    erased_byte_value: 0xff
    program_page_timeout: 3000
    erase_sector_timeout: 3000
    sectors:
    - size: 0x2000
      address: 0x0
""")
print(f'web/mcxa153.yaml: {len(instructions)} bytes of code, the entry at {entry:#x}')
