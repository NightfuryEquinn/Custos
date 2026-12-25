/**
 * IndexedDB CRUD for the offline write queue, plus the coalescing rules
 * applied at enqueue time. See types.ts for the OutboxEntry shape and
 * engine.ts for how entries get drained.
 */

import { openCustosDb, STORES, reqAsPromise, txAsPromise } from "@/frontend/lib/pwa/idb";
import { TRUST_WINDOW_MS } from "@/frontend/auth/lib/session-trust";
import type { NewOutboxEntry, OutboxEntry } from "./types";
import { genericLabel, isFixedLabel, sealWith } from "./labels";

const STORE = STORES.outbox;

type Listener = () => void;
const listeners = new Set<Listener>();

/** Subscribe to "the outbox changed" — re-render, re-fetch, whatever. */
export function subscribeOutbox(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify(): void {
  for (const fn of listeners) fn();
}

/** All entries for an address, ordered by seq (the drain order). */
export async function listOutbox(address: string): Promise<OutboxEntry[]> {
  if (typeof indexedDB === "undefined") return [];
  try {
    const db = await openCustosDb();
    const tx = db.transaction(STORE, "readonly");
    const range = IDBKeyRange.bound(
      [address.toLowerCase(), -Infinity],
      [address.toLowerCase(), Infinity],
    );
    const entries = await reqAsPromise(tx.objectStore(STORE).index("address_seq").getAll(range));
    return (entries as OutboxEntry[]).sort((a, b) => a.seq - b.seq);
  } catch {
    return [];
  }
}

/** Highest seq currently stored for an address, or -1 if none. */
async function maxSeq(tx: IDBTransaction, address: string): Promise<number> {
  const range = IDBKeyRange.bound([address, -Infinity], [address, Infinity]);
  const cursor = await reqAsPromise(
    tx.objectStore(STORE).index("address_seq").openCursor(range, "prev"),
  );
  return cursor ? (cursor.value as OutboxEntry).seq : -1;
}

/**
 * Enqueue a new entry, applying the coalescing rules against whatever is
 * already pending for the same (entity, targetId):
 *  - a new update over a pending update → replace it (keep the old seq, so
 *    order among *other* entries doesn't shift), each encode call already
 *    produces the full-shape body, so the newest simply wins.
 *  - a real delete (no `overlayPatch`) over a pending create for the same id
 *    → drop both; the server never saw the create, so nothing needs
 *    deleting either.
 *  - a real delete over a pending update → drop the update, keep the delete.
 *  - a *soft* delete (carries `overlayPatch` — e.g. a scoped event delete
 *    that only trims the schedule, not a real removal) is NOT annihilated
 *    against a pending create: it isn't actually "delete this row", so
 *    dropping the create along with it would silently destroy a row the
 *    user never asked to remove. Falls through to the normal append path
 *    below like any other new entry; the caller is responsible for a
 *    `dependsOn` on the pending create's opId if one exists (see
 *    `deleteEventMutation` in useLedger.ts), so it can't fire before the
 *    row exists server-side if that create later fails permanently — strict
 *    seq order already handles the ordering in the non-failure case.
 *  - create followed later by an update → kept as two entries (different
 *    body shapes; folding one into the other risks silent field loss).
 * Never coalesces into an entry whose status is "inflight".
 */
export async function enqueueOutbox(entry: NewOutboxEntry): Promise<OutboxEntry> {
  const db = await openCustosDb();
  const tx = db.transaction(STORE, "readwrite");
  const store = tx.objectStore(STORE);
  const address = entry.address.toLowerCase();

  const existingForTarget = (
    await reqAsPromise(store.index("address").getAll(IDBKeyRange.only(address)))
  ).filter(
    (e): e is OutboxEntry =>
      (e as OutboxEntry).entity === entry.entity && (e as OutboxEntry).targetId === entry.targetId,
  );
  // claimNextOutboxEntry skips entries still waiting out a retry delay, so seq order alone
  // can't keep a later write on this row from overtaking its create; pin it explicitly.
  const create = existingForTarget.find((e) => e.op === "create");
  const createOpId = create?.opId;
  const withCreateDep = (deps: string[]): string[] =>
    createOpId && !deps.includes(createOpId) ? [...deps, createOpId] : deps;
  /* Behind a create that already failed, start blocked so retry/discard of the create
     releases or cascades this entry like any other dependent. */
  const blockedByCreate =
    create && (create.status === "failed" || create.status === "blocked")
      ? ({ status: "blocked", blockedBy: create.opId } satisfies Partial<OutboxEntry>)
      : undefined;

  if (entry.op === "delete" && !entry.overlayPatch) {
    const pendingCreate = existingForTarget.find(
      (e) => e.op === "create" && e.status !== "inflight",
    );
    if (pendingCreate) {
      // Never reached the server — drop the create and every queued update on it, and don't send the delete.
      for (const e of existingForTarget) {
        if (e.status !== "inflight") store.delete(e.opId);
      }
      await txAsPromise(tx);
      notify();
      return pendingCreate; // caller doesn't act on this; nothing was actually queued
    }
    for (const e of existingForTarget) {
      if (e.op === "update" && e.status !== "inflight") store.delete(e.opId);
    }
  } else if (entry.op === "update") {
    const pendingUpdate = existingForTarget.find(
      (e) => e.op === "update" && e.status !== "inflight",
    );
    if (pendingUpdate) {
      const merged: OutboxEntry = {
        ...pendingUpdate,
        request: entry.request,
        dependsOn: withCreateDep(entry.dependsOn),
        label: entry.label ?? pendingUpdate.label,
        labelEnc: entry.labelEnc ?? pendingUpdate.labelEnc,
        updatedAt: Date.now(),
      };
      // A failed update would never be sent again; the new body deserves a fresh try.
      if (pendingUpdate.status === "failed") {
        Object.assign(merged, {
          status: "pending",
          attempts: 0,
          nextAttemptAt: Date.now(),
          lastError: undefined,
          leaseUntil: undefined,
        } satisfies Partial<OutboxEntry>);
      }
      if (blockedByCreate) Object.assign(merged, blockedByCreate);
      store.put(merged);
      await txAsPromise(tx);
      notify();
      return merged;
    }
  }

  const seq = (await maxSeq(tx, address)) + 1;
  const now = Date.now();
  const stored: OutboxEntry = {
    ...entry,
    address,
    dependsOn: withCreateDep(entry.dependsOn),
    opId: crypto.randomUUID(),
    seq,
    status: "pending",
    attempts: 0,
    nextAttemptAt: now,
    createdAt: now,
    updatedAt: now,
    ...blockedByCreate,
  };
  store.put(stored);
  await txAsPromise(tx);
  notify();
  return stored;
}

/**
 * Whether the server cannot have seen this entry. One that was tried and got no answer may
 * already be saved there, and a replay of its id is ignored, so its body must not change.
 */
export const isUnsent = (entry: OutboxEntry) => entry.status === "pending" && !entry.lastError;

/**
 * Swap the body of an unsent entry, or drop the entry when `body` is null. Returns false,
 * changing nothing, if it was claimed or edited since `previous` was read.
 */
export async function replaceUnsentOutbox(previous: OutboxEntry, body: unknown): Promise<boolean> {
  const db = await openCustosDb();
  const tx = db.transaction(STORE, "readwrite");
  const store = tx.objectStore(STORE);
  const current = (await reqAsPromise(store.get(previous.opId))) as OutboxEntry | undefined;
  const unchanged =
    !!current &&
    isUnsent(current) &&
    JSON.stringify(current.request) === JSON.stringify(previous.request);
  if (unchanged) {
    if (body === null) store.delete(current.opId);
    else {
      store.put({
        ...current,
        request: { ...current.request, body },
        updatedAt: Date.now(),
      } satisfies OutboxEntry);
    }
  }
  await txAsPromise(tx);
  if (unchanged) notify();
  return unchanged;
}

/** Entries blocked on `opId` via the dependsOn cascade (see failOutboxPermanently). */
async function blockedOn(store: IDBObjectStore, opId: string): Promise<OutboxEntry[]> {
  return (
    (await reqAsPromise(store.index("status").getAll(IDBKeyRange.only("blocked")))) as OutboxEntry[]
  ).filter((e) => e.blockedBy === opId);
}

/**
 * Mark an entry's write confirmed by the server — remove it, and release
 * anything that was blocked waiting on it back to pending so the next drain
 * picks it up.
 */
export async function confirmOutbox(
  opId: string,
  beforeConfirm?: (tx: IDBTransaction) => Promise<void>,
): Promise<void> {
  const db = await openCustosDb();
  const tx = db.transaction(beforeConfirm ? [STORE, STORES.apiGets] : STORE, "readwrite");
  const completed = txAsPromise(tx);
  const store = tx.objectStore(STORE);
  try {
    if (beforeConfirm) await beforeConfirm(tx);
    store.delete(opId);
    for (const dep of await blockedOn(store, opId)) {
      store.put({
        ...dep,
        status: "pending",
        blockedBy: undefined,
        updatedAt: Date.now(),
      } satisfies OutboxEntry);
    }
    await completed;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      /* The transaction already aborted. */
    }
    await completed.catch(() => {});
    throw error;
  }
  notify();
}

