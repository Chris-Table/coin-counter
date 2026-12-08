// Saved counts live in IndexedDB, on this device only.
// A record: { createdAt, number, cents, image: Blob, coins, largest, threshold, manual }.
// Counts saved by version 1 have only createdAt, number and cents.

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('coin-counter', 2);
    req.onupgradeneeded = (event) => {
      const store = event.oldVersion < 1
        ? req.result.createObjectStore('counts', { autoIncrement: true })
        : req.transaction.objectStore('counts');
      store.createIndex('createdAt', 'createdAt');
      // Version 1 called the date "when". Rename it so old counts are kept.
      store.openCursor().onsuccess = (e) => {
        const cursor = e.target.result;
        if (!cursor) return;
        const { when, ...rest } = cursor.value;
        if (when) cursor.update({ ...rest, createdAt: when });
        cursor.continue();
      };
    };
    req.onsuccess = () => {
      req.result.onversionchange = () => req.result.close(); // let a newer tab upgrade
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('counts', mode);
    const req = action(tx.objectStore('counts'));
    tx.oncomplete = () => { db.close(); resolve(req.result); };
    // A full disk aborts the transaction.
    tx.onabort = () => { db.close(); reject(tx.error); };
  });
}

export const save = (entry) => run('readwrite', (s) => s.add(entry));
export const all = () => run('readonly', (s) => s.index('createdAt').getAll()); // oldest first
export const clear = () => run('readwrite', (s) => s.clear());
