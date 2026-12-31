#!/usr/bin/env python3
"""Make web/mcxc444.yaml: the MCXC444 for probe-rs, which does not know it, with the flash program tools/flash_c444.c.

Compiled with the gcc of the installed board package. Before anything is written, the machine code is run, one
instruction at a time, on a flash made up here (tools/check_ftfa.py). Kept in Git, as it changes only with the source.
"""
import base64
import os
import re
import subprocess
import tempfile
from pathlib import Path

import check_ftfa

root = Path(__file__).resolve().parent.parent
for name in ('CPATH', 'LIBRARY_PATH'):
    os.environ.pop(name, None)
gcc = sorted((Path.home() / 'Library/Arduino15/packages/nxp/tools/arm-none-eabi-gcc').glob('*/bin/arm-none-eabi-gcc'))[-1]
ENTRIES = ('Init', 'UnInit', 'EraseSector', 'ProgramPage')
with tempfile.TemporaryDirectory() as folder:
    elf, raw = Path(folder) / 'a.elf', Path(folder) / 'a.bin'
    subprocess.run([gcc, '-mcpu=cortex-m0plus', '-mthumb', '-Os', '-std=c11', '-ffreestanding', '-nostdlib', '-Wall', '-Werror',
                    '-fno-unwind-tables', '-fno-asynchronous-unwind-tables', '-Wno-unused-parameter',
                    '-Wl,-Ttext=0', '-Wl,--build-id=none', '-Wl,-e,Init', '-o', elf, root / 'tools/flash_c444.c'], check=True)
    tool = lambda name, *args: subprocess.run([gcc.with_name(f'arm-none-eabi-{name}'), *args], check=True, capture_output=True, text=True).stdout
    sections = {m[1]: int(m[2]) for m in re.finditer(r'^(\.\w+)\s+(\d+)', tool('size', '-A', elf), re.M)}
    if any(sections.get(s) for s in ('.data', '.bss')):
        raise SystemExit('it has variables: there is no place for them')
    tool('objcopy', '-O', 'binary', elf, raw)
    code = raw.read_bytes()
    at = {m[2]: int(m[1], 16) for m in re.finditer(r'^(\w+) T (\w+)$', tool('nm', elf), re.M)}
code += bytes(-len(code) % 4)
check_ftfa.check(code, {name: at[name] for name in ENTRIES})

out = root / 'web/mcxc444.yaml'
out.write_text(f"""\
# Made by tools/make_ftfa.py from tools/flash_c444.c. The upper three quarters of the RAM are enough for it; the
# lower one, from 0x1fffe000, is another block, and no access may go over the border between them.
# Not called MCX...: probe-rs would connect to it as to an MCXA or MCXN, which fails
name: Kinetis C
manufacturer:
  id: 0x15
  cc: 0x0
variants:
- name: C444
  cores:
  - name: main
    type: armv6m
    core_access_options: !Arm
      ap: !v1 0
  memory_map:
  - !Nvm
    name: PROGRAM_FLASH
    range:
      start: 0x0
      end: 0x40000
    cores:
    - main
    access:
      write: false
      boot: true
  - !Ram
    name: SRAM_U
    range:
      start: 0x20000000
      end: 0x20006000
    cores:
    - main
  flash_algorithms:
  - ftfa_256
flash_algorithms:
- name: ftfa_256
  description: MCXC444 FTFA 256kB Flash
  default: true
  instructions: {base64.b64encode(code).decode()}
  load_address: 0x20000008
  pc_init: {at['Init'] | 1:#x}
  pc_uninit: {at['UnInit'] | 1:#x}
  pc_program_page: {at['ProgramPage'] | 1:#x}
  pc_erase_sector: {at['EraseSector'] | 1:#x}
  data_section_offset: {len(code):#x}
  flash_properties:
    address_range:
      start: 0x0
      end: 0x40000
    page_size: 0x400
    erased_byte_value: 0xff
    program_page_timeout: 3000
    erase_sector_timeout: 3000
    sectors:
    - size: 0x400
      address: 0x0
""")
print(f'{out.relative_to(root)}: {len(code)} bytes of code')
