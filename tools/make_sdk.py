#!/usr/bin/env python3
"""Make web/sdk/<board>.pack.gz: what a sketch is compiled against and linked with.

The board package is taken from a tag with `git archive`, so its working tree and branch are
not touched. arduino-cli builds a sketch from it with gcc, in a data folder of its own (the
installed boards are not touched either). From that build come the core as compiled by gcc,
the exact compiler and linker arguments, and the reference .elf in build/ref/. The package's own
libraries are compiled the same way, and its examples go into web/sdk/<board>.examples.json.gz.

    tools/make_sdk.py [--core ../mcx-arduino-core] [--tag 1.0.2]
"""
import argparse
import gzip
import json
import os
import re
import shutil
import struct
import subprocess
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

root = Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser()
ap.add_argument('--core', type=Path, default=root.parent / 'mcx-arduino-core')
ap.add_argument('--tag', default='1.0.2')
ap.add_argument('--board', default='frdm_mcxa153')
ap.add_argument('--sketch', type=Path, default=root / 'web/examples/BlinkSerial')
ap.add_argument('--skip-libraries', nargs='*', default=['MCXEthernet'], help='not for this board')
ap.add_argument('--arduino-data', type=Path, default=Path.home() / 'Library/Arduino15')
opt = ap.parse_args()


def run(cmd, **kw):
    return subprocess.run([str(c) for c in cmd], check=True, text=True, capture_output=True, **kw)


