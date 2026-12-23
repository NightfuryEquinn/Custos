import { nudgeColumns, processDueNudges, refreshNudgeTimezone } from "@/api/lib/nudges";
import * as push from "@/api/lib/push";
import * as database from "@/db";
import { decodeNudge, encodeNudge } from "@/frontend/lib/crypto/codec";
import { NUDGE_MAX_TIMES, nextNudgeAt, timesSpaced, type Nudge } from "@/lib/nudge";
import { createNudgeSchema, updateNudgeSchema } from "@/schemas/nudge";
import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { ObjectId, type Db } from "mongodb";

afterEach(() => mock.restore());

const KL = "Asia/Kuala_Lumpur";
const interval = { everyMin: 60, windowStart: "08:00", windowEnd: "22:00" };
const rule = { ...interval, times: ["08:00", "13:00", "18:30"] };
const next = (after: string, zone = "UTC", times = rule.times) =>
  nextNudgeAt({ ...interval, times }, Date.parse(after), zone).toISOString();

const nudge: Omit<Nudge, "id"> = {
  title: "Drink water",
  description: "",
  target: 8,
  unit: "glasses",
  step: 1,
  progress: { day: "2026-01-01", count: 0 },
  enabled: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  ...rule,
};
const newKey = () =>
  crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);

test("set times fire at each listed time, then at tomorrow's first", () => {
  expect(next("2026-01-01T07:00:00Z")).toBe("2026-01-01T08:00:00.000Z");
  expect(next("2026-01-01T08:00:00Z")).toBe("2026-01-01T13:00:00.000Z");
  expect(next("2026-01-01T13:10:00Z")).toBe("2026-01-01T18:30:00.000Z");
  expect(next("2026-01-01T18:30:00Z")).toBe("2026-01-02T08:00:00.000Z");
  expect(next("2026-01-01T18:30:00Z", "UTC", ["09:00"])).toBe("2026-01-02T09:00:00.000Z");
});

test("set times follow the account's timezone and ignore the active hours", () => {
  expect(next("2026-01-01T05:30:00Z", KL)).toBe("2026-01-01T10:30:00.000Z");
  expect(next("2026-01-01T14:30:00Z", KL, ["23:45"])).toBe("2026-01-01T15:45:00.000Z");
});

test("clock changes never repeat, skip or stall a day", () => {
  /* New York: 02:30 does not exist on 8 March 2026, and 01:30 happens twice on 1 November. */
  for (const [start, time] of [
    ["2026-03-06T12:00:00Z", "02:30"],
    ["2026-10-30T12:00:00Z", "01:30"],
  ] as const) {
    let at = Date.parse(start);
    for (let day = 0; day < 5; day++) {
      const slot = nextNudgeAt({ ...interval, times: [time] }, at, "America/New_York").getTime();
      if (day) expect(Math.abs(slot - at - 86_400_000)).toBeLessThanOrEqual(3_600_000);
      at = slot;
    }
  }
});

test("without set times the interval schedule is unchanged", () => {
  const after = Date.parse("2026-01-01T09:10:00Z");
  expect(nextNudgeAt(interval, after, "UTC").toISOString()).toBe("2026-01-01T10:00:00.000Z");
  expect(nextNudgeAt({ ...interval, times: [] }, after, "UTC").toISOString()).toBe(
    "2026-01-01T10:00:00.000Z",
  );
});

test("times must be in order and 15 minutes apart, across midnight too", () => {
  expect(timesSpaced(["08:00"])).toBe(true);
  expect(timesSpaced(["08:00", "08:15"])).toBe(true);
  expect(timesSpaced(["08:00", "08:14"])).toBe(false);
  expect(timesSpaced(["08:00", "08:00"])).toBe(false);
  expect(timesSpaced(["13:00", "08:00"])).toBe(false);
  expect(timesSpaced(["00:05", "23:55"])).toBe(false);
  expect(timesSpaced(["00:10", "23:55"])).toBe(true);
});

test("the API accepts a valid list, null or nothing, and rejects the rest", async () => {
  const { times: _times, ...body } = await encodeNudge(nudge, await newKey(), "2026-01-01");
  const ok = (times?: unknown) => createNudgeSchema.safeParse({ ...body, times }).success;
  expect([ok(["08:00", "13:00"]), ok(null), ok()]).toEqual([true, true, true]);
  expect([ok([]), ok(["8:00"]), ok(["25:00"]), ok(["08:00", "08:05"])]).toEqual([
    false,
    false,
    false,
    false,
  ]);
  const many = Array.from(
    { length: NUDGE_MAX_TIMES + 1 },
    (_, i) => `${String(i).padStart(2, "0")}:00`,
  );
  expect([ok(many.slice(1)), ok(many)]).toEqual([true, false]);
});

