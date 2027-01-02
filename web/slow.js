// Edge can protect itself by not translating the code of pages into that of the processor ("Enhance your security on the
// web"; for sites that somebody seldom visits it is often on). The compiler, which is WebAssembly, is then interpreted: a
// build that takes 4 s took 32.5 s (2027-01-02). The browser does not say so, but a small loop shows it

const LOOP = [1, 1, 127, 3, 64, 32, 1, 65, 31, 108, 32, 0, 106, 33, 1, 32, 0, 65, 1, 107, 34, 0, 13, 0, 11, 32, 1, 11]; // do { sum = sum * 31 + n } while (--n)
const CODE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 6, 1, 96, 1, 127, 1, 127, 3, 2, 1, 0, 7, 5, 1, 1, 102, 0, 0, 10, LOOP.length + 2, 1, LOOP.length, ...LOOP]);
const ROUNDS = 300_000;
const SLOW = 6; // ns: 1 on a fast computer, 2 before V8 has done its best with it, 4 with much else going on

let least = null;
/** How long a round of it takes, in ns. It is done within a few ms, and only once */
export function roundTime() {
  if (least !== null) return least;
  try {
    const loop = new WebAssembly.Instance(new WebAssembly.Module(CODE)).exports.f;
    least = Infinity;
    for (let i = 0; i < 10 && least > SLOW / 2; i++) { // the shortest: something else may have been in the way
      const since = performance.now();
      loop(ROUNDS);
      least = Math.min(least, (performance.now() - since) * 1e6 / ROUNDS);
    }
  } catch { least = 0; }
  return least;
}

/** Whether it is that setting of Edge: of another browser it is not known what could be done */
export const slowEdge = () => Boolean(navigator.userAgentData?.brands.some((b) => b.brand === 'Microsoft Edge')) && roundTime() > SLOW;
