import { afterEach, expect, spyOn, test } from "bun:test";
import { api } from "@/frontend/lib/api";
import {
  encodeDailyRoutine,
  decodeDailyRoutine,
  encodeDailyCompletion,
} from "@/frontend/lib/crypto/codec";
import { ledgerKeyStore } from "@/frontend/lib/crypto/key-store";
import { dailyDispatchBody, initializeDailyReminders } from "@/frontend/lib/sync/daily-reminders";
import { newRoutine } from "@/lib/daily";

const address = "daily-reminder-test";
afterEach(() => ledgerKeyStore.clear(address));

test("offline routine writes keep the preference encrypted and rebuild timer metadata at dispatch", async () => {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
    "encrypt",
    "decrypt",
  ]);
  ledgerKeyStore.set(address, key);
  const account = spyOn(api.users, "me").mockResolvedValue({
    user: { timezone: "Asia/Kathmandu" },
  } as Awaited<ReturnType<typeof api.users.me>>);
  try {
    const routine = newRoutine(
      { title: "Private title", kind: "daily" },
      "2020-01-01",
      "2020-01-01T00:00:00Z",
    );
    for (const preference of [
      undefined,
      { enabled: true, time: "18:47" },
      { enabled: false, time: "09:30" },
    ]) {
      const body = await encodeDailyRoutine({ ...routine, reminder: preference }, key);
      expect(Object.keys(body).sort()).toEqual(["enc", "payload"]);
      expect((await decodeDailyRoutine({ ...body, id: "r" }, key)).reminder).toEqual(preference);
      const result = await dailyDispatchBody({
        address,
        entity: "dailyRoutine",
        request: { method: "PATCH", path: "/daily/routines/r", body },
      });
      expect(result).toMatchObject({
        reminder:
          preference?.enabled === false
            ? null
            : { time: preference?.time ?? "19:00", schedule: routine.schedule },
      });
      expect(JSON.stringify(result)).not.toContain("Private title");
    }
    // Backup restore replays archived routines through the same outbox path.
    const archived = await encodeDailyRoutine(
      { ...routine, archivedOn: "2020-01-02", reminder: { enabled: true, time: "08:00" } },
      key,
    );
    expect(
      await dailyDispatchBody({
        address,
        entity: "dailyRoutine",
        request: { method: "POST", path: "/daily/routines", body: { ...archived, id: "r" } },
      }),
    ).toMatchObject({ id: "r", reminder: null });
    for (const done of [true, false]) {
      const body = await encodeDailyCompletion(
        { routineId: "r", period: "2020-01-01", at: new Date().toISOString(), done },
        key,
      );
      expect(body).not.toHaveProperty("reminderDone");
      expect(
        await dailyDispatchBody({
          address,
          entity: "dailyCompletion",
          request: { method: "PUT", path: "/daily/completions", body },
        }),
      ).toMatchObject({ reminderDone: done });
    }
  } finally {
    account.mockRestore();
  }
});

test("unlock leaves initialized reminder preferences alone", async () => {
  const account = spyOn(api.users, "me");
  try {
    await initializeDailyReminders([{ id: "r", reminderInitialized: true }], [], [], []);
    expect(account).not.toHaveBeenCalled();
  } finally {
    account.mockRestore();
  }
});
test("legacy initialization syncs the open period before enabling a routine and compares the original ciphertext", async () => {
  const today = new Date().toISOString().slice(0, 10);
  const wire = { id: "r", payload: "routine ciphertext" };
  const completion = { id: "c", routineId: "r", period: today, payload: "completion ciphertext" };
  const account = spyOn(api.users, "me").mockResolvedValue({ user: { timezone: "UTC" } } as Awaited<
    ReturnType<typeof api.users.me>
  >);
  const requests: { path: string; body: unknown }[] = [];
  const send = spyOn(globalThis, "fetch").mockImplementation((async (
    path: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    requests.push({ path: String(path), body: JSON.parse(String(init?.body)) });
    return Response.json({ ok: true });
  }) as typeof fetch);
  try {
    const routine = {
      ...newRoutine({ title: "A", kind: "daily" }, today, new Date().toISOString()),
      id: "r",
    };
    await initializeDailyReminders(
      [wire],
      [routine],
      [completion],
      [{ ...completion, done: false, at: new Date().toISOString() }],
    );
    expect(requests).toEqual([
      {
        path: "/api/daily/completions/reminder",
        body: { routineId: "r", period: today, payload: completion.payload, reminderDone: false },
      },
      {
        path: "/api/daily/routines/r/reminder",
        body: { payload: wire.payload, reminder: { time: "19:00", schedule: routine.schedule } },
      },
    ]);
  } finally {
    send.mockRestore();
    account.mockRestore();
  }
});
