import { getCollections, getDb } from "@/db";
import { nextDailyReminder } from "@/lib/daily-reminder";
import type { HealthReminder } from "@/lib/health";
import { NUDGE_STALE_MS } from "@/lib/nudge";
import { zonedTodayIso } from "@/lib/recurring";
import { accountTimezone } from "./nudges";
import { pushConfigured, sendPushToAccount } from "./push";
import { mapPool } from "./map-pool";

/** Same words for every meal plan: the server never learns what one is called. */
const COPY = { title: "Time to log a meal", body: "Open Meals to log it.", url: "/#meals" };

/** The earliest of a meal plan's times at or after `from`. */
export function nextHealthReminder(
  { times, schedule }: Pick<HealthReminder, "times" | "schedule">,
  zone: string,
  from: Date,
): Date | null {
  const slots = times.flatMap((time) => nextDailyReminder({ time, schedule }, zone, from) ?? []);

  return slots.length ? new Date(Math.min(...slots.map(Number))) : null;
}

/** Move every active reminder to its next slot in the account's new timezone. */
export async function refreshHealthTimezone(accountId: string) {
  const { healthRecords } = getCollections(getDb());
  const zone = await accountTimezone(accountId);
  for await (const doc of healthRecords.find({ accountId, reminder: { $type: "object" } })) {
    /* An edit in between has already used the new zone, so only the row as read is moved. */
    await healthRecords.updateOne(
      { _id: doc._id, payload: doc.payload, nextReminderAt: doc.nextReminderAt },
      { $set: { nextReminderAt: nextHealthReminder(doc.reminder!, zone, new Date()) } },
    );
  }
}

/**
 * Send every meal reminder whose time has come. A row is claimed by moving
 * `nextReminderAt` with the old value as the filter, so overlapping passes never send twice.
 * A time that is stale, or whose meal is already logged, only advances.
 */
export async function processDueHealthReminders(now = new Date()) {
  const { healthRecords } = getCollections(getDb());
  /* Which times were done is only needed for the day itself; two days covers every timezone. */
  const expired = new Date(now.getTime() - 2 * 86_400_000).toISOString().slice(0, 10);
  await healthRecords.updateMany(
    { "reminderDone.day": { $lt: expired } },
    { $unset: { reminderDone: "" } },
  );
  if (!pushConfigured()) return { due: 0, sent: 0, skipped: 0 };

  const due = await healthRecords
    .find({ nextReminderAt: { $type: "date", $lte: now } })
    .sort({ nextReminderAt: 1 })
    .limit(200)
    .toArray();

  const outcomes = await mapPool(due, 5, async (doc) => {
    const { reminder, nextReminderAt: slot } = doc;
    if (!reminder || !slot) return false;
    /* Workouts are reminded by Routine since 11.8.0, so an older reminder is dropped when due. */
    if (reminder.topic === "workout") {
      await healthRecords.updateOne(
        { _id: doc._id, payload: doc.payload, nextReminderAt: slot },
        { $unset: { reminder: "", nextReminderAt: "", reminderDone: "" } },
      );

      return false;
    }
    const zone = await accountTimezone(doc.accountId);

    /* The claim returns the row as it is now, so a meal logged a moment ago still counts. */
    const claimed = await healthRecords.findOneAndUpdate(
      { _id: doc._id, payload: doc.payload, nextReminderAt: slot },
      { $set: { nextReminderAt: nextHealthReminder(reminder, zone, new Date(+now + 1)) } },
      { returnDocument: "after" },
    );
    if (!claimed || now.getTime() - slot.getTime() > NUDGE_STALE_MS) return false;

    const time = reminder.times.find(
      (at) => +(nextHealthReminder({ ...reminder, times: [at] }, zone, slot) ?? 0) === +slot,
    );
    const done = claimed.reminderDone;
    if (!time || (done?.day === zonedTodayIso(zone, slot) && done.times.includes(time)))
      return false;

    const push = await sendPushToAccount(doc.accountId, {
      ...COPY,
      tag: `health|${doc._id.toHexString()}|${time}`,
    });

    return push.sent > 0;
  });

  const sent = outcomes.filter(Boolean).length;

  return { due: due.length, sent, skipped: due.length - sent };
}
