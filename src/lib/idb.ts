// A tiny IndexedDB wrapper for the saved session. Every call is wrapped: storage
// can be blocked or full (private windows, strict settings), and the app must
// work the same without it, so nothing here ever throws. No library, no schema
// beyond one key.

const DB = "verbatim";
const STORE = "session";
const KEY = "last";

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function request<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return open().then(
    (db) =>
      new Promise<T | null>((resolve) => {
        if (!db) return resolve(null);
        try {
          const tx = db.transaction(STORE, mode);
          const req = run(tx.objectStore(STORE));
          tx.oncomplete = () => {
            db.close();
            resolve(req.result ?? null);
          };
          tx.onerror = tx.onabort = () => {
            db.close();
            resolve(null);
          };
        } catch {
          db.close();
          resolve(null);
        }
      }),
  );
}

export async function saveRecord(value: unknown): Promise<boolean> {
  try {
    const db = await open();
    if (!db) return false;
    return await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(value, KEY);
        tx.oncomplete = () => (db.close(), resolve(true));
        tx.onerror = tx.onabort = () => (db.close(), resolve(false));
      } catch {
        db.close();
        resolve(false);
      }
    });
  } catch {
    return false;
  }
}

export const loadRecord = (): Promise<unknown | null> => request("readonly", (s) => s.get(KEY));
export const deleteRecord = async (): Promise<void> => void (await request("readwrite", (s) => s.delete(KEY)));
