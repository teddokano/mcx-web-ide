#!/usr/bin/env python3
"""Compare the browser's .elf (build/out/) with gcc's (build/ref/<core version>/).

Sections, vector table (by symbol, since the addresses differ), the table that startup copies
.data and clears .bss from, the CPU attributes, and the .bin the page makes against objcopy's.
"""
import argparse
import re
import struct
import subprocess
import tempfile
from pathlib import Path

root = Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser()
ap.add_argument('--core', default='1.0.2')
ap.add_argument('--options', default='', help='of the build, when not the default: os-on, o2-off, os-off')
ap.add_argument('--name', default='BlinkSerial')
ap.add_argument('--gcc', type=Path,
                default=Path.home() / 'Library/Arduino15/packages/nxp/tools/arm-none-eabi-gcc/14.2.1-1.1')
opt = ap.parse_args()


def tool(name, *args):
    return subprocess.run([opt.gcc / f'bin/arm-none-eabi-{name}', *args], check=True, text=True,
                          capture_output=True).stdout


def load(elf):
    e = {'elf': elf, 'sections': {}, 'symbols': {}}
    for m in re.finditer(r'^(\.\S+)\s+(\d+)\s+(\d+)', tool('size', '-A', elf), re.M):
        if not m[1].startswith('.debug'):
            e['sections'][m[1]] = (int(m[2]), int(m[3]))
    e['at'], e['undefined'] = {}, set()
    for line in tool('nm', '-C', elf).splitlines():
        addr, kind, name = line[:8].strip(), line[9], line[11:]
        if not addr:
            e['undefined'].add(f'{kind} {name}')
        elif not name.startswith('$'):
            e['symbols'].setdefault(name, int(addr, 16))
            e['at'].setdefault(int(addr, 16), []).append(name)
    with tempfile.NamedTemporaryFile() as f:
        tool('objcopy', '-O', 'binary', elf, f.name)
        e['bin'] = Path(f.name).read_bytes()
    e['attributes'] = [l.strip() for l in tool('readelf', '-A', elf).splitlines() if 'Tag_' in l]
    return e


gcc = load(root / f'build/ref/{opt.core}' / opt.options / f'{opt.name}.ino.elf')
web = load(root / f'build/out/{opt.name}.ino.elf')
bad = 0


def check(what, ok, detail=''):
    global bad
    bad += not ok
    print(('same  ' if ok else 'DIFFER'), what, detail)


print(f'{"section":18}{"gcc":>8}{"browser":>9}{"diff":>7}   address')
for s in dict.fromkeys([*gcc['sections'], *web['sections']]):
    (a, x), (b, y) = gcc['sections'].get(s, (0, None)), web['sections'].get(s, (0, None))
    if a or b:
        print(f'{s:18}{a:>8}{b:>9}{b - a:>+7}   ' + (f'{x:#x}' if x == y else f'{x} / {y}'))
print(f'{".bin":18}{len(gcc["bin"]):>8}{len(web["bin"]):>9}{len(web["bin"]) - len(gcc["bin"]):>+7}')

# The vector table ends where the linker script's section table starts
end = gcc['symbols']['__section_table_start']
check('size of the vector table', end == web['symbols']['__section_table_start'], f'{end // 4} words')


def vectors(e):
    for w in struct.unpack_from(f'<{end // 4}I', e['bin']):
        names = e['at'].get(w & ~1 if w & 1 else w, [])
        # Several names may share an address; which one nm lists first means nothing
        yield (w & 1, frozenset(names)) if names and w < 0x20000000 else (w,)


pairs = list(zip(vectors(gcc), vectors(web)))
wrong = [i for i, (a, b) in enumerate(pairs) if a != b and not (len(a) == len(b) == 2 and a[0] == b[0] and a[1] & b[1])]
check('vector table, by symbol', not wrong, f'words {wrong}: {[pairs[i] for i in wrong[:6]]}' if wrong else '')
for i in range(2):
    print(f'       [{i}] gcc {struct.unpack_from("<I", gcc["bin"], 4 * i)[0]:#010x}'
          f'  browser {struct.unpack_from("<I", web["bin"], 4 * i)[0]:#010x}')

for name, e in (('gcc', gcc), ('browser', web)):
    sym = e['symbols']
    n = (sym['__section_table_end'] - end) // 4
    t = struct.unpack_from(f'<{n}I', e['bin'], end)
    data, bss = t[0:3], t[9:11]
    sec = e['sections']
    good = (data[1:] == (sec['.data'][1], sec['.data'][0]) and bss == (sec['.bss'][1], sec['.bss'][0])
            and data[0] + data[2] == len(e['bin']))
    check(f'startup table matches the sections ({name})', good, f'.data {data[0]:#x} -> {data[1]:#x} {data[2]}, .bss {bss[0]:#x} {bss[1]}')
for a in ('Tag_CPU_arch:', 'Tag_ABI_VFP_args', 'Tag_FP_arch', 'Tag_ABI_enum_size', 'Tag_ABI_PCS_wchar_t', 'Tag_DSP_extension'):
    x, y = ([l for l in e['attributes'] if l.startswith(a)] for e in (gcc, web))
    check(a.rstrip(':'), x == y, f'gcc {x}, browser {y}')
check(".bin made by the page is objcopy's", (root / f'build/out/{opt.name}.ino.bin').read_bytes() == web['bin'])

for name, e in (('gcc', gcc), ('browser', web)):
    # Weak ones are the core's optional hooks, tested for before they are called; the linker makes them 0
    check(f'no undefined symbol but weak ones ({name})', all(u[0] in 'wv' for u in e['undefined']), sorted(e['undefined']))
only = [sorted(n for n in a['symbols'] if n not in b['symbols']) for a, b in ((gcc, web), (web, gcc))]
print(f'symbols only in gcc: {len(only[0])} {only[0][:25]}\nsymbols only in browser: {len(only[1])} {only[1][:25]}')
raise SystemExit(bad > 0)
