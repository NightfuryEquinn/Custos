/**
 * Shared IndexedDB connection for everything the app stores locally per
 * account: the ciphertext read cache (`cipher-cache.ts`) and the offline
 * write queue (`@/frontend/lib/sync`). One database, not two — confirming a
 * queued write and refreshing its matching cached-GET row needs to happen
 * in one atomic transaction, and a sign-out/rekey wipe needs to clear both
 * stores as a single operation rather than two connections that could race.
 */

/** Keeps the old app name: a new name would leave unsynced changes behind in the old database. */
export const DB_NAME = "custos-cache";
/* v2 added the api-gets `updatedAt` index; v3 added the `outbox` store; v4 added `unlock`;
   v5 added `personalization` (7.0.0 Suggestions); v6 deletes it. Never lower this. */
export const DB_VERSION = 6;

export const STORES = {
  apiGets: "api-gets",
  outbox: "outbox",
  unlock: "unlock",
} as const;

let sharedDb: Promise<IDBDatabase> | null = null;

function upgrade(db: IDBDatabase, tx: IDBTransaction): void {
  if (db.objectStoreNames.contains("personalization")) db.deleteObjectStore("personalization");
  const apiGets = db.objectStoreNames.contains(STORES.apiGets)
    ? tx.objectStore(STORES.apiGets)
    : db.createObjectStore(STORES.apiGets, { keyPath: "key" });
  if (!apiGets.indexNames.contains("address")) {
    apiGets.createIndex("address", "address", { unique: false });
  }
  if (!apiGets.indexNames.contains("updatedAt")) {
    apiGets.createIndex("updatedAt", "updatedAt", { unique: false });
  }

  const outbox = db.objectStoreNames.contains(STORES.outbox)
    ? tx.objectStore(STORES.outbox)
    : db.createObjectStore(STORES.outbox, { keyPath: "opId" });
  if (!outbox.indexNames.contains("address")) {
    outbox.createIndex("address", "address", { unique: false });
  }
  if (!outbox.indexNames.contains("address_seq")) {
    outbox.createIndex("address_seq", ["address", "seq"], { unique: false });
  }
  if (!outbox.indexNames.contains("status")) {
    outbox.createIndex("status", "status", { unique: false });
  }

  if (!db.objectStoreNames.contains(STORES.unlock)) {
    db.createObjectStore(STORES.unlock, { keyPath: "address" });
  }
}

/** Open (or reuse) the shared database connection. */
export function openCustosDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB unavailable"));
  }
  if (!sharedDb) {
    sharedDb = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      let settled = false;
      req.onupgradeneeded = () => upgrade(req.result, req.transaction!);
      req.onsuccess = () => {
        const db = req.result;
        if (settled) {
          db.close();

          return;
        }
        settled = true;
        db.onversionchange = () => {
          db.close();
          sharedDb = null;
        };
        db.onclose = () => {
          sharedDb = null;
        };
        resolve(db);
      };
      req.onblocked = () => {
        if (settled) return;
        settled = true;
        sharedDb = null;
        reject(new Error("IndexedDB open blocked"));
      };
      req.onerror = () => {
        if (settled) return;
        settled = true;
        sharedDb = null;
        reject(req.error ?? new Error("IndexedDB open failed"));
      };
    });
  }

  return sharedDb;
}

/** Wrap an IDBRequest as a Promise. */
export function reqAsPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

/** Wrap an IDBTransaction's completion as a Promise. */
export function txAsPromise(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}
