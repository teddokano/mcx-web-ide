#!/usr/bin/env python3
"""Make web/mcxa153.yaml and web/mcxa156.yaml: the chips for probe-rs, with a flash program that takes 4 KB at a time.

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
from types import SimpleNamespace

root = Path(__file__).resolve().parent.parent
wasm = (root / 'web/probe/worker/probe_web_local_bg.wasm').read_bytes()

PAGE = 0x1000  # what a call takes; a sector is 0x2000 on both
# For each chip: the name and description of its program in probe-rs; where its routine for 128 bytes is
# (address, size, data) -> 0 if it went well; its memory; and the values that probe-rs has beside the program, as
# bincode writes it: load_address, no data_load_address | init, uninit, program, erase, erase all, verify |
# data, range, page, erased value, timeouts, sectors. What is written into the .yaml is from there
CHIPS = {
    'MCXA153': SimpleNamespace(
        name='mcxa15x_128', about='MCXA1XX IAP 128kB Flash', routine=0x24c, flash=0x20000, ram=0x6000,
        init=0x11d, uninit=0x181, erase=0x1d9, data=0x600,
        values='01 fc08000020 00' '01 fb1d01 01 fb8101 fb4d02 fbd901 01 fb8501 01 fba502 00 00'
               'fb0006 00 00 fc00000200 80 ff fb2c01 fbb80b 01 fb0020 00'),
    'MCXA156': SimpleNamespace(
        name='mcxa15x_1024', about='MCXA1XX IAP 1024kB Flash', routine=0x270, flash=0x100000, ram=0x1e000,
        init=0x129, uninit=0x199, erase=0x1f1, data=0x424,
        values='01 fc08000020 00' '01 fb2901 01 fb9901 fb7102 fbf101 01 fb9d01 01 fbfd02 00 00'
               'fb2404 00 00 fc00001000 80 ff fb2c01 fbb80b 01 fb0020 00'),
}

def bl(at, to):
    """The Thumb instruction that calls the routine at `to`"""
    offset = to - (at + 4)
    s, i1, i2 = offset < 0, offset >> 23 & 1, offset >> 22 & 1
    j1, j2 = (not i1) ^ s, (not i2) ^ s
    return struct.pack('<HH', 0xf000 | s << 10 | offset >> 12 & 0x3ff, 0xd000 | j1 << 13 | j2 << 11 | offset >> 1 & 0x7ff)


for variant, chip in CHIPS.items():
    known = b'%s%c%s\x01\xfb' % (chip.name.encode(), len(chip.about), chip.about.encode())
    found = [m.end() for m in re.finditer(re.escape(known), wasm)]
    if len(found) != 1:
        raise SystemExit(f'{chip.name} is there {len(found)} times, not once: has probe-web changed?')
    size, = struct.unpack_from('<H', wasm, found[0])
    program = wasm[found[0] + 2:][:size]
    if not wasm.startswith(bytes.fromhex(chip.values), found[0] + 2 + size):
        raise SystemExit(f'the values of {chip.name} are not the ones known: has probe-web changed?')

    entry = size + 0xff & ~0xff  # a little after the program, whose data is at its end
    code = struct.pack('<4H', 0xb5f8, 0x4604, 0x460d, 0x4616)  # push {r3-r7, lr}; mov r4, r0; mov r5, r1; mov r6, r2
    loop = struct.pack('<3H', 0x4620, 0x2180, 0x4632)  # next: mov r0, r4; movs r1, #128; mov r2, r6
    code += loop + bl(entry + len(code + loop), chip.routine)
    code += struct.pack('<5H', 0xb918,  # cbnz r0, end
                        0x3480, 0x3680, 0x3d80, 0xd8f5)  # adds r4, #128; adds r6, #128; subs r5, #128; bhi next
    code += struct.pack('<H', 0xbdf8)  # end: pop {r3-r7, pc}
    instructions = program.ljust(entry, b'\0') + code
    instructions += bytes(-len(instructions) % 4)  # it is written as words

    out = root / f'web/{variant.lower()}.yaml'
    out.write_text(f"""\
# Made by tools/make_flash_algo.py from probe-rs (MIT or Apache-2.0), which has the flash program from NXP's
# CMSIS pack. It takes the place of probe-rs's own MCXA family, and writes {PAGE} bytes a call instead of 128
name: MCXA
manufacturer:
  id: 0x15
  cc: 0x0
variants:
- name: {variant}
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
      end: {chip.flash:#x}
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
      end: {0x20000000 + chip.ram:#x}
    cores:
    - main
  flash_algorithms:
  - {chip.name}
flash_algorithms:
- name: {chip.name}
  description: {chip.about}, {PAGE} bytes a call
  default: true
  instructions: {base64.b64encode(instructions).decode()}
  load_address: 0x20000008
  pc_init: {chip.init:#x}
  pc_uninit: {chip.uninit:#x}
  pc_program_page: {entry | 1:#x}
  pc_erase_sector: {chip.erase:#x}
  data_section_offset: {chip.data:#x}
  flash_properties:
    address_range:
      start: 0x0
      end: {chip.flash:#x}
    page_size: {PAGE:#x}
    erased_byte_value: 0xff
    program_page_timeout: 3000
    erase_sector_timeout: 3000
    sectors:
    - size: 0x2000
      address: 0x0
""")
    print(f'{out.relative_to(root)}: {len(instructions)} bytes of code, the entry at {entry:#x}')
