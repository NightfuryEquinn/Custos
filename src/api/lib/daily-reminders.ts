import { getDb, getCollections } from "@/db";
import { nextDailyReminder, reminderPeriod, type DailyReminder } from "@/lib/daily-reminder";
import { zonedTodayIso } from "@/lib/recurring";
import { accountTimezone } from "./nudges";
import { mapPool } from "./map-pool";
import { pushConfigured, sendPushToAccount } from "./push";

export async function dailyReminderColumns(accountId: string, reminder: DailyReminder | null) {
  return {
    reminder,
    nextReminderAt: reminder
      ? nextDailyReminder(reminder, await accountTimezone(accountId), new Date())
      : null,
  };
}

/** Whether a check-in is for the period a reminder is still waiting on, so its done flag matters. */
export async function awaitsReminder(
  accountId: string,
  reminder: DailyReminder | null | undefined,
  period: string,
) {
  const today = zonedTodayIso(await accountTimezone(accountId));

  return period === (reminder ? reminderPeriod(reminder, today) : today);
}

export async function refreshDailyTimezone(accountId: string) {
  const { dailyRoutines } = getCollections(getDb());
  const zone = await accountTimezone(accountId);
  for await (const doc of dailyRoutines.find({ accountId, reminder: { $type: "object" } })) {
    if (doc.reminder)
      await dailyRoutines.updateOne(
        { _id: doc._id, payload: doc.payload, nextReminderAt: doc.nextReminderAt },
        { $set: { nextReminderAt: nextDailyReminder(doc.reminder, zone, new Date()) } },
      );
  }
}

export async function processDueDailyReminders(now = new Date()) {
  const result = { due: 0, sent: 0, skipped: 0 };
  const { dailyRoutines, dailyCompletions } = getCollections(getDb());
  // A monthly period is filed under its 1st and can be reminded on its 31st, in any timezone.
  const expiredPeriod = new Date(now.getTime() - 33 * 86400000).toISOString().slice(0, 10);
  await dailyCompletions.updateMany(
    { reminderDone: { $exists: true }, period: { $lt: expiredPeriod } },
    { $unset: { reminderDone: "" } },
  );
  if (!pushConfigured()) return result;
  const docs = await dailyRoutines
    .find({ nextReminderAt: { $type: "date", $lte: now } })
    .sort({ nextReminderAt: 1 })
    .limit(200)
    .toArray();
  result.due = docs.length;
  await mapPool(docs, 5, async (doc) => {
    if (!doc.reminder || !doc.nextReminderAt) return;
    const zone = await accountTimezone(doc.accountId);
    const slot = doc.nextReminderAt;
    const day = zonedTodayIso(zone, slot);
    const fresh = now.getTime() - slot.getTime() <= 15 * 60000;
    const eligible =
      fresh &&
      nextDailyReminder(doc.reminder, zone, slot)?.getTime() === slot.getTime() &&
      (!doc.lastReminderPeriod || doc.lastReminderPeriod < day);
    const claim = await dailyRoutines.updateOne(
      {
        _id: doc._id,
        payload: doc.payload,
        nextReminderAt: slot,
        lastReminderPeriod: doc.lastReminderPeriod ?? { $exists: false },
      },
      {
        $set: {
          nextReminderAt: nextDailyReminder(doc.reminder, zone, new Date(now.getTime() + 1)),
          ...(eligible ? { lastReminderPeriod: day } : {}),
        },
      },
    );
    if (!claim.modifiedCount || !eligible) return;
    const routineId = doc._id.toHexString();
    const completion = await dailyCompletions.findOne(
      { accountId: doc.accountId, routineId, period: reminderPeriod(doc.reminder, day) },
      { projection: { reminderDone: 1 } },
    );
    if (completion && completion.reminderDone !== false) return;
    if (
      !(await dailyRoutines.findOne(
        { _id: doc._id, payload: doc.payload },
        { projection: { _id: 1 } },
      ))
    )
      return;
    const push = await sendPushToAccount(doc.accountId, {
      title: "Routine reminder",
      body: "You have an unfinished routine.",
      tag: `daily|${routineId}`,
      url: "/#daily",
    });
    if (push.sent) result.sent++;
  });
  result.skipped = result.due - result.sent;
  return result;
}
