/**
 * Shared IndexedDB connection for everything the app stores locally per
 * account: the ciphertext read cache (`cipher-cache.ts`) and the offline
 * write queue (`@/frontend/lib/sync`). One database, not two — confirming a
 * queued write and refreshing its matching cached-GET row needs to happen
 * in one atomic transaction, and a sign-out/rekey wipe needs to clear both
 * stores as a single operation rather than two connections that could race.
 */

import { OLD_DB_NAME } from "@/frontend/lib/old-name";

export const DB_NAME = "hushkeibo-cache";
/* v2 added the api-gets `updatedAt` index; v3 added the `outbox` store; v4 added `unlock`;
   v5 added `personalization` (7.0.0 Suggestions); v6 deletes it. Never lower this. */
export const DB_VERSION = 6;

export const STORES = {
  apiGets: "api-gets",
  outbox: "outbox",
  unlock: "unlock",
} as const;

/* Rows worth keeping from the old database. Its cached reads are downloaded again instead. */
const KEPT_STORES = [STORES.outbox, STORES.unlock];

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

/**
 * Open the database from when the app was called Custos, or null when there is none. One version
 * above the last it ever had: the upgrade makes every tab still on the old app let go of it
 * first, so none can add a change after the rows are read.
 */
function openOldDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(OLD_DB_NAME, DB_VERSION + 1);
    req.onupgradeneeded = (event) => {
      /* Never existed: undo the creation. */
      if (event.oldVersion === 0) req.transaction!.abort();
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onblocked = () => {
      /* It may still open later; do not hold on to it then. */
      req.onsuccess = () => req.result.close();
      reject(new Error("Old database is in use"));
    };
    req.onerror = () => {
      if (req.error?.name === "AbortError") resolve(null);
      else reject(req.error ?? new Error("Old database could not be opened"));
    };
  });
}

/**
 * Move unsynced changes and the stay-unlocked key out of the old database, then delete it.
 * The delete comes only after the rows are saved, so an interrupted move simply runs again.
 */
async function adoptOldDb(db: IDBDatabase): Promise<void> {
  const old = await openOldDb();
  if (!old) return;

  try {
    const stores = KEPT_STORES.filter((name) => old.objectStoreNames.contains(name));
    if (stores.length) {
      const read = old.transaction(stores);
      const rows = await Promise.all(
        stores.map((name) => reqAsPromise(read.objectStore(name).getAll())),
      );
      const tx = db.transaction(stores, "readwrite");
      stores.forEach((name, i) => rows[i]!.forEach((row) => tx.objectStore(name).put(row)));
      await txAsPromise(tx);
    }
  } finally {
    old.close();
  }
  indexedDB.deleteDatabase(OLD_DB_NAME);
}

/** Open (or reuse) the shared database connection. */
export function openAppDb(): Promise<IDBDatabase> {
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
        /* A failed move leaves the old database as it was; the next start tries again. */
        void adoptOldDb(db)
          .catch(() => {})
          .then(() => resolve(db));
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
