#!/usr/bin/env python3
"""Make web/mcxn947.yaml and web/mcxn236.yaml: chips that the probe-rs of the page does not know.

They are taken out of the source of a newer probe-rs. Only the chip itself and the program for its own flash
are kept: without the second addresses of the memories (`is_alias`, which the page's probe-rs does not take)
and without the secure and the external flash. The programs are as they are there. Kept in Git, as they
change only with probe-rs.

    tools/make_chip.py <the folder probe-rs/targets of probe-rs's source, 0.32.0>
"""
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
if len(sys.argv) != 2:
    raise SystemExit(__doc__)
targets = Path(sys.argv[1])

for family, chip, program in (('MCXN94', 'MCXN947', 'mcxn9xx_2048'), ('MCXN23', 'MCXN236', 'mcxn23x_1024')):
    text = (targets / f'{family}.yaml').read_text()
    variants, programs = text.split('\nflash_algorithms:\n')
    items = {m[1]: m[0] for part in (variants.split('\nvariants:\n')[1] + '\n', programs)
             for m in re.finditer(r'^- name: (\S+)\n(?:(?!- ).*\n?)*', part, re.M)}
    variant = re.sub(r'^  package_variants:\n(?:  - .*\n)*', '', items[chip], flags=re.M)
    before, regions = variant.split('  memory_map:\n')
    regions, _ = regions.split('  flash_algorithms:\n')
    regions = re.findall(r'^  - !.*\n(?:    .*\n)*', regions, re.M)
    kept = [r for r in regions if 'is_alias: true' not in r and '_alias\n' not in r]
    out = root / f'web/{chip.lower()}.yaml'
    out.write_text(f"""\
# Made by tools/make_chip.py from probe-rs 0.32.0 (MIT or Apache-2.0), which has the flash program from NXP's
# CMSIS pack
name: {family}
manufacturer:
  id: 0x15
  cc: 0x0
variants:
{before}  memory_map:
{''.join(kept)}  flash_algorithms:
  - {program}
flash_algorithms:
{items[program].rstrip()}
""")
    print(f'{out.relative_to(root)}: {len(kept)} of {len(regions)} memories')
