import type { Db } from "mongodb";
import { COLLECTIONS } from "./collections";

/**
 * Ensure Mongo indexes for the current schema (accountId ownership).
 *
 * Run at build time (`bun run db:indexes`, wired into the Vercel build
 * command) rather than per-request: this used to run inside connectDb() on
 * every cold serverless isolate, paying 13 serial dropIndex round trips
 * (the address-keyed legacy indexes below, all long since dropped for real
 * — every one of them now just throws and is caught) plus ~25 createIndex
 * calls before that isolate's first request could be served.
 *
 * The legacy address-keyed drops this used to carry are gone — if that
 * migration ever needs repeating, add the drops back temporarily.
 */
export async function ensureIndexes(db: Db): Promise<void> {
  /* Replaced in 11.6.0. The first has the same keys as the smaller one below, so it goes first. */
  const drop = (collection: string, name: string) =>
    db
      .collection(collection)
      .dropIndex(name)
      .catch(() => undefined);
  await drop(COLLECTIONS.expenses, "lastScannedAt_1__id_1");
  await drop(COLLECTIONS.events, "events_notify_true");
  /* Meal and workout reminders ended in 11.8.0. */
  await drop(COLLECTIONS.healthRecords, "nextReminderAt_1");
  await drop(COLLECTIONS.healthRecords, "reminderDone.day_1");

  await Promise.all([
    db.collection(COLLECTIONS.users).createIndex({ address: 1 }, { unique: true }),
    db.collection(COLLECTIONS.ledgerProfiles).createIndex({ accountId: 1 }, { unique: true }),
    /* unique: two racing check-then-act inserts (migrateLegacyData in
       routes/wallets.ts, or a queue drain landing at the same moment as a
       page load) both seeing zero wallets previously produced two rows both
       flagged isDefault — this constrains it to one per account. If the
       database already holds duplicates, this index build fails — dedupe
       them (keep one wallet flagged isDefault per account) before deploying. */
    db.collection(COLLECTIONS.financialWallets).createIndex(
      { accountId: 1, isDefault: 1 },
      {
        unique: true,
        partialFilterExpression: { isDefault: true },
      },
    ),
    db.collection(COLLECTIONS.categoryTaxonomies).createIndex({ accountId: 1 }, { unique: true }),
    db.collection(COLLECTIONS.expenses).createIndex({ accountId: 1, walletId: 1, date: -1 }),
    db.collection(COLLECTIONS.expenses).createIndex({ accountId: 1, date: -1 }),
    db.collection(COLLECTIONS.expenses).createIndex({ accountId: 1, recurring: 1, date: -1 }),
    /* Releasing a deleted plan's deposits filters on this; partial because most
       expenses carry no plan. */
    db.collection(COLLECTIONS.expenses).createIndex(
      { accountId: 1, capitalPlanId: 1 },
      {
        name: "capital_plan_assignment",
        partialFilterExpression: { capitalPlanId: { $exists: true } },
      },
    ),
    /* Dedupe for cron materialization (legacy plaintext series). unique: the
       cron lock in recurring-expenses.ts stops two runs from overlapping in
       this process, but this is the backstop against any other path (a
       second deploy region, a manual trigger racing the schedule) inserting
       the same occurrence twice. If the database already holds duplicate
       occurrences, this index build fails — dedupe them (keep one row per
       series+date) before deploying.
       `sub: {$exists: true}` matters here, not just documentation: an
       encrypted document carries neither `sub` nor `note` (see the "Legacy
       plaintext fields" comment in schemas/expense.ts and the enc-branched
       insert in recurring-expenses.ts — the two shapes are mutually
       exclusive by construction, every current write path sets one or the
       other, never both), so without this filter the index would also
       cover encrypted docs and — since two unrelated encrypted series on
       the same wallet+date both index as `sub:null, note:null` — collide
       two legitimate different series into one unique key. Encrypted docs
       are deduped by the seriesKey index below instead. (Written as
       `sub: {$exists: true}` rather than `enc: {$ne: 1}`: MongoDB partial
       filter expressions don't support $ne — it desugars to $not, which
       isn't allowed there — only a fixed set including $eq/$exists(true)/
       $gt/$gte/$lt/$lte/$type/$in and top-level $and of those.) */
    db.collection(COLLECTIONS.expenses).createIndex(
      { accountId: 1, walletId: 1, sub: 1, note: 1, recurring: 1, date: 1 },
      {
        name: "recurring_occurrence_lookup",
        unique: true,
        partialFilterExpression: {
          recurring: { $in: [true, "monthly", "quarterly", "yearly"] },
          walletId: { $exists: true },
          sub: { $exists: true },
        },
      },
    ),
    /* Dedupe for encrypted recurring series — see the plaintext index above. */
    db.collection(COLLECTIONS.expenses).createIndex(
      { accountId: 1, walletId: 1, seriesKey: 1, recurring: 1, date: 1 },
      {
        name: "recurring_encrypted_occurrence_lookup",
        unique: true,
        partialFilterExpression: {
          enc: 1,
          recurring: { $in: [true, "monthly", "quarterly", "yearly"] },
          walletId: { $exists: true },
          seriesKey: { $exists: true },
        },
      },
    ),
    db.collection(COLLECTIONS.events).createIndex({ accountId: 1, date: 1 }),
    db.collection(COLLECTIONS.consent).createIndex({ accountId: 1 }, { unique: true }),
    db.collection(COLLECTIONS.authNonces).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection(COLLECTIONS.authNonces).createIndex({ address: 1, nonce: 1 }),
    db.collection(COLLECTIONS.sessions).createIndex({ tokenHash: 1 }, { unique: true }),
    /* Grace-window lookup for sessions rotated before renewal stopped changing the cookie. */
    db.collection(COLLECTIONS.sessions).createIndex({ prevTokenHash: 1 }),
    db.collection(COLLECTIONS.sessions).createIndex({ accountId: 1, createdAt: -1 }),
    db.collection(COLLECTIONS.sessions).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db
      .collection(COLLECTIONS.events)
      .createIndex(
        { notify: 1, lastScannedAt: 1 },
        { partialFilterExpression: { notify: true }, name: "events_notify_last_scanned" },
      ),
    /* Cron scan: repeating payments only, so ordinary ones are never read. */
    db.collection(COLLECTIONS.expenses).createIndex(
      { lastScannedAt: 1, _id: 1 },
      {
        name: "recurring_scan",
        partialFilterExpression: {
          recurring: { $in: [true, "monthly", "quarterly", "yearly"] },
        },
      },
    ),
    db
      .collection(COLLECTIONS.reminderLogs)
      .createIndex({ eventId: 1, occurrenceIso: 1, lead: 1 }, { unique: true }),
    db
      .collection(COLLECTIONS.reminderLogs)
      .createIndex({ sentAt: 1 }, { expireAfterSeconds: 400 * 24 * 60 * 60 }),
    db
      .collection(COLLECTIONS.budgetAlertLogs)
      .createIndex(
        { accountId: 1, walletId: 1, categoryId: 1, month: 1, level: 1 },
        { unique: true },
      ),
    /* Month-keyed dedupe markers that nothing resolves back to a wallet or
       category, so they are pure growth once their month is past. */
    db
      .collection(COLLECTIONS.budgetAlertLogs)
      .createIndex({ sentAt: 1 }, { expireAfterSeconds: 400 * 24 * 60 * 60 }),
    db.collection(COLLECTIONS.todoLists).createIndex({ accountId: 1, createdAt: 1 }),
    db.collection(COLLECTIONS.capitalPlans).createIndex({ accountId: 1, createdAt: 1 }),
    db.collection(COLLECTIONS.vehicles).createIndex({ accountId: 1, createdAt: 1 }),
    db
      .collection(COLLECTIONS.dailyRoutines)
      .createIndex(
        { nextReminderAt: 1 },
        { partialFilterExpression: { nextReminderAt: { $type: "date" } } },
      ),
    db.collection(COLLECTIONS.dailyRoutines).createIndex({ accountId: 1, createdAt: 1 }),
    /* Cron scan: only accounts with a Reflections push on carry a next time. */
    db
      .collection(COLLECTIONS.users)
      .createIndex(
        { reflectNextAt: 1 },
        { partialFilterExpression: { reflectNextAt: { $type: "date" } } },
      ),
    db
      .collection(COLLECTIONS.dailyCompletions)
      .createIndex({ period: 1 }, { partialFilterExpression: { reminderDone: { $exists: true } } }),
    /* One completion row per routine and period: this is what makes a replayed or
       raced checkbox write idempotent, so a period can never be rewarded twice. */
    db
      .collection(COLLECTIONS.dailyCompletions)
      .createIndex({ accountId: 1, routineId: 1, period: 1 }, { unique: true }),
    /* Pages of the full history, in id order. */
    db.collection(COLLECTIONS.dailyCompletions).createIndex({ accountId: 1, _id: 1 }),
    db.collection(COLLECTIONS.nudges).createIndex({ accountId: 1, createdAt: 1 }),
    db
      .collection(COLLECTIONS.nudgeCheckIns)
      .createIndex({ accountId: 1, nudgeId: 1, day: -1, seq: -1, _id: -1 }),
    /* Cron scan: only nudges that are on carry a next slot, so the index stays small. */
    db
      .collection(COLLECTIONS.nudges)
      .createIndex(
        { nextAt: 1 },
        { partialFilterExpression: { nextAt: { $type: "date" } }, name: "nudges_next_at" },
      ),
    db.collection(COLLECTIONS.healthRecords).createIndex({ accountId: 1, _id: 1 }),
    db.collection(COLLECTIONS.vehicleFills).createIndex({ accountId: 1, vehicleId: 1, date: -1 }),
    db.collection(COLLECTIONS.vehicleFills).createIndex({ accountId: 1, date: -1 }),
    /* Push subscriptions: one row per browser endpoint, fanned out per account. */
    db.collection(COLLECTIONS.pushSubscriptions).createIndex({ endpoint: 1 }, { unique: true }),
    db.collection(COLLECTIONS.pushSubscriptions).createIndex({ accountId: 1 }),
    /* TTL cleanup for shared rate-limit buckets (resetAt is epoch ms). */
    db.collection(COLLECTIONS.rateLimits).createIndex({ resetAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
}

/**
 * Fill in two fields rows from before they existed do not have, and remove the readable
 * reminder details health records carried before 11.8.0. Runs at build time with the indexes:
 * every write is right now, so the app does not check for them on each load.
 */
export async function backfillDefaults(db: Db): Promise<void> {
  await Promise.all([
    db
      .collection(COLLECTIONS.financialWallets)
      .updateMany({ fundingMode: { $exists: false } }, { $set: { fundingMode: "monthly" } }),
    db
      .collection(COLLECTIONS.expenses)
      .updateMany({ kind: { $exists: false } }, { $set: { kind: "expense" } }),
    db
      .collection(COLLECTIONS.healthRecords)
      .updateMany(
        { $or: [{ reminder: { $exists: true } }, { reminderDone: { $exists: true } }] },
        { $unset: { reminder: "", nextReminderAt: "", reminderDone: "" } },
      ),
  ]);
}
