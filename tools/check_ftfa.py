#!/usr/bin/env python3
"""Runs the flash program of the MCXC444 on a chip made up here: the instructions of the Cortex-M0+ that it
uses, its RAM, and a flash that behaves as the reference manual says. An instruction or an address that is not
known here stops it. Called by make_ftfa.py.
"""
import random
import struct

M = 0xffffffff
OPEN = 0xffff3bfe
FLASH, SECTOR, RAM, CODE, BUFFER, STACK, BACK = 0x40000, 0x400, 0x20000000, 0x2000000c, 0x20001000, 0x20004000, 0x20005ff0


class Chip:
    def __init__(self, code):
        self.flash = bytearray(random.Random(1).randbytes(FLASH))
        self.flash[0x40c:0x410] = struct.pack('<I', OPEN)
        self.ram = bytearray(0x6000)
        self.ram[CODE - RAM:CODE - RAM + len(code)] = code
        self.fresh = set()         # words erased and not written since
        self.cob, self.data, self.stat, self.busy = 0, 0, 0x80, 0
        self.log, self.cop, self.placr, self.fail, self.stuck = [], None, 0, None, False
        self.steps = 0

    # --- memory
    def read(self, a, n):
        if a % n:
            raise SystemExit(f'not aligned: {a:#x}')
        if a + n <= FLASH:
            if self.busy:
                raise SystemExit('reads the flash while it works')
            if self.placr & 0xa000 != 0xa000:
                raise SystemExit('reads the flash through the cache')
            return int.from_bytes(self.flash[a:a + n], 'little')
        if RAM <= a < RAM + 0x6000:
            return int.from_bytes(self.ram[a - RAM:a - RAM + n], 'little')
        if (a, n) == (0x40020000, 1):
            if self.busy and not self.stuck:
                self.busy -= 1
                if not self.busy:
                    self.done()
            return self.stat
        if (a, n) == (0xf000300c, 4):
            return self.placr
        raise SystemExit(f'reads {n} at {a:#x}')

    def write(self, a, n, v):
        if a % n:
            raise SystemExit(f'not aligned: {a:#x}')
        if RAM <= a < RAM + 0x6000:
            self.ram[a - RAM:a - RAM + n] = v.to_bytes(n, 'little')
        elif (a, n) == (0x40020000, 1):
            if self.busy:
                raise SystemExit('writes FSTAT while it works')
            self.stat &= ~(v & 0x70)
            if v & 0x80:
                if self.stat & 0x30:
                    raise SystemExit('starts a command with an error not cleared')
                if self.cop != 0:
                    raise SystemExit('the watchdog still runs')
                self.stat &= ~0x81
                self.busy = 5
        elif (a, n) in ((0x40020004, 4), (0x40020008, 4)):
            if self.busy:
                raise SystemExit('writes FCCOB while it works')
            if a & 8:
                self.data = v
            else:
                self.cob = v
        elif (a, n) == (0x40048100, 4):
            self.cop = v if self.cop is None else self.cop
        elif (a, n) == (0xf000300c, 4):
            self.placr = v & ~0x400
        else:
            raise SystemExit(f'writes {v:#x} ({n}) at {a:#x}')

    def done(self):
        what, at = self.cob >> 24, self.cob & 0xffffff
        self.log.append((what, at, self.data if what == 6 else None))
        self.stat |= 0x80
        if at >= FLASH or at & 3 or what not in (6, 9):
            self.stat |= 0x20
        elif what == 9:
            at &= -SECTOR
            self.flash[at:at + SECTOR] = b'\xff' * SECTOR
            self.fresh |= set(range(at, at + SECTOR, 4))
        elif at not in self.fresh:
            raise SystemExit(f'writes {at:#x} twice')
        else:
            self.fresh.remove(at)
            self.flash[at:at + 4] = struct.pack('<I', self.data)
        if self.fail == len(self.log):
            self.stat |= 1

    # --- the processor
    def call(self, entry, *args):
        r = [*args, *[0] * (13 - len(args)), STACK, BACK | 1, CODE + entry]
        kept = r[4:12]
        n = z = c = v = 0

        def add(a, b, carry=0):
            nonlocal n, z, c, v
            s = a + b + carry
            x = s & M
            n, z, c, v = x >> 31, x == 0, s >> 32, (~(a ^ b) & (a ^ x)) >> 31 & 1
            return x

        def nz(x):
            nonlocal n, z
            x &= M
            n, z = x >> 31, x == 0
            return x
        while r[15] != BACK:
            self.steps += 1
            pc = r[15]
            i = self.read(pc, 2)
            r[15] = pc + 2
            d, m, imm = i & 7, i >> 3 & 7, i >> 6 & 31
            top = i >> 11
            if top == 0:
                x = r[m]
                if imm:
                    c = x >> 32 - imm & 1
                r[d] = nz(x << imm)
            elif top == 1:
                s = imm or 32
                c = r[m] >> s - 1 & 1
                r[d] = nz(r[m] >> s)
            elif top == 2:
                s, x = imm or 32, r[m] - (r[m] >> 31 << 32)
                c = x >> s - 1 & 1
                r[d] = nz(x >> s)
            elif top == 3:
                b = i >> 6 & 7
                b = b if i & 0x400 else r[b]
                r[d] = add(r[m], ~b & M, 1) if i & 0x200 else add(r[m], b)
            elif top in (4, 5, 6, 7):
                q, k = i >> 8 & 7, i & 255
                if top == 4:
                    r[q] = nz(k)
                elif top == 5:
                    add(r[q], ~k & M, 1)
                else:
                    r[q] = add(r[q], k) if top == 6 else add(r[q], ~k & M, 1)
            elif i >> 10 == 0x10:
                op = i >> 6 & 15
                if op == 0: r[d] = nz(r[d] & r[m])
                elif op == 1: r[d] = nz(r[d] ^ r[m])
                elif op == 5: r[d] = add(r[d], r[m], c)
                elif op == 6: r[d] = add(r[d], ~r[m] & M, c)
                elif op == 8: nz(r[d] & r[m])
                elif op == 9: r[d] = add(~r[m] & M, 0, 1)
                elif op == 10: add(r[d], ~r[m] & M, 1)
                elif op == 12: r[d] = nz(r[d] | r[m])
                elif op == 14: r[d] = nz(r[d] & ~r[m])
                elif op == 15: r[d] = nz(~r[m])
                else: raise SystemExit(f'instruction {i:#06x} at {pc:#x}')
            elif i >> 10 == 0x11:
                op, dd, mm = i >> 8 & 3, i >> 4 & 8 | d, i >> 3 & 15
                x = r[mm] + (2 if mm == 15 else 0)
                if op == 0: r[dd] = r[dd] + x & M
                elif op == 1: add(r[dd], ~x & M, 1)
                elif op == 2: r[dd] = x
                else:
                    if i & 0x80:
                        r[14] = r[15] | 1
                    if not x & 1:
                        raise SystemExit('leaves Thumb')
                    r[15] = x & ~1
            elif top == 9:
                r[i >> 8 & 7] = self.read((pc + 4 & ~3) + (i & 255) * 4, 4)
            elif i >> 12 == 6:
                a = r[m] + imm * 4 & M
                if i & 0x800: r[d] = self.read(a, 4)
                else: self.write(a, 4, r[d])
            elif i >> 12 == 7:
                a = r[m] + imm & M
                if i & 0x800: r[d] = self.read(a, 1)
                else: self.write(a, 1, r[d] & 255)
            elif i >> 12 == 5 and i >> 9 & 7 in (0, 4):
                a = r[m] + r[i >> 6 & 7] & M
                if i & 0x800: r[d] = self.read(a, 4)
                else: self.write(a, 4, r[d])
            elif i >> 12 == 9:
                a, q = r[13] + (i & 255) * 4, i >> 8 & 7
                if i & 0x800: r[q] = self.read(a, 4)
                else: self.write(a, 4, r[q])
            elif i >> 8 == 0xb2:  # sxth, sxtb, uxth, uxtb
                op = i >> 6 & 3
                x = r[m] & (255 if op & 1 else 65535)
                top_bit = 128 if op & 1 else 32768
                r[d] = x if op & 2 else (x ^ top_bit) - top_bit & M
            elif i >> 8 == 0xb0:
                r[13] += (i & 127) * (-4 if i & 128 else 4)
            elif i >> 9 in (0x5a, 0x5e):
                pop = i >> 9 == 0x5e
                regs = [k for k in range(8) if i >> k & 1] + ([15 if pop else 14] if i & 256 else [])
                if not pop:
                    r[13] -= 4 * len(regs)
                    for k, q in enumerate(regs): self.write(r[13] + 4 * k, 4, r[q])
                else:
                    for k, q in enumerate(regs): r[q] = self.read(r[13] + 4 * k, 4) & (~1 if q == 15 else M)
                    r[13] += 4 * len(regs)
            elif i >> 12 == 12:
                q = i >> 8 & 7
                for k in range(8):
                    if i >> k & 1:
                        if i & 0x800: r[k] = self.read(r[q], 4)
                        else: self.write(r[q], 4, r[k])
                        r[q] += 4
            elif i >> 12 == 13 and i >> 8 & 15 < 14:
                on = [z, not z, c, not c, n, not n, v, not v, c and not z, not c or z, n == v, n != v, not z and n == v, z or n != v][i >> 8 & 15]
                if on:
                    r[15] = pc + 4 + ((i & 255) - (i & 128) * 2) * 2
            elif top == 28:
                r[15] = pc + 4 + ((i & 2047) - (i & 1024) * 2) * 2
            elif top == 30:
                j = self.read(pc + 2, 2)
                s, j1, j2 = i >> 10 & 1, j >> 13 & 1, j >> 11 & 1
                if j >> 14 != 3 or not j >> 12 & 1:
                    raise SystemExit(f'instruction {i:#06x} at {pc:#x}')
                off = (1 - (j1 ^ s)) << 23 | (1 - (j2 ^ s)) << 22 | (i & 1023) << 12 | (j & 2047) << 1
                r[14] = pc + 4 | 1
                r[15] = pc + 4 + off - (s << 24)
            else:
                raise SystemExit(f'instruction {i:#06x} at {pc:#x}')
        if r[4:12] != kept or r[13] != STACK:
            raise SystemExit('does not give back the registers')
        return r[0]


