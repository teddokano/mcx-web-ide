#!/usr/bin/env python3
"""Make web/sdk/<board>/<version>.pack.gz: what a sketch is compiled against and linked with.

The board package is taken from a tag with `git archive`, so its working tree and branch are
not touched. arduino-cli builds a sketch from it with gcc, in a data folder of its own (the
installed boards are not touched either). From that build come the core as compiled by gcc,
the exact compiler and linker arguments, and the reference .elf in build/ref/<version>/ (<board>/<version>/ for other boards than the A153). The
package's own libraries are compiled the same way, and its examples go into <version>.examples.json.gz.
All of it is done for each choice of the board's menus (optimisation, EEPROM): <version>/<choices>.pack.gz
has what differs from the default.
The versions made so far stay, and web/sdk/<board>/versions.json lists them for the page.

    tools/make_sdk.py [--core ../mcx-arduino-core] [--tag 1.0.2] [--board frdm_mcxa156]
"""
import argparse
import gzip
import itertools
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
from types import SimpleNamespace

root = Path(__file__).resolve().parent.parent
SOURCES = ('.cpp', '.c')  # no library of the package has assembler
HEADERS = ('.h', '.hpp', '.inc', '.tpp')
ap = argparse.ArgumentParser()
ap.add_argument('--core', type=Path, default=root.parent / 'mcx-arduino-core')
ap.add_argument('--tag', default='1.0.2')
ap.add_argument('--board', default='frdm_mcxa153')
ap.add_argument('--sketch', type=Path, default=root / 'web/examples/ja/BlinkSerial')
ap.add_argument('--skip-libraries', nargs='*', default=['MCXEthernet'], help='not for this board')
ap.add_argument('--arduino-data', type=Path, default=Path.home() / 'Library/Arduino15')
opt = ap.parse_args()
for name in ('CPATH', 'LIBRARY_PATH'):  # the python3 of Xcode sets them to /usr/local, and gcc would look there
    os.environ.pop(name, None)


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

    env = dict(os.environ, ARDUINO_DIRECTORIES_DATA=str(data), ARDUINO_DIRECTORIES_USER=str(work / 'user'),
               ARDUINO_UPDATER_ENABLE_NOTIFICATION='false')
    name = opt.sketch.name + '.ino'

    # The menus of boards.txt that change the build; the first choice of each is the default
    boards_txt = (plat / 'boards.txt').read_text()
    menus = {}
    for menu in ('opt', 'eeprom'):
        found = re.findall(rf'^{opt.board}\.menu\.{menu}\.(\w+)=(.*)$', boards_txt, re.M)
        if found:
            menus[menu] = dict(found)
    default = {menu: next(iter(values)) for menu, values in menus.items()}

    def fqbn(options):
        changed = ','.join(f'{k}={v}' for k, v in options.items() if v != default[k])
        return f'nxp:mcx:{opt.board}' + (f':{changed}' if changed else '')

    def name_of(options):
        return '-'.join(options.values())

    # --- the package's libraries, each compiled as arduino-cli does: every source an object of its own
    suffix = opt.board.removeprefix('frdm_mcx').upper()  # A153
    folders = [d for d in sorted((plat / 'libraries').iterdir()) if d.name not in opt.skip_libraries]

    def include_folder(lib):
        return lib / 'src' if (lib / 'src').is_dir() else lib

    def library_files(lib, suffixes):
        """In src/ and below, or for a library without one, beside library.properties and in utility/"""
        if (lib / 'src').is_dir():
            found = (lib / 'src').rglob('*')
        else:
            found = [*lib.glob('*'), *lib.glob('utility/*')] if suffixes == SOURCES else \
                [p for p in lib.rglob('*') if 'examples' not in p.relative_to(lib).parts]
        return sorted(p for p in found if p.is_file() and p.suffix in suffixes)

    properties = {}
    for d in folders:
        lines = (d / 'library.properties').read_text().splitlines()
        properties[d.name] = dict(line.split('=', 1) for line in lines if '=' in line and not line.startswith('#'))
        if properties[d.name].get('precompiled', 'false') != 'false':
            raise SystemExit(f'{d.name}: a precompiled library is not handled')
    # All the libraries' folders are searched at once, so none may hide another's header
    seen = {}
    for d in folders:
        for p in library_files(d, HEADERS):
            rel = p.relative_to(include_folder(d))
            if rel in seen:
                raise SystemExit(f'{rel} is in two libraries: {seen[rel]} and {d.name}')
            seen[rel] = d.name

    def gcc_build(options, build):
        """The core and the libraries as gcc builds them with these options, and the arguments for clang and lld"""
        start = time.time()
        log = run(['arduino-cli', 'compile', '-v', '-b', fqbn(options), '--build-path', build, opt.sketch],
                  env=dict(env, ARDUINO_BUILD_CACHE_PATH=str(build.with_suffix('.cache')))).stdout
        print(f'gcc build (core and sketch), {name_of(options)}: {time.time() - start:.1f} s')

        entries = json.loads((build / 'compile_commands.json').read_text())
        compile_args = next(e['arguments'] for e in entries if e['file'].endswith(name + '.cpp'))
        c_args = next(e['arguments'] for e in entries if e['file'].endswith('.c'))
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
        cpu = [a for a in compile_args if a.startswith(('-mcpu=', '-mfpu=', '-mfloat-abi=')) or a == '-mthumb']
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
        core_name = next(a for a in cpu if a.startswith('-mcpu=')).removeprefix('-mcpu=').split('+')[0]
        target = {'cortex-m33': 'thumbv8m.main-none-eabi', 'cortex-m0plus': 'thumbv6m-none-eabi'}[core_name]
        no_fpu = [] if '-mfloat-abi=hard' in cpu else ['-mfloat-abi=soft', '-mfpu=none']
        clang = [f'--target={target}', *no_fpu, '-fshort-enums',
                 '-U_GNU_SOURCE', '-Wno-builtin-macro-redefined',
                 '-Wno-c++11-narrowing',  # an error in clang, a warning in gcc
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
            if a.startswith(('-plugin', '--sysroot')) or a in ('-X', '-print-memory-usage', '--no-warn-rwx-segments'):
                pass  # lld does not know the last, and has no such warning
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

        def base(args):
            return [a for i, a in enumerate(args) if '-o' not in (a, args[i - 1])][:-1]

        includes = [f'-I{include_folder(d)}' for d in folders]
        cxxflags += [f'-I{virtual(include_folder(d))}' for d in folders]

        def compile_library_source(lib, src):
            out = build / 'libraries' / lib.name / f'{src.relative_to(include_folder(lib))}.o'
            out.parent.mkdir(parents=True, exist_ok=True)
            try:
                run([*base(compile_args if src.suffix == '.cpp' else c_args), *includes,
                     '-MMD', '-MF', out.with_suffix('.d'), '-o', out, src])
            except subprocess.CalledProcessError as e:
                # EEPROM without its flash: its header stops the sketch's compilation too, with the reason
                if options != default and '#error' in e.stderr:
                    print(f'{name_of(options)}: {lib.name} is not for this choice')
                    return lib.name, None, set()
                raise
            return lib.name, out, set(re.findall(r'/libraries/([^/]+)/', out.with_suffix('.d').read_text()))

        libraries = {d.name: {'objects': [], 'depends': []} for d in folders}
        built = {d.name: [] for d in folders}
        with ThreadPoolExecutor(os.cpu_count() // 2) as pool:
            jobs = [(d, p) for d in folders for p in library_files(d, SOURCES)]
            for lib, out, used in pool.map(lambda job: compile_library_source(*job), jobs):
                if out:
                    built[lib].append(out)
                libraries[lib]['depends'] = sorted({*libraries[lib]['depends'], *used} - {lib})
        for lib, outs in built.items():
            if outs and properties[lib].get('dot_a_linkage') == 'true':
                archive = build / 'libraries' / lib / f'{lib}.a'
                run([gcc / 'bin/arm-none-eabi-ar', 'rcsD', archive, *outs])
                outs = [archive]
            for out in outs:
                v = f'/prebuilt/{out.relative_to(build)}'
                objects.append((out, v))
                libraries[lib]['objects'].append(v)
        # gcc's reference to it, in the vtable of each abstract class, is a weak one that may stay 0
        ldflags.append('/prebuilt/provide.ld')
        files = {'prebuilt/provide.ld': b'PROVIDE(__cxa_pure_virtual = 0);\n'}
        stripped = work / 'stripped' / name_of(options)

        def strip(job):  # -D: no times in the archives, so that the same core makes the same pack
            real, virt = job
            out = stripped / virt.lstrip('/')
            out.parent.mkdir(parents=True, exist_ok=True)
            run([gcc / 'bin/arm-none-eabi-strip', '-D', '-g', real, '-o', out])
            return out, virt

        with ThreadPoolExecutor(os.cpu_count() // 2) as pool:
            for out, virt in pool.map(strip, objects):
                files[virt.lstrip('/')] = out.read_bytes()
        ldscript = Path(next(link[i + 1] for i, a in enumerate(link) if a == '-T'))
        files[virtual(ldscript).lstrip('/')] = ldscript.read_bytes()

        # What arduino-cli counts as used, and how much there is
        said = dict(line.split('=', 1) for line in run(
            ['arduino-cli', 'compile', '--show-properties=expanded', '-b', fqbn(options), opt.sketch], env=env).stdout.splitlines() if '=' in line)
        limits = {kind: {'size': int(said[f'upload.maximum_{more}size']), 'sections': said[f'recipe.size.regex{tail}']}
                  for kind, more, tail in (('flash', '', ''), ('ram', 'data_', '.data'))}
        head = {'board': opt.board, 'core': opt.tag, 'options': options, 'gcc': gccver, 'limits': limits,
                'cxxflags': clang + cxxflags, 'ldflags': ldflags, 'libraries': libraries}
        return head, files, SimpleNamespace(gcc=gcc, multi=multi, gccver=gccver, virtual=virtual, build=build)

    choices = [dict(zip(menus, values)) for values in itertools.product(*menus.values())]
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(lambda o: gcc_build(o, work / f'build-{name_of(o)}'), choices))
    base_head, base_files, at = results[choices.index(default)]
    gcc, multi, gccver, virtual, build = at.gcc, at.multi, at.gccver, at.virtual, at.build
    libraries = base_head['libraries']

    # --- files
    files = dict(base_files)

    def add(real, virt):
        files[virt.lstrip('/')] = real.read_bytes()

    for d in ('cores/arduino', f'variants/{opt.board}/include'):
        for p in sorted((plat / d).rglob('*')):
            if p.is_file() and p.suffix in HEADERS:
                add(p, virtual(p))
    for d in folders:
        for p in library_files(d, HEADERS):
            add(p, virtual(p))
    add(plat / 'LICENSE', '/core/LICENSE')
    add(plat / 'THIRD_PARTY_NOTICES.md', '/core/THIRD_PARTY_NOTICES.md')
    stripped = work / 'stripped'
    inc = gcc / 'arm-none-eabi/include'
    for p in sorted(inc.rglob('*')):
        rel = p.relative_to(inc).as_posix()
        # libstdc++ has a copy of its target headers for each kind of CPU
        if p.is_file() and (f'/{gccver}/arm-none-eabi/' not in rel or f'/arm-none-eabi/{multi}/' in rel):
            add(p, virtual(p))
    for lib in (f'arm-none-eabi/lib/{multi}/libc_nano.a', f'arm-none-eabi/lib/{multi}/libm.a',
                f'lib/gcc/arm-none-eabi/{gccver}/{multi}/libgcc.a'):
        out = stripped / Path(lib).name
        run([gcc / 'bin/arm-none-eabi-strip', '-D', '-g', gcc / lib, '-o', out])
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

    def pack(head, files):
        """A length, a JSON header, then the files one after another"""
        header = json.dumps({**head, 'files': [[k, len(v)] for k, v in files.items()]}).encode()
        return struct.pack('<I', len(header)) + header + b''.join(files.values())

    blob = pack(base_head, files)
    sdk = root / 'web/sdk' / opt.board
    sdk.mkdir(parents=True, exist_ok=True)
    out = sdk / f'{opt.tag}.pack.gz'
    out.write_bytes(gzip.compress(blob, 9, mtime=0))
    print(f'{out.relative_to(root)}: {len(files)} files, {len(blob)} bytes, {out.stat().st_size} gzipped')
    # For the other options, only what differs from the default: it is unpacked over that one
    shutil.rmtree(sdk / opt.tag, ignore_errors=True)
    (sdk / opt.tag).mkdir()
    for options, (head, other, _) in zip(choices, results):
        if options != default:
            differs = {k: v for k, v in other.items() if files.get(k) != v}
            more = sdk / opt.tag / f'{name_of(options)}.pack.gz'
            more.write_bytes(gzip.compress(pack(head, differs), 9, mtime=0))
            print(f'{more.relative_to(root)}: {len(differs)} files, {more.stat().st_size} gzipped')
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
    out = sdk / f'{opt.tag}.examples.json.gz'
    contents = {'libraries': list(libraries), 'options': menus, 'examples': examples}
    out.write_bytes(gzip.compress(json.dumps(contents, ensure_ascii=False).encode(), 9, mtime=0))
    print(f'{out.relative_to(root)}: {sum(map(len, examples.values()))} examples, {out.stat().st_size} gzipped')
    print(f'   left out (other boards, or other libraries): {len(left_out)}: {" ".join(left_out)}')
    print('libraries:', ', '.join(n + (f' (uses {" ".join(v["depends"])})' if v['depends'] else '') for n, v in libraries.items()))

    # The licences of what the packs hold, for web/licenses.html
    licenses = root / 'web/sdk/licenses'
    licenses.mkdir(exist_ok=True)
    for place, file in (('gcc-*', 'COPYING3'), ('gcc-*', 'COPYING.RUNTIME'), ('newlib-*', 'COPYING.NEWLIB')):
        found, = gcc.resolve().glob(f'distro-info/licenses/{place}/{file}')
        shutil.copy(found, licenses / f'{file}.txt')
    shutil.copy(plat / 'LICENSE', licenses / 'mcx-arduino-core.txt')
    shutil.copy(plat / 'THIRD_PARTY_NOTICES.md', licenses / 'mcx-arduino-core-notices.txt')
    shutil.copy(clangtar / 'share/licenses/CLANG-LICENSE.txt', licenses / 'clang-headers.txt')

    # Oldest first; 1.1.0-dev comes before 1.1.0
    versions = [p.name.removesuffix('.pack.gz') for p in sdk.glob('*.pack.gz')]
    versions.sort(key=lambda v: ([int(n) for n in v.split('-')[0].split('.')], '-' not in v, v))
    (sdk / 'versions.json').write_text(json.dumps(versions) + '\n')
    print('versions:', *versions)

    for options, (_, _, made) in zip(choices, results):
        ref = root / 'build/ref' / ('' if suffix == 'A153' else opt.board) / opt.tag / ('' if options == default else name_of(options))
        ref.mkdir(parents=True, exist_ok=True)
        for p in (f'{name}.elf', f'{name}.bin', f'sketch/{name}.cpp', f'sketch/{name}.cpp.o'):
            shutil.copy(made.build / p, ref)
    print(f'reference builds: {(root / "build/ref" / ("" if suffix == "A153" else opt.board) / opt.tag).relative_to(root)}/')
except subprocess.CalledProcessError as e:
    raise SystemExit(f'{e.cmd[0]} failed ({e.returncode})\n{e.stdout}\n{e.stderr}')
finally:
    shutil.rmtree(work, ignore_errors=True)
