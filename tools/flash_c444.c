// The program that probe-rs puts into the RAM of the MCXC444 to erase and write its flash: made into
// web/mcxc444.yaml by tools/make_ftfa.py. Written from the reference manual (MCX C44X RM, chapter 46, FTFA).
//
// The 16 bytes at 0x400 are the chip's settings after a reset. Erased, they mean "secured": the debug port
// then reaches nothing, and only erasing the whole chip opens it again. So as soon as the sector with them has
// been erased, the word that keeps the chip open is written, before anything else can go wrong.
#include <stdint.h>

#define REG8(a) (*(volatile uint8_t *)(a))
#define REG32(a) (*(volatile uint32_t *)(a))
#define FSTAT REG8(0x40020000)   // CCIF 0x80: done; RDCOLERR 0x40, ACCERR 0x20, FPVIOL 0x10, MGSTAT0 0x01: errors
#define FCCOB REG32(0x40020004)  // the command and its address: FCCOB0 is the highest byte
#define FDATA REG32(0x40020008)  // FCCOB4 to 7: as the word lies in the flash
#define COPC REG32(0x40048100)   // the watchdog. Can be written once after a reset
#define PLACR REG32(0xF000300C)  // the flash cache

enum { FLASH = 0x40000, SECTOR = 0x400, OPEN_AT = 0x40C };
enum { FAILED = 1, STUCK = 2, OUTSIDE = 3, NOT_ERASED = 4, LOCKS = 5 };
static const uint32_t OPEN = 0xFFFF3BFE;  // FSEC 0xFE: not secured; FOPT 0x3B, as the core has it

// All of it runs from RAM: the flash cannot be read while it works
static int command(uint32_t what) {
  uint32_t left = 2000000;
  while (!(FSTAT & 0x80)) if (!--left) return STUCK;
  FSTAT = 0x70;  // clears the errors of the last one
  FCCOB = what;
  FSTAT = 0x80;  // starts it
  left = 2000000;
  while (!(FSTAT & 0x80)) if (!--left) return STUCK;
  return FSTAT & 0x71 ? FAILED : 0;
}

static int word(uint32_t at, uint32_t value) {
  FDATA = value;
  return command(0x06000000 | at);  // Program Longword
}

int Init(uint32_t address, uint32_t clock, uint32_t what) {
  COPC = 0;  // or it would reset the chip after about a second
  PLACR |= 0x8000 | 0x2000 | 0x400;  // no speculation, no cache, and what is in it is dropped: to read what is there now
  return 0;
}

int UnInit(uint32_t what) { return 0; }

int EraseSector(uint32_t at) {
  if (at >= FLASH) return OUTSIDE;
  at &= ~(SECTOR - 1);
  int bad = command(0x09000000 | at);  // Erase Flash Sector
  if (at == (OPEN_AT & ~(SECTOR - 1))) {
    int worse = word(OPEN_AT, OPEN);  // even after a failure: the sector may be erased all the same
    if (!bad) bad = worse;
  }
  return bad;
}

int ProgramPage(uint32_t at, uint32_t size, const uint32_t *from) {
  if (at >= FLASH || size > FLASH - at || at & 3) return OUTSIDE;
  for (uint32_t end = at + ((size + 3) & ~3u); at < end; at += 4) {
    uint32_t value = *from++, now = REG32(at);
    if (at == OPEN_AT && value != OPEN) return LOCKS;
    if (value == now) continue;  // nothing to do; and a word may be written only once after it was erased
    if (now != 0xFFFFFFFF) return NOT_ERASED;
    int bad = word(at, value);
    if (bad) return bad;
  }
  return 0;
}
