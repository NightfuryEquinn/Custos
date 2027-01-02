/*
 * The API against a real MongoDB, for the paths where a unit test would only test the mock.
 * Runs when TEST_MONGODB_URI is set (CI sets it); every run uses and drops its own database.
 *
 *   docker run --rm -d -p 27017:27017 mongo:7
 *   TEST_MONGODB_URI=mongodb://127.0.0.1:27017 bun test
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Wallet } from "ethers";
import { ObjectId } from "mongodb";
import { isValidAuthChallenge } from "@/frontend/lib/crypto/e2ee";
import { APP_OUTDATED } from "@/schemas/common";

const uri = process.env.TEST_MONGODB_URI;

describe.skipIf(!uri)("API", () => {
  const realFetch = globalThis.fetch;
  const mails: { to: string[]; subject: string }[] = [];
  let app: { request: (path: string, init?: RequestInit) => Response | Promise<Response> };
  let db: import("mongodb").Db;

  beforeAll(async () => {
    process.env.MONGODB_URI = uri;
    process.env.MONGODB_DB = `test_${Date.now()}`;
    process.env.RESEND_API_KEY = "test";
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!String(input).startsWith("https://api.resend.com/")) return realFetch(input, init);
      mails.push(JSON.parse(String(init?.body)));

      return Response.json({ id: "sent" });
    }) as typeof fetch;
    db = await (await import("@/db/client")).connectDb();
    app = (await import("@/api")).createApiApp();
  });

  afterAll(async () => {
    globalThis.fetch = realFetch;
    await db.dropDatabase();
    await (await import("@/db")).getMongoClient()?.close();
  });

  /** Sign in as a fresh wallet; the caller answers every request as that account. */
  const signIn = async () => {
    const wallet = Wallet.createRandom();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "x-real-ip": wallet.address,
    };
    /** One JSON request as this account. */
    const call = async (method: string, path: string, body?: unknown) => {
      const res = await app.request(`/api${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each test knows its own shape
      return { status: res.status, headers: res.headers, json: (await res.json()) as any };
    };
    const { address } = wallet;
    const old = (await call("POST", "/auth/challenge", { address })).json.message;
    const { message } = (await call("POST", "/auth/challenge", { address, brand: "hushkeibo" }))
      .json;
    expect(old).toStartWith("Custos wants you to sign in");
    expect(message).toStartWith("Hushkeibo wants you to sign in");
    expect([old, message].every((text) => isValidAuthChallenge(text, address))).toBe(true);
    const signature = await wallet.signMessage(message);
    const verified = await call("POST", "/auth/verify", {
      address: wallet.address,
      message,
      signature,
    });
    headers.Cookie = verified.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    const user = await db.collection("users").findOne({ address: wallet.address.toLowerCase() });

    return { call, accountId: user!._id.toHexString() };
  };

  const payload = "x".repeat(64);
  const event = {
    catId: "bill",
    date: "2030-01-01",
    notify: true,
    enc: 1,
    payload,
    notifyDetails: { title: "Rent" },
  };

  test("mails nothing but the code until the address is confirmed", async () => {
    const { call } = await signIn();
    const patched = await call("PATCH", "/users/me", {
      notifyEmail: "me@example.com",
      verifiedEmail: "me@example.com",
    });
    expect(patched.json.user.verifiedEmail).toBeUndefined();

    mails.length = 0;
    expect((await call("POST", "/events", event)).status).toBe(201);
    expect(mails).toHaveLength(0);

    expect((await call("POST", "/users/me/email-code")).status).toBe(200);
    const code = mails[0]!.subject.slice(0, 6);
    const wrong = code === "000000" ? "111111" : "000000";
    expect((await call("GET", "/users/me")).json.user.emailVerify).toBeUndefined();
    expect((await call("POST", "/users/me/email-verify", { code: wrong })).status).toBe(400);
    expect((await call("POST", "/users/me/email-verify", { code })).status).toBe(200);
    expect((await call("POST", "/users/me/email-verify", { code })).status).toBe(400);

    mails.length = 0;
    await call("POST", "/events", event);
    expect(mails.map((m) => m.to)).toEqual([["me@example.com"]]);

    /* A changed address starts over. */
    await call("PATCH", "/users/me", { notifyEmail: "other@example.com" });
    mails.length = 0;
    await call("POST", "/events", event);
    expect(mails).toHaveLength(0);
  });

  test("stops accepting a code after five wrong tries, or once the address changes", async () => {
    const { call } = await signIn();
    await call("PATCH", "/users/me", { notifyEmail: "guess@example.com" });
    mails.length = 0;
    await call("POST", "/users/me/email-code");
    const code = mails[0]!.subject.slice(0, 6);
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) await call("POST", "/users/me/email-verify", { code: wrong });
    expect((await call("POST", "/users/me/email-verify", { code })).status).toBe(400);

    await call("POST", "/users/me/email-code");
    const next = mails[1]!.subject.slice(0, 6);
    await call("PATCH", "/users/me", { notifyEmail: "victim@example.com" });
    expect((await call("POST", "/users/me/email-verify", { code: next })).status).toBe(400);
  });

  test("caps codes sent to one address, whoever asks", async () => {
    mails.length = 0;
    for (let i = 0; i < 7; i++) {
      const { call } = await signIn();
      await call("PATCH", "/users/me", { notifyEmail: "Target@example.com" });
      await call("POST", "/users/me/email-code");
    }
    expect(mails).toHaveLength(5);
  });

  test("answers are never cached, and a rate limit says how long to wait", async () => {
    const { call } = await signIn();
    for (const path of [
      "/profile",
      "/expenses",
      "/events",
      "/wallets",
      "/users/me",
      "/daily/routines",
    ])
      expect((await call("GET", path)).headers.get("Cache-Control")).toBe("no-store");

    let limited: Awaited<ReturnType<typeof call>> | undefined;
    for (let i = 0; i < 20 && limited?.status !== 429; i++)
      limited = await call("POST", "/auth/challenge", { address: Wallet.createRandom().address });
    expect(limited?.status).toBe(429);
    expect(Number(limited?.headers.get("Retry-After"))).toBeGreaterThan(0);
  });

  test("an app older than 11.0.0 is told to update, not given a bare error", async () => {
    const { call } = await signIn();

    expect(await call("PATCH", "/consent", { optedIn: true })).toMatchObject({
      status: 400,
      json: { error: APP_OUTDATED },
    });
    expect((await call("PATCH", "/consent", { analyticsOptedIn: true })).status).toBe(200);
  });

  test("changing a repeating payment frees events that pointed at its deleted rows", async () => {
    const { call } = await signIn();
    const walletId = (await call("GET", "/wallets")).json.wallets[0].id;
    const seriesKey = "a".repeat(64);
    const row = { walletId, recurring: "monthly", enc: 1, payload, seriesKey };
    const first = (await call("POST", "/expenses", { ...row, date: "2026-01-10" })).json.expense;
    const later = (await call("POST", "/expenses", { ...row, date: "2026-02-10" })).json.expense;
    const linked = (
      await call("POST", "/events", {
        ...event,
        notify: false,
        notifyDetails: undefined,
        expenseId: later.id,
      })
    ).json.event;

    const edit = { enc: 1, payload, recurring: false, seriesKey: null };
    const patched = await call("PATCH", `/expenses/${first.id}`, edit);
    expect(patched.json.deletedIds).toEqual([later.id]);
    const stored = await db.collection("events").findOne({ _id: new ObjectId(linked.id) });
    expect(stored?.expenseId).toBeUndefined();
  });

  test("a restored record keeps its dates, and a removed occurrence comes back", async () => {
    const { call } = await signIn();
    const walletId = (await call("GET", "/wallets")).json.wallets[0].id;
    const id = new ObjectId().toHexString();
    const createdAt = "2026-01-10T08:30:00.000Z";
    const seriesKey = "b".repeat(64);
    const row = { id, walletId, date: "2026-01-10", recurring: "monthly", enc: 1, payload };
    const body = { ...row, seriesKey, createdAt };
    expect((await call("POST", "/expenses", body)).json.expense.createdAt).toBe(createdAt);

    await call("DELETE", `/expenses/${id}?scope=this&fromDate=2026-01-10`);
    const count = async () => (await call("GET", "/expenses")).json.expenses.length;
    expect(await count()).toBe(0);
    await call("POST", "/expenses", body);
    expect(await count()).toBe(1);

    const series = { exceptDates: ["2030-02-01"], until: "2030-06-01" };
    const repeat = { ...event, notify: false, notifyDetails: undefined, repeat: "monthly" };
    const made = await call("POST", "/events", { ...repeat, ...series });
    expect(made.json.event).toMatchObject(series);
  });

  test("the recurring run scans each row once and keeps a series on the 31st", async () => {
    const { processDueRecurringExpenses } = await import("@/api/lib/recurring-expenses");
    const { accountId } = await signIn();
    const expenses = db.collection("expenses");
    await expenses.deleteMany({});
    const walletId = new ObjectId();
    /** One stored row of a series. */
    const row = (seriesKey: string, date: string, extra = {}) => ({
      accountId,
      walletId,
      kind: "expense",
      date,
      recurring: "monthly",
      enc: 1,
      payload,
      seriesKey,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...extra,
    });
    /* The clamped February row sorts into the first batch, its 31st anchor into the last. */
    const old = new Date("2020-01-01");
    await expenses.insertMany([
      row("month-end", "2026-02-28", { lastScannedAt: old }),
      ...Array.from({ length: 450 }, (_, i) =>
        row(`other-${i}`, "2026-03-20", { lastScannedAt: new Date("2021-01-01") }),
      ),
      row("month-end", "2026-01-31", { lastScannedAt: new Date("2022-01-01") }),
    ]);

    const started = Date.now();
    const early = await processDueRecurringExpenses(new Date("2026-03-29T04:00:00Z"));
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(early).toMatchObject({ scanned: 452, created: 0, errors: [] });
    expect(early.truncated).toBeUndefined();

    await processDueRecurringExpenses(new Date("2026-03-31T04:00:00Z"));
    const dates = await expenses.find({ seriesKey: "month-end" }).sort({ date: 1 }).toArray();
    expect(dates.map((d) => d.date)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
  }, 40_000);

  test("refuses a change asked for by another site", async () => {
    /** One sign-in challenge, asked for from `origin`. */
    const ask = async (origin?: string) => {
      const { address } = Wallet.createRandom();
      const res = await app.request("http://localhost/api/auth/challenge", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-real-ip": address,
          ...(origin === undefined ? {} : { origin }),
        },
        body: JSON.stringify({ address }),
      });

      return res.status;
    };
    expect(await ask("https://evil.example")).toBe(403);
    expect(await ask("null")).toBe(403);
    expect(await ask("http://localhost")).toBe(200);
    expect(await ask()).toBe(200);
  });

  test("signing a device out stops its notifications, and no other device's", async () => {
    const subs = db.collection("push_subscriptions");
    const { call, accountId } = await signIn();
    /** Names of the devices still registered. */
    const left = async () =>
      (await subs.find({ accountId }).sort({ endpoint: 1 }).toArray()).map((s) =>
        String(s.endpoint).slice(-1),
      );
    /** Three devices: this one, a phone with its own session, and a row from before 11.6.0. */
    const seed = async () => {
      await subs.deleteMany({ accountId });
      await call("POST", "/push/subscribe", {
        endpoint: "https://fcm.googleapis.com/a",
        keys: { p256dh: "k", auth: "k" },
      });
      await subs.insertMany(
        [
          { endpoint: "https://fcm.googleapis.com/b", deviceId: "phone", userAgent: "Phone" },
          { endpoint: "https://fcm.googleapis.com/c", userAgent: "Old tablet" },
        ].map((row) => ({ ...row, accountId, createdAt: new Date() })),
      );
      const { insertedId } = await db.collection("sessions").insertOne({
        accountId,
        tokenHash: crypto.randomUUID(),
        deviceId: "phone",
        userAgent: "Phone",
        expiresAt: new Date(Date.now() + 1e9),
      });

      return insertedId.toHexString();
    };

    const phone = await seed();
    expect(await left()).toEqual(["a", "b", "c"]);
    expect((await call("DELETE", `/auth/sessions/${phone}`)).status).toBe(200);
    expect(await left()).toEqual(["a", "c"]);

    await seed();
    await call("DELETE", "/auth/sessions");
    expect(await left()).toEqual(["a"]);

    await seed();
    await call("POST", "/auth/logout");
    expect(await left()).toEqual(["b", "c"]);
  });

  test("reminders skip finished events, and a broken or endless one does not stop the rest", async () => {
    const { processDueReminders } = await import("@/api/lib/reminders");
    const { accountId } = await signIn();
    const events = db.collection("events");
    await events.deleteMany({});
    /** One all-day event that reminds on the day. */
    const row = (name: string, more: object) => ({
      accountId,
      catId: "bill",
      allDay: true,
      time: null,
      repeat: "once",
      lead: "at",
      notify: true,
      notifyDetails: { title: name },
      ...more,
    });
    await events.insertMany([
      row("finished", { date: "2026-02-01" }),
      row("finished span", { date: "2026-02-01", endDate: "2026-02-20" }),
      row("finished repeat", { date: "2024-01-01", repeat: "daily", until: "2024-06-01" }),
      row("endless", { date: "2026-01-01", endDate: "9999-12-31" }),
      row("ends today", { date: "2026-02-20", endDate: "2026-03-10" }),
      row("broken", { date: "2026-03-10", notifyDetails: {} }),
      row("repeats", { date: "2024-03-10", repeat: "yearly" }),
    ]);
    await db
      .collection("users")
      .updateOne(
        { _id: new ObjectId(accountId) },
        { $set: { verifiedEmail: "r@example.com", notifyEmail: "r@example.com" } },
      );

    mails.length = 0;
    const started = Date.now();
    /* 9:00 in Kuala Lumpur, the hour all-day reminders go out. */
    const result = await processDueReminders(new Date("2026-03-10T01:00:00Z"));
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(result).toMatchObject({ scanned: 4, sent: 3 });
    expect(result.errors).toHaveLength(1);
    expect(mails.length).toBe(3);
  });

  test("a routine done earlier in its month is not reminded, and one left undone is", async () => {
    const { processDueDailyReminders } = await import("@/api/lib/daily-reminders");
    const { zonedTodayIso } = await import("@/lib/recurring");
    const webpush = (await import("web-push")).default;
    const keys = webpush.generateVAPIDKeys();
    process.env.VAPID_PUBLIC_KEY = keys.publicKey;
    process.env.VAPID_PRIVATE_KEY = keys.privateKey;
    const pushes: string[] = [];
    const realSend = webpush.sendNotification;
    webpush.sendNotification = (async (_to: unknown, body: string) => {
      pushes.push(JSON.parse(body).tag);
    }) as unknown as typeof realSend;

    try {
      const { call, accountId } = await signIn();
      await db.collection("push_subscriptions").insertOne({ accountId, endpoint: accountId });
      const today = zonedTodayIso((await call("GET", "/users/me")).json.user.timezone ?? "UTC");
      const first = `${today.slice(0, 7)}-01`;
      const reminder = { time: "19:00", day: 14, schedule: [{ from: first, kind: "monthly" }] };
      const add = async () =>
        (await call("POST", "/daily/routines", { enc: 1, payload, reminder })).json.routine
          .id as string;
      const [done, undone, untouched] = [await add(), await add(), await add()];
      for (const [routineId, reminderDone] of [
        [done, true],
        [undone, false],
      ])
        await call("PUT", "/daily/completions", {
          routineId,
          period: first,
          reminderDone,
          enc: 1,
          payload,
        });

      /* The 15th at 19:00 in the account's zone, whatever day this test runs on. */
      const routines = db.collection("daily_routines");
      const { nextDailyReminder } = await import("@/lib/daily-reminder");
      const { accountTimezone } = await import("@/api/lib/nudges");
      const slot = nextDailyReminder(
        { ...reminder, schedule: [{ from: first, kind: "monthly" }] },
        await accountTimezone(accountId),
        new Date(`${first}T12:00:00Z`),
      )!;
      await routines.updateMany({ accountId }, { $set: { nextReminderAt: slot } });
      await processDueDailyReminders(new Date(slot.getTime() + 60_000));

      expect(pushes.sort()).toEqual([undone, untouched].map((id) => `daily|${id}`).sort());
      const next = await routines.findOne({ accountId });
      expect(next!.nextReminderAt.getTime()).toBeGreaterThan(slot.getTime() + 27 * 86_400_000);

      const bad = { ...reminder, day: 31 };
      expect(
        (await call("POST", "/daily/routines", { enc: 1, payload, reminder: bad })).status,
      ).toBe(400);
    } finally {
      webpush.sendNotification = realSend;
    }
  });

  test("a workout reminder from an older app is dropped, and a meal one still goes out", async () => {
    const { processDueHealthReminders } = await import("@/api/lib/health-reminders");
    const webpush = (await import("web-push")).default;
    const pushes: string[] = [];
    const realSend = webpush.sendNotification;
    webpush.sendNotification = (async (_to: unknown, body: string) => {
      pushes.push(JSON.parse(body).title);
    }) as unknown as typeof realSend;

    try {
      const { call, accountId } = await signIn();
      await db.collection("push_subscriptions").insertOne({ accountId, endpoint: accountId });
      await db
        .collection("consent")
        .updateOne({ accountId }, { $set: { healthVersion: "test" } }, { upsert: true });
      const schedule = [{ from: "2027-01-01", kind: "daily" }];
      const ids: Record<string, ObjectId> = { meal: new ObjectId(), workout: new ObjectId() };
      for (const [topic, id] of Object.entries(ids))
        expect(
          (
            await call("PUT", `/health-records/${id.toHexString()}`, {
              enc: 1,
              payload,
              reminder: { topic, times: ["19:00"], schedule },
            })
          ).status,
        ).toBe(200);

      const rows = db.collection("health_records");
      const { nextReminderAt } = (await rows.findOne({ _id: ids.meal }))!;
      await processDueHealthReminders(new Date(nextReminderAt.getTime() + 60_000));

      expect(pushes).toEqual(["Time to log a meal"]);
      const workout = (await rows.findOne({ _id: ids.workout }))!;
      expect([workout.reminder, workout.nextReminderAt]).toEqual([undefined, undefined]);
    } finally {
      webpush.sendNotification = realSend;
    }
  });

  test("daily history comes in pages that join up, and whole to an older app", async () => {
    const { call, accountId } = await signIn();
    const rows = Array.from({ length: 4001 }, (_, i) => ({
      accountId,
      routineId: new ObjectId().toHexString(),
      period: `2026-01-${String((i % 28) + 1).padStart(2, "0")}`,
      enc: 1,
      payload,
    }));
    await db.collection("daily_completions").insertMany(rows);

    const ids: string[] = [];
    let after: string | null = null;
    do {
      const { json } = await call(
        "GET",
        `/daily/completions?paged=1${after ? `&after=${after}` : ""}`,
      );
      ids.push(...json.completions.map((c: { id: string }) => c.id));
      after = json.after;
    } while (after);
    expect(ids).toHaveLength(4001);
    expect(new Set(ids).size).toBe(4001);

    const whole = (await call("GET", "/daily/completions")).json;
    expect(whole.completions).toHaveLength(4001);
    expect((await call("GET", "/daily/completions?paged=1&after=nope")).status).toBe(400);
  });
});