/** Reschedule a retryable failure with backoff. */
export async function rescheduleOutbox(
  opId: string,
  error: { status?: number; message: string },
): Promise<void> {
  const db = await openCustosDb();
  const tx = db.transaction(STORE, "readwrite");
  const store = tx.objectStore(STORE);
  const existing = (await reqAsPromise(store.get(opId))) as OutboxEntry | undefined;
  if (!existing) {
    await txAsPromise(tx);
    return;
  }
  const attempts = existing.attempts + 1;
  const backoffMs = Math.min(60_000 * 2 ** (attempts - 1), 30 * 60_000);
  store.put({
    ...existing,
    status: "pending",
    attempts,
    nextAttemptAt: Date.now() + backoffMs,
    leaseUntil: undefined,
    lastError: { ...error, at: Date.now() },
    updatedAt: Date.now(),
  } satisfies OutboxEntry);
  await txAsPromise(tx);
  notify();
}

/**
 * Mark an entry permanently failed — the drain moves on, the user must act.
 * Anything still pending that depends on this opId (e.g. a fill queued
 * against a vehicle create that just failed) is cascaded to "blocked" rather
 * than fired at a parent that will never exist; it un-blocks automatically
 * once the user retries or discards the blocker (retryOutbox/discardOutbox
 * both flip status back to "pending", which the dependsOn check in
 * claimNextOutboxEntry re-evaluates on the next drain).
 */
