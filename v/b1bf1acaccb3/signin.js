// Signing in to GitHub, for what cannot be done without: publishing a gist. The token is for gists only, ends
// after eight hours, and is kept for this tab only: other pages at the same address can read what a browser keeps for
// longer. Who is signed in to GitHub in this browser gets another one by a press. notes/GITHUB.md
import { SIGN_IN } from './config.js';
import { say } from './lang.js';

const API = 'https://api.github.com';
const KEPT = 'mcx-web-ide.github';
const TIME = 10 * 60e3; // for as long GitHub's code is good
const storage = globalThis.sessionStorage; // a worker has none

let start = null; // where to send somebody
/** @returns {Promise<boolean>} whether one can sign in here */
export async function canSignIn() {
  if (!SIGN_IN) return false;
  const response = await fetch(SIGN_IN).catch(() => null);
  start = response?.ok ? await response.json() : null;
  return start !== null;
}

/** @returns {{ token: string, until: number, login: string } | null} */
export function signedIn() {
  try {
    const now = JSON.parse(storage?.getItem(KEPT) ?? null);
    return now && now.until > Date.now() ? now : null;
  } catch { return null; }
}
export const signOut = () => storage?.removeItem(KEPT);

const url64 = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const random = () => url64(crypto.getRandomValues(new Uint8Array(32)));

/** What the window brings back, by way of signed-in.html */
function comesBack(state, signal) {
  const channel = new BroadcastChannel('mcx-web-ide.signin');
  return new Promise((resolve, reject) => {
    const stop = () => reject(Object.assign(new Error(say('publish.notSignedIn')), { name: 'AbortError' }));
    signal.addEventListener('abort', stop);
    setTimeout(stop, TIME);
    channel.onmessage = ({ data }) => {
      if (data?.state !== state) return; // of another tab
      if (data.code) resolve(data.code);
      else reject(new Error(say(data.error === 'access_denied' ? 'publish.denied' : 'publish.signInFailed', { error: data.error })));
    };
  }).finally(() => channel.close());
}

/** To be called by a press, as it opens a window. canSignIn() comes before @param {AbortSignal} signal */
export async function signIn(signal) {
  const [state, verifier] = [random(), random()];
  const challenge = url64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const address = `${start.authorize}&${new URLSearchParams({ state, code_challenge: challenge, code_challenge_method: 'S256' })}`;
  const back = comesBack(state, signal);
  if (!open(address, 'mcx-web-ide-github', 'popup,width=560,height=720')) { back.catch(() => {}); throw new Error(say('publish.noWindow')); }
  const code = await back;
  const response = await fetch(SIGN_IN, { method: 'POST', body: JSON.stringify({ code, verifier }) }).catch(() => { throw new Error(say('github.offline')); });
  const { token, seconds, error } = await response.json().catch(() => ({ error: response.status }));
  if (!token) throw new Error(say('publish.signInFailed', { error }));
  const { login } = await ask('/user', {}, token);
  storage.setItem(KEPT, JSON.stringify({ token, login, until: Date.now() + 1000 * ((seconds ?? 8 * 3600) - 60) }));
}

/** Asks GitHub as the one who is signed in @returns {Promise<object>} */
export async function ask(path, { method = 'GET', body = null } = {}, token = signedIn()?.token) {
  if (!token) throw new Error(say('publish.again'));
  const response = await fetch(API + path, {
    method, body: body && JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` },
  }).catch(() => { throw new Error(say('github.offline')); });
  if (response.ok) return response.json();
  if (response.status === 401) { signOut(); throw new Error(say('publish.again')); }
  const { message } = await response.json().catch(() => ({}));
  throw Object.assign(new Error(say('publish.refused', { error: message ?? response.status })), { status: response.status });
}
