#!/usr/bin/env python3
"""Writes web/pins/<board>.md: what each pin of a board can do, for the command "pins" (web/cli.js).

It is the core's own PIN_MAPPING_*.md, without its pictures, links and where its names are defined. The files are read
from a tag, so the core's working tree and branch are left alone.

    tools/make_pins.py [--core ../mcx-arduino-core] [--tag 1.0.2]
"""
import argparse
import re
import subprocess
from pathlib import Path

BOARDS = ['mcxa153', 'mcxa156', 'mcxc444', 'mcxn236', 'mcxn947']
root = Path(__file__).resolve().parent.parent
args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
args.add_argument('--core', type=Path, default=root.parent / 'mcx-arduino-core')
args.add_argument('--tag', default='1.0.2')
opt = args.parse_args()

place = root / 'web/pins'
place.mkdir(exist_ok=True)
for board in BOARDS:
    name = f'PIN_MAPPING_{board[3:].upper()}.md'
    text = subprocess.run(['git', '-C', opt.core, 'show', f'{opt.tag}:{name}'], check=True, capture_output=True, text=True).stdout
    text = re.sub(r'^!\[[^\n]*\n(?:\*[^\n]*\*\n)?', '', text, flags=re.M)  # a picture, and what is said under it
    text, seen = re.subn(r'^See \[PIN_MAPPING_.*?for the other boards\.\n', '', text, flags=re.M | re.S)
    text, names = re.subn(r'^Arduino pin names are defined in\n.*?\n\n', '', text, count=1, flags=re.M | re.S)
    text = re.sub(r'\[([^\]\n]*(?:\n[^\]\n]*)?)\]\([^)\s]+\)', r'\1', text)
    text = re.sub(r'\n{3,}', '\n\n', text).strip() + '\n'
    if not (seen and names and text.startswith('# ') and '`D13`' in text) or '](' in text:
        raise SystemExit(f'{name} is not as it was: look at it')
    (place / f'frdm_{board}.md').write_text(text)
    print(f'frdm_{board}.md: {len(text)} characters')
