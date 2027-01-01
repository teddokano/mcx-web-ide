// The timers of a page that is behind others are slowed down: to once a second, and after a while to once a minute.
// With an AI at work in another window that is the usual case. Those of a worker are not slowed down
let clock = null;
let waits = 0;
const waiting = new Map();

/** @returns {Promise<void>} */
export function pause(ms) {
  clock ??= Object.assign(new Worker(URL.createObjectURL(new Blob(['onmessage = ({ data: [id, ms] }) => setTimeout(() => postMessage(id), ms)'], { type: 'text/javascript' }))), {
    onmessage({ data }) { waiting.get(data)?.(); waiting.delete(data); },
  });
  return new Promise((done) => { waiting.set(++waits, done); clock.postMessage([waits, ms]); });
}

let works = 0;
let restore = null;
/**
 * While this goes on, setTimeout() is not slowed down either: for probe-rs, which waits with that
 * @template T @param {() => Promise<T>} work @returns {Promise<T>}
 */
export async function awake(work) {
  const { setTimeout: set, clearTimeout: clear } = window;
  if (!works++) {
    const open = new Set();
    window.setTimeout = (does, ms = 0, ...rest) => {
      const once = () => { if (open.delete(id)) { clear.call(window, id); does(...rest); } };
      const id = set.call(window, once, ms);
      open.add(id);
      if (document.hidden) pause(ms).then(once);
      return id;
    };
    window.clearTimeout = (id) => { open.delete(id); clear.call(window, id); };
    restore = () => { window.setTimeout = set; window.clearTimeout = clear; };
  }
  try { return await work(); } finally { if (!--works) restore(); }
}