def check(code, at):
    def chip():
        it = Chip(code)
        assert it.call(at['Init'], 0, 0, 1) == 0
        assert it.cop == 0 and it.placr & 0xa000 == 0xa000
        return it

    def program(it, address, data):
        it.ram[BUFFER - RAM:BUFFER - RAM + len(data)] = data
        return it.call(at['ProgramPage'], address, len(data), BUFFER)

    # A sketch of 5 KB, as probe-rs writes it: all erased, then page by page
    image = bytearray(random.Random(2).randbytes(5 * SECTOR))
    image[0x40c:0x410] = struct.pack('<I', OPEN)
    image[0x900:0x980] = b'\xff' * 128
    it = chip()
    before = bytes(it.flash)
    for a in range(0, len(image), SECTOR):
        assert it.call(at['EraseSector'], a) == 0
        assert it.flash[0x40c] == 0xfe, 'the chip would be secured'
    # The erased settings are there for no longer than one command
    k = it.log.index((9, 0x400, None))
    assert it.log[k + 1] == (6, 0x40c, OPEN)
    assert it.flash[0x400:0x800] == b'\xff' * 12 + struct.pack('<I', OPEN) + b'\xff' * 0x3f0
    for a in range(0, len(image), SECTOR):
        assert program(it, a, image[a:a + SECTOR]) == 0
        assert it.flash[0x40c] == 0xfe
    assert it.flash[:len(image)] == image and it.flash[len(image):] == before[len(image):]
    assert it.call(at['UnInit'], 2) == 0
    # The same once more without erasing: nothing to write
    done = len(it.log)
    assert program(it, 0x400, image[0x400:0x800]) == 0 and len(it.log) == done

    # What would secure the chip is refused; so is what has not been erased, and what is outside
    it = chip()
    it.call(at['EraseSector'], 0x400)
    done = len(it.log)
    bad = image[0x400:0x800]
    bad[0xc] = 0xff
    assert program(it, 0x400, bad) == 5 and it.flash[0x40c] == 0xfe
    assert program(it, 0x1000, image[:SECTOR]) == 4
    done = len(it.log)
    assert program(it, FLASH, image[:4]) == 3 and program(it, FLASH - 4, image[:8]) == 3 and it.call(at['EraseSector'], FLASH) == 3
    assert len(it.log) == done
    # The last sector
    assert it.call(at['EraseSector'], FLASH - 4) == 0 and program(it, FLASH - SECTOR, image[:SECTOR]) == 0
    assert it.flash[-SECTOR:] == image[:SECTOR]

    # A command that fails is reported, and the settings are written all the same
    it = chip()
    it.stat |= 0x70  # errors from before
    it.fail = 1
    assert it.call(at['EraseSector'], 0x400) == 1 and it.flash[0x40c] == 0xfe
    it.fail = len(it.log) + 1
    assert it.call(at['EraseSector'], 0x800) == 1
    it.fail = None
    assert it.call(at['EraseSector'], 0x800) == 0, 'an error is carried over'
    it.fail = len(it.log) + 3
    assert program(it, 0x800, image[:SECTOR]) == 1 and len(it.log) == it.fail
    print('the flash program: all as it should be on the chip made up')


def check_stuck(code, at):
    """It gives up on a flash that never finishes. Slow (some 16 million instructions), so not run each time"""
    it = Chip(code)
    it.call(at['Init'], 0, 0, 1)
    it.stuck = True
    assert it.call(at['EraseSector'], 0) == 2
