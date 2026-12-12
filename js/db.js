// Тонка обгортка над IndexedDB. Без DOM — використовується і в service worker.

export const DB_NAME = 'ritm';
export const DB_VERSION = 1;
export const COLLECTIONS = ['phases', 'goals', 'categories', 'tasks', 'routines', 'days', 'ideas', 'journal', 'reminders'];
const STORES = ['kv', ...COLLECTIONS];

export function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s)) {
          db.createObjectStore(s, { keyPath: s === 'kv' ? 'key' : 'id' });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('База даних заблокована іншою вкладкою.'));
  });
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Транзакцію скасовано'));
  });
}

function reqP(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function getAll(db, store) {
  const tx = db.transaction(store, 'readonly');
  return reqP(tx.objectStore(store).getAll());
}

export async function put(db, store, value) {
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(value);
  return done(tx);
}

export async function putMany(db, store, values) {
  const tx = db.transaction(store, 'readwrite');
  const os = tx.objectStore(store);
  for (const v of values) os.put(v);
  return done(tx);
}

export async function del(db, store, key) {
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(key);
  return done(tx);
}

export async function kvGet(db, key) {
  const tx = db.transaction('kv', 'readonly');
  const row = await reqP(tx.objectStore('kv').get(key));
  return row ? row.value : undefined;
}

export async function kvSet(db, key, value) {
  return put(db, 'kv', { key, value });
}

/** Атомарно замінює всі дані (для імпорту та першого заповнення). */
export async function replaceAll(db, data) {
  const tx = db.transaction(STORES, 'readwrite');
  for (const s of STORES) tx.objectStore(s).clear();
  if (data.settings) tx.objectStore('kv').put({ key: 'settings', value: data.settings });
  if (data.meta) for (const [k, v] of Object.entries(data.meta)) tx.objectStore('kv').put({ key: 'meta:' + k, value: v });
  for (const c of COLLECTIONS) {
    for (const item of (data[c] || [])) tx.objectStore(c).put(item);
  }
  return done(tx);
}

export async function readEverything(db) {
  const out = {};
  for (const c of COLLECTIONS) out[c] = await getAll(db, c);
  const kv = await getAll(db, 'kv');
  out.settings = kv.find((r) => r.key === 'settings')?.value || null;
  out.meta = {};
  for (const r of kv) if (r.key.startsWith('meta:')) out.meta[r.key.slice(5)] = r.value;
  return out;
}