export async function failOutboxPermanently(
  opId: string,
  error: { status?: number; message: string },
): Promise<void> {
  const db = await openCustosDb();
  const tx = db.transaction(STORE, "readwrite");
  const store = tx.objectStore(STORE);
  const existing = (await reqAsPromise(store.get(opId))) as OutboxEntry | undefined;
  if (!existing) {
    await txAsPromise(tx);
    return;
  }
  store.put({
    ...existing,
    status: "failed",
    leaseUntil: undefined,
    lastError: { ...error, at: Date.now() },
    updatedAt: Date.now(),
  } satisfies OutboxEntry);

  const dependents = (
    await reqAsPromise(store.index("address").getAll(IDBKeyRange.only(existing.address)))
  ).filter(
    (e): e is OutboxEntry =>
      (e as OutboxEntry).status === "pending" && (e as OutboxEntry).dependsOn.includes(opId),
  );
  for (const dep of dependents) {
    store.put({
      ...dep,
      status: "blocked",
      blockedBy: opId,
      updatedAt: Date.now(),
    } satisfies OutboxEntry);
  }

  await txAsPromise(tx);
  notify();
}

/**
 * User discards a permanently-failed entry. Unlike confirmOutbox, anything
 * blocked on it is cascade-failed rather than released — the operation it
 * depended on has been abandoned, not completed, so it can never succeed
 * either. The user sees it in the same retry/discard panel next.
 */
export async function discardOutbox(opId: string): Promise<void> {
  const db = await openCustosDb();
  const tx = db.transaction(STORE, "readwrite");
  const store = tx.objectStore(STORE);
  store.delete(opId);
  for (const dep of await blockedOn(store, opId)) {
    store.put({
      ...dep,
      status: "failed",
      blockedBy: undefined,
      lastError: { message: "A change this depended on was discarded.", at: Date.now() },
      updatedAt: Date.now(),
    } satisfies OutboxEntry);
  }
  await txAsPromise(tx);
  notify();
}

/** User asks to retry a permanently-failed entry. */
export async function retryOutbox(opId: string): Promise<void> {
  const db = await openCustosDb();
  const tx = db.transaction(STORE, "readwrite");
  const store = tx.objectStore(STORE);
  const existing = (await reqAsPromise(store.get(opId))) as OutboxEntry | undefined;
  if (!existing) {
    await txAsPromise(tx);
    return;
  }
  store.put({
    ...existing,
    status: "pending",
    nextAttemptAt: Date.now(),
    leaseUntil: undefined,
    blockedBy: undefined,
  } satisfies OutboxEntry);
  await txAsPromise(tx);
  notify();
}

/** Claim the lowest-seq pending entry ready to send, marking it inflight. */
export async function claimNextOutboxEntry(
  address: string,
  leaseMs = 60_000,
): Promise<OutboxEntry | null> {
  const db = await openCustosDb();
  const tx = db.transaction(STORE, "readwrite");
  const store = tx.objectStore(STORE);
  const now = Date.now();
  const range = IDBKeyRange.bound(
    [address.toLowerCase(), -Infinity],
    [address.toLowerCase(), Infinity],
  );
  const all = (
    (await reqAsPromise(store.index("address_seq").getAll(range))) as OutboxEntry[]
  ).sort((a, b) => a.seq - b.seq);

  const confirmedOrGone = new Set<string>(); // anything not in `all` is confirmed/gone
  const stillQueued = new Set(all.map((e) => e.opId));

  for (const e of all) {
    // A stale inflight lease (crashed drain, closed tab mid-request) is reclaimable.
    const eligible =
      (e.status === "pending" && e.nextAttemptAt <= now) ||
      (e.status === "inflight" && (e.leaseUntil ?? 0) < now);
    if (!eligible) continue;
    const blocked = e.dependsOn.some((dep) => stillQueued.has(dep) && !confirmedOrGone.has(dep));
    if (blocked) continue;

    const claimed: OutboxEntry = { ...e, status: "inflight", leaseUntil: now + leaseMs };
    store.put(claimed);
    await txAsPromise(tx);
    return claimed;
  }

  await txAsPromise(tx);
  return null;
}

