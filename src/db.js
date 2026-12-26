// The browser's database (IndexedDB). Much more fits than in localStorage,
// which is what is needed when the infinite world starts saving changes.
const NAME = 'pueblo-brotes';
const STORES = {
  accounts: { keyPath: 'id' },
  saves: { keyPath: 'accountId' },
  chunks: {},   // the player's changes in each chunk of the world (since phase 2)
  vaults: {},   // each account's encrypted saved game (as <user>-miniverse-data.enc), per user
};
let opening = null;

// Opens the database and creates the missing tables (if any is missing, it bumps the version to be able to create it)
function openVersion(version) {
  return new Promise((resolve, reject) => {
    const req = version ? indexedDB.open(NAME, version) : indexedDB.open(NAME);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const [name, opts] of Object.entries(STORES)) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, opts);
    };
    req.onsuccess = () => {
      const db = req.result;
      // If another tab needs to update the database, we close this connection so as not to block it
      db.onversionchange = () => { db.close(); opening = null; };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
}
function open() {
  opening ||= openVersion().then(db => {
    if (Object.keys(STORES).every(n => db.objectStoreNames.contains(n))) return db;
    const next = db.version + 1;
    db.close();
    return openVersion(next);
  });
  return opening;
}

async function run(store, mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = action(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

const prefixRange = prefix => IDBKeyRange.bound(prefix, prefix + '￿');

export const db = {
  get: (store, key) => run(store, 'readonly', s => s.get(key)),
  put: (store, value, key) => run(store, 'readwrite', s => s.put(value, key)),
  del: (store, key) => run(store, 'readwrite', s => s.delete(key)),
  count: store => run(store, 'readonly', s => s.count()),
  // All the entries whose key starts with `prefix`, as [key, value]
  async entries(store, prefix) {
    const out = [];
    await run(store, 'readonly', s => {
      const req = s.openCursor(prefixRange(prefix));
      req.onsuccess = () => { const c = req.result; if (c) { out.push([c.key, c.value]); c.continue(); } };
      return req;
    });
    return out;
  },
  // Several operations in one transaction: all of them or none. action(store, range(prefix)) asks for them (also from the
  // onsuccess of its own requests)
  async batch(store, action) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error || new Error('IndexedDB: aborted'));   // (a request that fails aborts it too)
      try { action(tx.objectStore(store), prefixRange); } catch (e) { reject(e); try { tx.abort(); } catch { /* (already) */ } }
    });
  },
  delPrefix: (store, prefix) => run(store, 'readwrite', s => s.delete(prefixRange(prefix))),
};
