import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { Db, ObjectId } from "mongodb";
import * as database from "@/db";
import type { EventDocument } from "@/db/collections";
import { sendBudgetAlerts } from "@/api/lib/budget-alerts";
import * as email from "@/api/lib/email";
import * as push from "@/api/lib/push";
import { sendImmediateReminderIfDue } from "@/api/lib/reminders";

afterEach(() => mock.restore());

const accountId = new ObjectId().toHexString();
const now = new Date("2026-01-05T09:00:00Z");

/** One account with a working email and a subscribed device, holding this delivery choice. */
function mockAccount(notifyChannel: string | undefined) {
  const user = { notifyEmail: "person@example.com", timezone: "UTC", notifyChannel };
  const collections = {
    users: {
      /* Return only projected fields, so a field left out of the projection fails the test. */
      findOne: async (_filter: unknown, options: { projection: Record<string, 1> }) =>
        Object.fromEntries(Object.entries(user).filter(([key]) => key in options.projection)),
    },
    reminderLogs: {
      find: () => ({ toArray: async () => [] }),
      findOne: async () => null,
      insertOne: async () => ({}),
      updateOne: async () => ({}),
      deleteOne: async () => ({}),
    },
    budgetAlertLogs: {
      find: () => ({ toArray: async () => [] }),
      insertOne: async () => ({}),
    },
  };
  spyOn(database, "getDb").mockReturnValue({} as Db);
  spyOn(database, "getCollections").mockReturnValue(
    collections as unknown as ReturnType<typeof database.getCollections>,
  );
  spyOn(email, "emailConfigured").mockReturnValue(true);
  spyOn(email, "emailQuotaExceeded").mockResolvedValue(false);
  spyOn(push, "pushConfigured").mockReturnValue(true);
  spyOn(push, "accountHasPushSubscription").mockResolvedValue(true);

  return {
    mail: spyOn(email, "sendEmail").mockResolvedValue({ ok: true } as never),
    device: spyOn(push, "sendPushToAccount").mockResolvedValue({ sent: 1, errors: [] }),
  };
}

for (const [channel, mails, pushes] of [
  [undefined, 1, 1],
  ["email", 1, 0],
  ["push", 0, 1],
  ["both", 1, 1],
] as const) {
  test(`an event reminder follows the choice (${channel ?? "not chosen"})`, async () => {
    const { mail, device } = mockAccount(channel);
    await sendImmediateReminderIfDue(
      {
        _id: new ObjectId(),
        accountId,
        notify: true,
        date: "2026-01-05",
        time: "09:00",
        allDay: false,
        lead: "at",
        catId: "bill",
        repeat: "none",
        notifyDetails: { title: "Rent" },
      } as unknown as EventDocument,
      now,
    );
    expect(mail).toHaveBeenCalledTimes(mails);
    expect(device).toHaveBeenCalledTimes(pushes);
  });

  test(`a budget alert email follows the choice (${channel ?? "not chosen"})`, async () => {
    const { mail } = mockAccount(channel);
    const result = await sendBudgetAlerts({
      accountId,
      walletId: "wallet",
      month: "2026-01",
      alerts: [
        {
          categoryId: "food",
          categoryName: "Food",
          level: "over",
          spent: 12,
          budget: 10,
          currency: "USD",
        } as never,
      ],
    });
    expect(mail).toHaveBeenCalledTimes(mails);
    expect(result).toMatchObject({ sent: mails, skipped: 1 - mails, errors: [] });
  });
}
