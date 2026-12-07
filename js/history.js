// Saved counts live in IndexedDB, on this device only.

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('coin-counter', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('counts', { autoIncrement: true });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('counts', mode);
    const req = action(tx.objectStore('counts'));
    tx.oncomplete = () => { db.close(); resolve(req.result); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export const save = (entry) => run('readwrite', (s) => s.add(entry));
export const all = () => run('readonly', (s) => s.getAll());
export const clear = () => run('readwrite', (s) => s.clear());
