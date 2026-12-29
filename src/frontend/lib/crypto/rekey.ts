/**
 * Re-encrypt all account ciphertext from a legacy ledger key to a Custos key.
 * Fails closed — callers must not mark migration complete if this throws.
 */

import { api } from "@/frontend/lib/api";
import { defaultSleep, retryAfterFromError } from "@/frontend/lib/category-transfer";
import { decryptJson, encryptJson } from "./e2ee";

/**
 * Re-encrypt one payload from oldKey to newKey. Null means the new key already opens it:
 * an earlier run got this far before it was interrupted, so the row needs no write.
 */
async function rewritePayload(
  oldKey: CryptoKey,
  newKey: CryptoKey,
  payload: string,
): Promise<string | null> {
  let secrets: unknown;
  try {
    secrets = await decryptJson<unknown>(oldKey, payload);
  } catch {
    await decryptJson<unknown>(newKey, payload);

    return null;
  }

  return encryptJson(newKey, secrets);
}

/** Run one API call, waiting out the server's rate limit as often as it asks. */
async function paced<T>(call: () => Promise<T>): Promise<T> {
  for (;;) {
    try {
      return await call();
    } catch (err) {
      const waitMs = retryAfterFromError(err);
      if (waitMs === null) throw err;
      await defaultSleep(waitMs);
    }
  }
}

/* A rate-limited read otherwise answers from the offline cache, which may be out of date. */
const FRESH = { fresh: true };

/** Page through every expense and rewrite payloads under `newKey`. */
async function rekeyExpenses(oldKey: CryptoKey, newKey: CryptoKey): Promise<void> {
  let before: string | undefined;
  let beforeId: string | undefined;
  let hasMore = true;

  while (hasMore) {
    const page = await paced(() => api.expenses.list({ limit: 100, before, beforeId }, FRESH));

    for (const wire of page.expenses) {
      if (wire.enc !== 1 || !wire.payload) continue;

      const payload = await rewritePayload(oldKey, newKey, wire.payload);
      if (payload) await paced(() => api.expenses.update(wire.id, { enc: 1, payload }));
    }

    hasMore = !!page.hasMore;
    before = page.nextBefore ?? undefined;
    beforeId = page.nextBeforeId ?? undefined;
  }
}

/** Page through every event and rewrite payloads under `newKey`. */
async function rekeyEvents(oldKey: CryptoKey, newKey: CryptoKey): Promise<void> {
  let before: string | undefined;
  let beforeId: string | undefined;
  let hasMore = true;

  while (hasMore) {
    const page = await paced(() => api.events.list({ limit: 100, before, beforeId }, FRESH));

    for (const wire of page.events) {
      if (wire.enc !== 1 || !wire.payload) continue;

      const payload = await rewritePayload(oldKey, newKey, wire.payload);
      if (payload) await paced(() => api.events.update(wire.id, { enc: 1, payload }));
    }

    hasMore = !!page.hasMore;
    before = page.nextBefore ?? undefined;
    beforeId = page.nextBeforeId ?? undefined;
  }
}

/** Page through vehicle fills and rewrite payloads under `newKey`. */
async function rekeyVehicleFills(oldKey: CryptoKey, newKey: CryptoKey): Promise<void> {
  let before: string | undefined;
  let beforeId: string | undefined;
  let hasMore = true;

  while (hasMore) {
    const page = await paced(() =>
      api.vehicles.fills.list({ limit: 100, before, beforeId }, FRESH),
    );

    for (const wire of page.fills) {
      if (wire.enc !== 1 || !wire.payload) continue;

      const payload = await rewritePayload(oldKey, newKey, wire.payload);
      if (payload) await paced(() => api.vehicles.fills.update(wire.id, { enc: 1, payload }));
    }

    hasMore = page.hasMore;
    before = page.nextBefore ?? undefined;
    beforeId = page.nextBeforeId ?? undefined;
  }
}

/**
 * Decrypt every encrypted entity with `oldKey` and write it back with `newKey`.
 * Throws on the first failure so the session can keep the old key.
 *
 * Safe to stop and run again. `keyDecryptsLedger` (unlock.ts) decides whether an account
 * has moved by opening its first wallet, or its categories when no wallet is encrypted, so
 * those are written last: until everything else has moved, the next unlock starts this again.
 */