test("an older app that omits times keeps the saved list; null clears it", async () => {
  const wire = await encodeNudge(nudge, await newKey(), "2026-01-01");
  const now = Date.parse("2026-01-01T09:00:00Z");
  const { times: _times, ...old } = wire;

  const kept = nudgeColumns(updateNudgeSchema.parse(old), "UTC", now, ["10:20"]);
  expect(kept.set).toMatchObject({ times: ["10:20"], nextAt: new Date("2026-01-01T10:20:00Z") });
  expect(kept.unset).not.toHaveProperty("times");

  const cleared = nudgeColumns(updateNudgeSchema.parse({ ...old, times: null }), "UTC", now, [
    "10:20",
  ]);
  expect(cleared.set).not.toHaveProperty("times");
  expect(cleared.set.nextAt).toEqual(new Date("2026-01-01T10:00:00Z"));
  expect(cleared.unset).toHaveProperty("times");
});

test("times survive encryption and are sent as null for an interval nudge", async () => {
  const key = await newKey();
  const wire = await encodeNudge(nudge, key, "2026-01-01");
  expect(
    (await decodeNudge({ id: "a", ...wire, notifyDetails: undefined, metOn: undefined }, key))
      .times,
  ).toEqual(rule.times);
  const plain = await encodeNudge({ ...nudge, times: undefined }, key, "2026-01-01");
  expect(plain.times).toBeNull();
  expect(
    await decodeNudge({ id: "a", ...plain, notifyDetails: undefined, metOn: undefined }, key),
  ).not.toHaveProperty("times");
});

const ACCOUNT = "a".repeat(24);

/** Stand in for the nudges collection with one row, recording what is written to it. */
function mockRow(row: { nextAt: Date; metOn?: string; times?: string[] }, zone = "UTC") {
  const doc = {
    _id: new ObjectId(),
    accountId: ACCOUNT,
    payload: "p",
    enabled: true,
    notifyDetails: { title: "Drink water", body: "8 glasses today" },
    ...rule,
    ...row,
  };
  const cursor = {
    sort: () => cursor,
    limit: () => cursor,
    toArray: async () => [{ ...doc }],
    async *[Symbol.asyncIterator]() {
      yield { ...doc };
    },
  };
  const nudges = {
    find: () => cursor,
    updateOne: async (filter: { nextAt: Date }, update: { $set: { nextAt: Date } }) => {
      if (filter.nextAt.getTime() !== doc.nextAt.getTime()) return { modifiedCount: 0 };
      doc.nextAt = update.$set.nextAt;
      return { modifiedCount: 1 };
    },
  };
  spyOn(database, "getDb").mockReturnValue({} as Db);
  spyOn(database, "getCollections").mockReturnValue({
    nudges,
    users: { findOne: async () => ({ timezone: zone }) },
  } as unknown as ReturnType<typeof database.getCollections>);
  spyOn(push, "pushConfigured").mockReturnValue(true);
  const send = spyOn(push, "sendPushToAccount").mockResolvedValue({ sent: 1, errors: [] });
  return { doc, send };
}

test("overlapping polls send a set time once and move to the next one", async () => {
  const slot = new Date("2026-01-01T13:00:00Z");
  const { doc, send } = mockRow({ nextAt: slot });
  const now = new Date("2026-01-01T13:09:00Z");
  await Promise.all([processDueNudges(now), processDueNudges(now)]);
  expect(send).toHaveBeenCalledTimes(1);
  expect(doc.nextAt).toEqual(new Date("2026-01-01T18:30:00Z"));
});

test("a set time stays quiet once the day's goal is met", async () => {
  const { doc, send } = mockRow({ nextAt: new Date("2026-01-01T13:00:00Z"), metOn: "2026-01-01" });
  await processDueNudges(new Date("2026-01-01T13:01:00Z"));
  expect(send).not.toHaveBeenCalled();
  expect(doc.nextAt).toEqual(new Date("2026-01-01T18:30:00Z"));
});

test("a timezone change moves the next reminder to the new zone", async () => {
  const { doc } = mockRow({ nextAt: new Date("2099-01-01T08:00:00Z"), times: ["08:00"] }, KL);
  await refreshNudgeTimezone(ACCOUNT);
  expect(doc.nextAt.toISOString().slice(11, 16)).toBe("00:00");
});
