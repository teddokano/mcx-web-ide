// The folders on the computer that somebody has let this page use, kept over a reload: only this storage of
// the browser can do that. Whether they may still be used is asked anew. By the id of a program: agent.js; PLACE: place.js

export const PLACE = '*';

let store = null;
const open = () => store ??= new Promise((resolve, reject) => {
  const request = indexedDB.open('mcx-web-ide', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('folders');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => { store = null; reject(request.error); };
});

/** @param {'readonly' | 'readwrite'} mode @param {(store: IDBObjectStore) => IDBRequest} work */
export async function folders(mode, work) {
  const transaction = (await open()).transaction('folders', mode);
  const request = work(transaction.objectStore('folders'));
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = transaction.onerror = () => reject(transaction.error);
  });
}