export async function rekeyLedgerToCustos(oldKey: CryptoKey, newKey: CryptoKey): Promise<void> {
  await rekeyExpenses(oldKey, newKey);
  await rekeyEvents(oldKey, newKey);

  const { todoLists } = await paced(() => api.todoLists.list(FRESH));

  for (const wire of todoLists) {
    if (wire.enc !== 1 || !wire.payload) continue;

    const payload = await rewritePayload(oldKey, newKey, wire.payload);
    if (payload) await paced(() => api.todoLists.update(wire.id, { enc: 1, payload }));
  }

  const { capitalPlans } = await paced(() => api.capitalPlans.list(FRESH));

  for (const wire of capitalPlans) {
    if (wire.enc !== 1 || !wire.payload) continue;

    const payload = await rewritePayload(oldKey, newKey, wire.payload);
    if (payload) await paced(() => api.capitalPlans.update(wire.id, { enc: 1, payload }));
  }

  const { vehicles } = await paced(() => api.vehicles.list(FRESH));

  for (const wire of vehicles) {
    if (wire.enc !== 1 || !wire.payload) continue;

    const payload = await rewritePayload(oldKey, newKey, wire.payload);
    if (payload) await paced(() => api.vehicles.update(wire.id, { enc: 1, payload }));
  }

  await rekeyVehicleFills(oldKey, newKey);

  const { routines } = await paced(() => api.daily.routines.list(FRESH));

  for (const wire of routines) {
    if (wire.enc !== 1 || !wire.payload) continue;

    const payload = await rewritePayload(oldKey, newKey, wire.payload);
    if (!payload) continue;
    await paced(() =>
      api.daily.routines.update(wire.id, {
        enc: 1,
        payload,
        reminder: wire.reminder,
        quest: wire.quest,
      }),
    );
  }

  /* A nudge's timing and push copy are plaintext columns the PATCH replaces as a whole,
     so they are sent back exactly as stored beside the rewritten ciphertext. */
  const { nudges } = await paced(() => api.nudges.list(FRESH));

  for (const wire of nudges) {
    if (wire.enc !== 1 || !wire.payload) continue;

    const payload = await rewritePayload(oldKey, newKey, wire.payload);
    if (!payload) continue;
    await paced(() =>
      api.nudges.update(wire.id, {
        enc: 1,
        payload,
        enabled: wire.enabled,
        everyMin: wire.everyMin,
        windowStart: wire.windowStart,
        windowEnd: wire.windowEnd,
        times: wire.times ?? null,
        notifyDetails: wire.notifyDetails ?? null,
        metOn: wire.metOn ?? null,
      }),
    );
  }

  for (const row of nudges) {
    let cursor: string | undefined;
    do {
      const page = await paced(() => api.nudges.checkIns(row.id, { cursor }, FRESH));
      for (const event of page.events) {
        const payload = await rewritePayload(oldKey, newKey, event.payload);
        if (payload) await paced(() => api.nudges.rekeyCheckIn({ ...event, payload }));
      }
      cursor = page.cursor ?? undefined;
    } while (cursor);
  }

  /* Completions are rewritten through the same idempotent set-state the app uses,
     so each stays on its routine and period. */
  const { completions } = await paced(() => api.daily.completions.list(FRESH));

  for (const wire of completions) {
    if (wire.enc !== 1 || !wire.payload) continue;

    const payload = await rewritePayload(oldKey, newKey, wire.payload);
    if (!payload) continue;
    await paced(() =>
      api.daily.completions.put({
        routineId: wire.routineId,
        period: wire.period,
        reminderDone: wire.reminderDone,
        enc: 1,
        payload,
      }),
    );
  }

  /* The write replaces a record as a whole, so its day and reminder columns go back unchanged. */
  const { records } = await paced(() => api.health.list(FRESH));
  const moved = await Promise.all(
    records.map(async ({ id, day, payload, reminder, reminderDone }) => ({
      id,
      day,
      enc: 1 as const,
      payload: (await rewritePayload(oldKey, newKey, payload)) ?? payload,
      reminder,
      reminderDone,
    })),
  );
  await paced(() => api.health.putAll(moved));

  const categories = await paced(() => api.categories.list(FRESH));

  if (categories.enc === 1 && categories.payload) {
    const payload = await rewritePayload(oldKey, newKey, categories.payload);
    if (payload) await paced(() => api.categories.update({ enc: 1, payload }));
  }

  const { wallets } = await paced(() => api.wallets.list(FRESH));

  /* Reversed: the first wallet is the one the next unlock tests. */
  for (const wire of [...wallets].reverse()) {
    if (wire.enc !== 1 || !wire.payload) continue;

    const payload = await rewritePayload(oldKey, newKey, wire.payload);
    if (payload) await paced(() => api.wallets.update(wire.id, { enc: 1, payload }));
  }
}