work = Path(tempfile.mkdtemp(prefix='mcx-sdk-')).resolve()
try:
    # The board package at the tag, in an arduino-cli data folder that borrows the installed tools
    data = work / 'data'
    plat = data / 'packages/nxp/hardware/mcx' / opt.tag
    plat.mkdir(parents=True)
    (work / 'core.tar').write_bytes(subprocess.run(
        ['git', '-C', opt.core, 'archive', f'{opt.tag}:hardware/nxp/mcx'],
        check=True, stdout=subprocess.PIPE).stdout)
    run(['tar', 'xf', work / 'core.tar', '-C', plat])
    index = run(['git', '-C', opt.core, 'show', f'{opt.tag}:package_nxp_mcx_index.json']).stdout
    (data / 'package_nxp_mcx_index.json').write_text(index)
    for vendor in ('nxp', 'builtin'):
        (data / 'packages' / vendor).mkdir(exist_ok=True)
        (data / 'packages' / vendor / 'tools').symlink_to(opt.arduino_data / 'packages' / vendor / 'tools')
    for name in ('package_index.json', 'library_index.json'):
        if (opt.arduino_data / name).exists():
            shutil.copy(opt.arduino_data / name, data)

    build = work / 'build'
    env = dict(os.environ, ARDUINO_DIRECTORIES_DATA=str(data), ARDUINO_DIRECTORIES_USER=str(work / 'user'),
               ARDUINO_BUILD_CACHE_PATH=str(work / 'cache'), ARDUINO_UPDATER_ENABLE_NOTIFICATION='false')
    start = time.time()
    log = run(['arduino-cli', 'compile', '-v', '-b', f'nxp:mcx:{opt.board}', '--build-path', build, opt.sketch],
              env=env).stdout
    print(f'gcc build (core and sketch): {time.time() - start:.1f} s')

    name = opt.sketch.name + '.ino'
    entries = json.loads((build / 'compile_commands.json').read_text())
    compile_args = next(e['arguments'] for e in entries if e['file'].endswith(name + '.cpp'))
    gxx = Path(compile_args[0])
    gcc = gxx.parent.parent
    gccver = run([gxx, '-dumpfullversion']).stdout.strip()

    # Where things are in the browser's virtual file system
    def virtual(path):
        path = Path(os.path.normpath(path))
        for real, virt in ((plat, 'core'), (gcc, 'gcc'), (gcc.resolve(), 'gcc')):
            if path.is_relative_to(real):
                return str(Path('/') / virt / path.relative_to(real))
        raise SystemExit(f'not in the pack: {path}')

    # --- compiler arguments: gcc's own, less what clang does not know, plus what makes clang agree with gcc
    cpu = [a for a in compile_args if a.startswith('-mcpu=') or a == '-mthumb']
    multi = run([gxx, *cpu, '-print-multi-directory']).stdout.strip()
    searched = run([gxx, *cpu, '-specs=nano.specs', '-E', '-v', '-x', 'c++', '/dev/null']).stderr
    searched = searched.split('#include <...> search starts here:\n')[1].split('End of search list')[0]
    system = [virtual(line.strip()) for line in searched.splitlines()]
    # stddef.h, stdarg.h and so on are clang's own
    system = [p for p in system if not p.startswith('/gcc/lib/gcc/')]
    cxxflags, skip = [], 0
    for a in compile_args[1:]:
        if skip:
            skip -= 1
        elif a == '-o':
            skip = 1
        elif a.startswith('-I'):
            v = '-I' + virtual(a[2:])
            if v not in cxxflags:
                cxxflags.append(v)
        elif a.startswith('-fmacro-prefix-map='):
            cxxflags.append('-fmacro-prefix-map=/core=mcx')
        elif not a.startswith(('-specs', '--specs', '-fmerge-constants', '-fstack-usage', '-g')) \
                and not a.endswith('.cpp'):
            cxxflags.append(a)
    clang = ['--target=thumbv8m.main-none-eabi', '-mfloat-abi=soft', '-mfpu=none', '-fshort-enums',
             '-U_GNU_SOURCE', '-Wno-builtin-macro-redefined',
             '-resource-dir', '/clang', '-nostdlibinc', '-nostdinc++']
    # long, as in gcc: the mangled names depend on it
    for kind, base in (('INT', 'long int'), ('UINT', 'long unsigned int')):
        for macro in (f'__{kind}32_TYPE__', f'__{kind}_LEAST32_TYPE__'):
            clang += [f'-U{macro}', f'-D{macro}={base}']
    for p in system:
        clang += ['-isystem', p]

    # --- linker arguments: the ones gcc hands to its linker
    link = next(line for line in log.splitlines() if ' -print-memory-usage ' in line).split(' ')
    if link[0] != str(gxx):
        raise SystemExit('unexpected link line (a space in a path?)')
    ld = run([*link, '-###']).stderr.splitlines()
    ld = next(line for line in ld if 'collect2' in line).split()[1:]
    ldflags, objects, i = [], [], 0
    while i < len(ld):
        a = ld[i].strip('"')
        if a in ('-plugin', '-o'):
            i += 2
            continue
        if a.startswith(('-plugin', '--sysroot')) or a in ('-X', '-print-memory-usage'):
            pass
        elif a.startswith('-L'):
            v = '-L' + virtual(a[2:])
            if multi in v and v not in ldflags:
                ldflags.append(v)
        elif a == '-T':
            i += 1
            ldflags += ['-T', virtual(ld[i].strip('"'))]
        elif a.endswith(('.o', '.a')):
            if '/sketch/' in a:
                ldflags.append('{objects}')
            else:
                v = '/prebuilt/' + str(Path(a).relative_to(build))
                objects.append((Path(a), v))
                ldflags.append(v)
        else:
            ldflags.append(a)
        i += 1

    # --- the package's libraries, each compiled as arduino-cli does: every source an object of its own
    suffix = opt.board.removeprefix('frdm_mcx').upper()  # A153
    folders = [d for d in sorted((plat / 'libraries').iterdir()) if d.name not in opt.skip_libraries]
    base = [a for i, a in enumerate(compile_args) if '-o' not in (a, compile_args[i - 1])][:-1]
    base += [f'-I{d / "src"}' for d in folders]
    cxxflags += [f'-I/core/libraries/{d.name}/src' for d in folders]

    def compile_library_source(lib, src):
        if src.suffix != '.cpp':
            raise SystemExit(f'{src}: only C++ libraries are handled')
        out = build / 'libraries' / lib.name / f'{src.relative_to(lib / "src")}.o'
        out.parent.mkdir(parents=True, exist_ok=True)
        run([*base, '-MMD', '-MF', out.with_suffix('.d'), '-o', out, src])
        return lib.name, out, set(re.findall(r'/libraries/([^/]+)/src/', out.with_suffix('.d').read_text()))

    libraries = {d.name: {'objects': [], 'depends': []} for d in folders}
    jobs = [(d, p) for d in folders for p in sorted((d / 'src').rglob('*')) if p.suffix in ('.cpp', '.c', '.S')]
    with ThreadPoolExecutor(os.cpu_count() // 2) as pool:
        for lib, out, used in pool.map(lambda job: compile_library_source(*job), jobs):
            v = f'/prebuilt/{out.relative_to(build)}'
            objects.append((out, v))
            libraries[lib]['objects'].append(v)
            libraries[lib]['depends'] = sorted({*libraries[lib]['depends'], *used} - {lib})

    # --- files
    files = {}

    def add(real, virt):
        files[virt.lstrip('/')] = real.read_bytes()

    stripped = work / 'stripped'

    def strip(job):
        real, virt = job
        out = stripped / virt.lstrip('/')
        out.parent.mkdir(parents=True, exist_ok=True)
        run([gcc / 'bin/arm-none-eabi-strip', '-g', real, '-o', out])
        return out, virt

    with ThreadPoolExecutor(os.cpu_count() // 2) as pool:
        for out, virt in pool.map(strip, objects):
            add(out, virt)
    for d in ('cores/arduino', f'variants/{opt.board}/include', *(f'libraries/{n}/src' for n in libraries)):
        for p in sorted((plat / d).rglob('*')):
            if p.is_file() and p.suffix in ('.h', '.hpp', '.inc', '.tpp'):
                add(p, virtual(p))
    add(plat / 'LICENSE', '/core/LICENSE')
    add(plat / 'THIRD_PARTY_NOTICES.md', '/core/THIRD_PARTY_NOTICES.md')
    ldscript = Path(next(link[i + 1] for i, a in enumerate(link) if a == '-T'))
    add(ldscript, virtual(ldscript))
    inc = gcc / 'arm-none-eabi/include'
    for p in sorted(inc.rglob('*')):
        rel = p.relative_to(inc).as_posix()
        # libstdc++ has a copy of its target headers for each kind of CPU
        if p.is_file() and (f'/{gccver}/arm-none-eabi/' not in rel or f'/arm-none-eabi/{multi}/' in rel):
            add(p, virtual(p))
    for lib in (f'arm-none-eabi/lib/{multi}/libc_nano.a', f'arm-none-eabi/lib/{multi}/libm.a',
                f'lib/gcc/arm-none-eabi/{gccver}/{multi}/libgcc.a'):
        out = stripped / Path(lib).name
        run([gcc / 'bin/arm-none-eabi-strip', '-g', gcc / lib, '-o', out])
        add(out, '/gcc/' + lib)
    # clang's own headers, out of the compiler package's 35 MB of libraries for another CPU
    clangtar = work / 'clang'
    clangtar.mkdir()
    run(['tar', 'xf', root / 'web/toolchain/llvm-resources.tar', '-C', clangtar, 'lib/clang/21/include',
         'share/licenses/CLANG-LICENSE.txt'])
    keep = ('std', '__std', 'arm_acle.h', 'arm_cmse.h', 'float.h', 'limits.h', 'inttypes.h', 'iso646.h', 'tgmath.h', 'unwind.h', 'varargs.h')
    for p in sorted((clangtar / 'lib/clang/21/include').glob('*.h')):
        if p.name.startswith(keep):
            add(p, '/clang/include/' + p.name)
    add(clangtar / 'share/licenses/CLANG-LICENSE.txt', '/clang/LICENSE.txt')

    head = {
        'board': opt.board, 'core': opt.tag, 'gcc': gccver,
        'cxxflags': clang + cxxflags, 'ldflags': ldflags, 'libraries': libraries,
        'files': [[k, len(v)] for k, v in files.items()],
    }
    # A length, a JSON header, then the files one after another
    header = json.dumps(head).encode()
    blob = struct.pack('<I', len(header)) + header + b''.join(files.values())
    sdk = root / 'web/sdk'
    sdk.mkdir(parents=True, exist_ok=True)
    out = sdk / f'{opt.board}.pack.gz'
    out.write_bytes(gzip.compress(blob, 9, mtime=0))
    print(f'{out.relative_to(root)}: {len(files)} files, {len(blob)} bytes, {out.stat().st_size} gzipped')
    for prefix in ('prebuilt/', 'core/', 'gcc/arm-none-eabi/include/c++', 'gcc/arm-none-eabi/include', 'gcc/arm-none-eabi/lib',
                   'gcc/lib', 'clang/'):
        some = b''.join(v for k, v in files.items() if k.startswith(prefix))
        print(f'   {prefix:32}{len(some):>10}{len(gzip.compress(some, 9)):>10} gzipped')

    # --- examples: those for this board that need nothing the pack does not have
    run(['git', '-C', opt.core, 'archive', '-o', work / 'examples.tar', opt.tag, 'examples'])
    run(['tar', 'xf', work / 'examples.tar', '-C', work])
    headers = {Path(f).name for f in files} | {'Arduino.h'}
    boards = {'A153', 'A156', 'C444', 'N236', 'N947'} - {suffix}
    examples, left_out = {}, []
    places = [(p.name, p) for p in sorted((work / 'examples').iterdir())]
    places += [(n, plat / 'libraries' / n / 'examples') for n in libraries]
    for group, place in places:
        for ino in sorted(place.glob('*/*.ino')):
            if ino.stem != ino.parent.name:
                continue
            sketch = {p.name: p.read_text() for p in sorted(ino.parent.iterdir())
                      if p.suffix in ('.ino', '.h', '.hpp', '.cpp', '.c')}
            wanted = {Path(i).name for t in sketch.values() for i in re.findall(r'^\s*#\s*include\s*[<"]([^>"]+)', t, re.M)}
            if any(ino.stem.endswith('_' + b) for b in boards) or wanted - headers - set(sketch):
                left_out.append(ino.stem)
            else:
                examples.setdefault(group, {})[ino.stem] = sketch
    out = sdk / f'{opt.board}.examples.json.gz'
    out.write_bytes(gzip.compress(json.dumps(examples, ensure_ascii=False).encode(), 9, mtime=0))
    print(f'{out.relative_to(root)}: {sum(map(len, examples.values()))} examples, {out.stat().st_size} gzipped')
    print(f'   left out (other boards, or other libraries): {len(left_out)}: {" ".join(left_out)}')
    print('libraries:', ', '.join(n + (f' (uses {" ".join(v["depends"])})' if v['depends'] else '') for n, v in libraries.items()))

    ref = root / 'build/ref'
    ref.mkdir(parents=True, exist_ok=True)
    for p in (build / f'{name}.elf', build / f'{name}.bin', build / f'sketch/{name}.cpp',
              build / f'sketch/{name}.cpp.o'):
        shutil.copy(p, ref)
    print(f'reference build: {ref.relative_to(root)}/')
except subprocess.CalledProcessError as e:
    raise SystemExit(f'{e.cmd[0]} failed ({e.returncode})\n{e.stdout}\n{e.stderr}')
finally:
    shutil.rmtree(work, ignore_errors=True)
