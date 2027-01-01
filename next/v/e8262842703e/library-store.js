// The browser's own storage (IndexedDB) for libraries: "libraries" has their files, "objects" what
// has been compiled of them, "index" the list of Arduino's Library Manager.

let opened = null;

function open() {
  return opened ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('libraries', 1);
    request.onupgradeneeded = () => { for (const name of ['libraries', 'objects', 'index']) request.result.createObjectStore(name); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { opened = null; reject(request.error); };
  });
}

async function access(store, mode, work) {
  const transaction = (await open()).transaction(store, mode);
  const request = work(transaction.objectStore(store));
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = transaction.onerror = () => reject(transaction.error);
  });
}

export const get = (store, key) => access(store, 'readonly', (s) => s.get(key));
export const has = (store, key) => access(store, 'readonly', (s) => s.count(key)).then((n) => n > 0);
export const put = (store, key, value) => access(store, 'readwrite', (s) => s.put(value, key));