/** Release a claimed entry back to pending without penalty (e.g. we went offline mid-claim). */
export async function releaseOutboxEntry(opId: string): Promise<void> {
  const db = await openCustosDb();
  const tx = db.transaction(STORE, "readwrite");
  const store = tx.objectStore(STORE);
  const existing = (await reqAsPromise(store.get(opId))) as OutboxEntry | undefined;
  if (existing) {
    store.put({ ...existing, status: "pending", leaseUntil: undefined } satisfies OutboxEntry);
  }
  await txAsPromise(tx);
}

/**
 * Replace readable labels on this account's queued entries with a fixed word. Entries
 * written by earlier versions carried the title or note the user typed, in plain text,
 * for as long as they stayed queued. The old text is kept as an encrypted `labelEnc` when
 * the ledger key is at hand (so the banner can still name the change) and dropped when it
 * is not. Only the label fields change: the request, ids and order are untouched, so
 * nothing waiting to sync is lost. Best-effort, run from the drain.
 */
export async function scrubOutboxLabels(
  address: string,
  key: CryptoKey | null = null,
): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  try {
    const db = await openCustosDb();
    const range = IDBKeyRange.bound(
      [address.toLowerCase(), -Infinity],
      [address.toLowerCase(), Infinity],
    );
    const readable = (
      (await reqAsPromise(
        db.transaction(STORE).objectStore(STORE).index("address_seq").getAll(range),
      )) as OutboxEntry[]
    ).filter((e) => e.label !== undefined && !isFixedLabel(e.label));
    if (!readable.length) return;

    /* Encrypt before opening the write transaction: it would close while awaiting this. */
    const sealed = new Map<string, string | undefined>();
    for (const e of readable) sealed.set(e.opId, key ? await sealWith(key, e.label!) : undefined);

    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    for (const old of readable) {
      /* Re-read: the entry may have been confirmed or changed while encrypting. */
      const current = (await reqAsPromise(store.get(old.opId))) as OutboxEntry | undefined;
      if (!current || current.label === undefined || isFixedLabel(current.label)) continue;
      store.put({
        ...current,
        label: genericLabel(current.entity),
        labelEnc: current.labelEnc ?? sealed.get(old.opId),
      } satisfies OutboxEntry);
    }
    await txAsPromise(tx);
    notify();
  } catch {
    /* ignore: a later drain tries again */
  }
}

/**
 * Drop `failed`/`blocked` entries older than the trust window — the same
 * bound `cipher-cache.ts` uses for its own entries, and for the same
 * reason: an entry still holds the request (ciphertext plus ids and dates)
 * at rest, and unlike the cache, the outbox had no TTL of its own. Never
 * touches `pending`/`inflight` (still actively queued to send) or anything
 * newer than the window (still visible in the retry/discard panel — see
 * OfflineBanner.tsx — for a user who might still act on it). Best-effort,
 * called opportunistically from the drain loop; never blocks a drain.
 */
export async function purgeStaleFailures(address: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  try {
    const db = await openCustosDb();
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const cutoff = Date.now() - TRUST_WINDOW_MS;
    const range = IDBKeyRange.bound(
      [address.toLowerCase(), -Infinity],
      [address.toLowerCase(), Infinity],
    );
    const stale = (
      (await reqAsPromise(store.index("address_seq").getAll(range))) as OutboxEntry[]
    ).filter((e) => (e.status === "failed" || e.status === "blocked") && e.updatedAt < cutoff);
    for (const e of stale) store.delete(e.opId);
    await txAsPromise(tx);
    if (stale.length) notify();
  } catch {
    /* ignore */
  }
}

/** Drop every entry for an address — sign-out, or after a successful rekey. */
export async function clearOutboxForAddress(address: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  try {
    const db = await openCustosDb();
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const range = IDBKeyRange.only(address.toLowerCase());
    const cursorReq = store.index("address").openCursor(range);
    await new Promise<void>((resolve, reject) => {
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (!cursor) return;
        cursor.delete();
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("outbox clear failed"));
    });
    notify();
  } catch {
    /* ignore */
  }
}
