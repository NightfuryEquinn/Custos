import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { Db, ObjectId } from "mongodb";
import * as database from "@/db";
import * as nudges from "@/api/lib/nudges";
import * as push from "@/api/lib/push";
import { processDueDailyReminders, refreshDailyTimezone } from "@/api/lib/daily-reminders";

afterEach(() => mock.restore());

for (const done of [true, false]) {
  test(`overlapping polls send an unfinished occurrence once (done=${done})`, async () => {
    const slot = new Date("2026-01-01T19:00:00Z");
    const doc = {
      _id: new ObjectId(),
      accountId: "account",
      payload: "ciphertext",
      reminder: { time: "19:00", schedule: [{ from: "2025-01-01", kind: "daily" }] },
      nextReminderAt: slot,
    };
    let nextAt = slot;
    const cursor = { sort: () => cursor, limit: () => cursor, toArray: async () => [doc] };
    const collections = {
      dailyRoutines: {
        find: () => cursor,
        findOne: async () => doc,
        updateOne: async (
          filter: { nextReminderAt: Date },
          update: { $set: { nextReminderAt: Date } },
        ) => {
          if (filter.nextReminderAt.getTime() !== nextAt.getTime()) return { modifiedCount: 0 };
          nextAt = update.$set.nextReminderAt;
          return { modifiedCount: 1 };
        },
      },
      dailyCompletions: {
        updateMany: async () => ({}),
        findOne: async () => ({ reminderDone: done }),
      },
    };
    spyOn(database, "getDb").mockReturnValue({} as Db);
    spyOn(database, "getCollections").mockReturnValue(
      collections as unknown as ReturnType<typeof database.getCollections>,
    );
    spyOn(nudges, "accountTimezone").mockResolvedValue("UTC");
    spyOn(push, "pushConfigured").mockReturnValue(true);
    const send = spyOn(push, "sendPushToAccount").mockResolvedValue({ sent: 1, errors: [] });
    await Promise.all([processDueDailyReminders(slot), processDueDailyReminders(slot)]);
    expect(send).toHaveBeenCalledTimes(done ? 0 : 1);
    if (!done) expect(send.mock.calls[0]?.[1].url).toBe("/#daily");
  });
}

function mockRoutine(doc: Record<string, unknown>, zone: string) {
  const sets: Record<string, unknown>[] = [];
  const cursor = {
    sort: () => cursor,
    limit: () => cursor,
    toArray: async () => [doc],
    async *[Symbol.asyncIterator]() {
      yield doc;
    },
  };
  const collections = {
    dailyRoutines: {
      find: () => cursor,
      findOne: async () => doc,
      updateOne: async (_filter: unknown, update: { $set: Record<string, unknown> }) => {
        sets.push(update.$set);
        return { modifiedCount: 1 };
      },
    },
    dailyCompletions: { updateMany: async () => ({}), findOne: async () => null },
  };
  spyOn(database, "getDb").mockReturnValue({} as Db);
  spyOn(database, "getCollections").mockReturnValue(
    collections as unknown as ReturnType<typeof database.getCollections>,
  );
  spyOn(nudges, "accountTimezone").mockResolvedValue(zone);
  spyOn(push, "pushConfigured").mockReturnValue(true);
  return {
    sets,
    send: spyOn(push, "sendPushToAccount").mockResolvedValue({ sent: 1, errors: [] }),
  };
}

const reminder = { time: "19:00", schedule: [{ from: "2025-01-01", kind: "daily" as const }] };

test("a stale slot advances to the next occurrence without sending a backlog", async () => {
  const slot = new Date("2026-01-01T19:00:00Z");
  const { sets, send } = mockRoutine(
    { _id: new ObjectId(), accountId: "a", payload: "p", reminder, nextReminderAt: slot },
    "UTC",
  );
  await processDueDailyReminders(new Date(slot.getTime() + 20 * 60000));
  expect(send).not.toHaveBeenCalled();
  expect(sets).toEqual([{ nextReminderAt: new Date("2026-01-02T19:00:00Z") }]);
});

test("a timezone change reschedules active reminders in the new zone", async () => {
  const { sets } = mockRoutine(
    {
      _id: new ObjectId(),
      accountId: "a",
      payload: "p",
      reminder,
      nextReminderAt: new Date("2099-01-01T19:00:00Z"),
    },
    "Asia/Kolkata",
  );
  await refreshDailyTimezone("a");
  const next = sets[0]?.nextReminderAt as Date;
  expect(next.toISOString().slice(11, 16)).toBe("13:30");
});
