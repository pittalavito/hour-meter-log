// Thin promise wrapper around IndexedDB: the only file that knows how data is stored.
const DB_NAME = 'hour-meter-log';
const DB_VERSION = 1;
export const STORES = ['readings', 'vehicles', 'photos', 'settings'];

export function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => STORES.forEach((name) => request.result.createObjectStore(name));
    request.onsuccess = () => resolve(wrap(request.result));
    request.onerror = () => reject(request.error);
  });
}

function wrap(db) {
  const run = (storeName, mode, operation) =>
    new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const request = operation(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });

  return {
    get: (store, key) => run(store, 'readonly', (s) => s.get(key)),
    put: (store, key, value) => run(store, 'readwrite', (s) => s.put(value, key)),
    delete: (store, key) => run(store, 'readwrite', (s) => s.delete(key)),
    clear: (store) => run(store, 'readwrite', (s) => s.clear()),
    async entries(store) {
      const [keys, values] = await Promise.all([
        run(store, 'readonly', (s) => s.getAllKeys()),
        run(store, 'readonly', (s) => s.getAll()),
      ]);
      return keys.map((key, i) => [key, values[i]]);
    },
  };
}

/** Same interface, in memory: used when the browser refuses to store data, and by the tests. */
export function createMemoryDb() {
  const stores = Object.fromEntries(STORES.map((name) => [name, new Map()]));
  return {
    get: async (store, key) => stores[store].get(key),
    put: async (store, key, value) => void stores[store].set(key, value),
    delete: async (store, key) => void stores[store].delete(key),
    clear: async (store) => stores[store].clear(),
    entries: async (store) => [...stores[store]],
  };
}
