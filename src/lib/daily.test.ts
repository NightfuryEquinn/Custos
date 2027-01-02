import {
  computeStreak,
  currentPeriod,
  dayInPeriod,
  dueRows,
  editSchedule,
  historicalPeriod,
  newRoutine,
  periodEnd,
  periodStart,
  recoverSchedule,
  restoreRoutine,
  type DailyKind,
  type DailyRoutine,
} from "@/lib/daily";
import { nextDailyReminder, reminderPeriod } from "@/lib/daily-reminder";
import { weekdayOf } from "@/lib/daily";
import { expect, test } from "bun:test";

const KL = "Asia/Kuala_Lumpur";

/** A routine made on `start`. */
const routine = (kind: DailyKind, start: string, weekdays?: number[]): DailyRoutine => ({
  id: "r",
  ...newRoutine({ title: "R", kind, weekdays }, start, `${start}T04:00:00Z`),
});
const none = new Set<string>();

test("biweekly periods are counted from the week the routine starts, across a new year", () => {
  const r = routine("biweekly", "2026-12-23");
  const [rule] = r.schedule;

  expect(rule!.from).toBe("2026-12-21");
  expect(currentPeriod(r, "2027-01-03")).toBe("2026-12-21");
  expect(currentPeriod(r, "2027-01-04")).toBe("2027-01-04");
  expect(periodEnd(rule!, "2026-12-21")).toBe("2027-01-03");
  /* Before the anchor the count runs backwards in the same steps. */
  expect(periodStart(rule!, "2026-12-20")).toBe("2026-12-07");
});

test("monthly periods are calendar months, whatever their length", () => {
  const r = routine("monthly", "2027-01-20");
  const [rule] = r.schedule;

  expect(currentPeriod(r, "2027-01-31")).toBe("2027-01-01");
  expect(currentPeriod(r, "2027-02-28")).toBe("2027-02-01");
  expect(periodEnd(rule!, "2027-02-01")).toBe("2027-02-28");
  expect(periodEnd(rule!, "2028-02-01")).toBe("2028-02-29");
  expect(periodEnd(rule!, "2027-12-01")).toBe("2027-12-31");
});

test("a streak waits for the whole period before counting a miss", () => {
  const monthly = routine("monthly", "2026-10-05");
  const done = new Set(["2026-10-01", "2026-11-01", "2026-12-01"]);
  expect(computeStreak(monthly, done, "2027-01-31")).toEqual({ current: 3, best: 3 });
  expect(computeStreak(monthly, done, "2027-02-01")).toEqual({ current: 0, best: 3 });

  const biweekly = routine("biweekly", "2026-12-07");
  const twice = new Set(["2026-12-07", "2026-12-21"]);
  expect(computeStreak(biweekly, twice, "2027-01-17")).toEqual({ current: 2, best: 2 });
  expect(computeStreak(biweekly, twice, "2027-01-18")).toEqual({ current: 0, best: 2 });
});

test("a change starts a whole period of the new kind and never repeats a done one", () => {
  /* Wednesday 13 January; the first column is the pattern before, the first row the one after. */
  const today = "2027-01-13";
  const starts: Record<string, Record<string, string>> = {
    daily: { weekly: "2027-01-18", biweekly: "2027-01-18", monthly: "2027-02-01" },
    weekly: { daily: "2027-01-18", biweekly: "2027-01-18", monthly: "2027-02-01" },
    biweekly: { daily: "2027-01-14", weekly: "2027-01-18", monthly: "2027-02-01" },
    monthly: { daily: "2027-01-14", weekly: "2027-01-18", biweekly: "2027-01-18" },
  };
  for (const [before, after] of Object.entries(starts))
    for (const [kind, from] of Object.entries(after)) {
      const { schedule } = routine(before as DailyKind, "2026-11-02");
      const next = editSchedule(schedule, { kind: kind as DailyKind }, today, true);
      expect([before, kind, next.at(-1)!.from]).toEqual([before, kind, from]);
      expect(periodStart(next.at(-1)!, from)).toBe(from);
    }
});

test("leaving monthly in the week of a 1st does not begin one more month", () => {
  const { schedule } = routine("monthly", "2027-05-10");
  /* Monday 28 June; 1 July is a Thursday. */
  const next = editSchedule(schedule, { kind: "weekly" }, "2027-06-28", true);
  const r = { ...routine("monthly", "2027-05-10"), schedule: next };

  expect(next.at(-1)!.from).toBe("2027-06-28");
  expect(currentPeriod(r, "2027-07-01")).toBe("2027-06-28");
});

test("with nothing done yet a change applies at once", () => {
  const { schedule } = routine("daily", "2027-01-13");
  const from = (kind: DailyKind) =>
    editSchedule(schedule, { kind }, "2027-01-13", false).at(-1)!.from;

  expect([from("weekly"), from("biweekly"), from("monthly")]).toEqual([
    "2027-01-11",
    "2027-01-11",
    "2027-01-01",
  ]);
});

test("restoring keeps the two-week count and the streak", () => {
  const r = { ...routine("biweekly", "2026-12-07"), archivedOn: "2026-12-10" };
  const back = restoreRoutine(r, new Set(["2026-12-07"]), "2027-01-13");

  expect(currentPeriod(back, "2027-01-13")).toBe("2027-01-04");
  expect(computeStreak(back, new Set(["2026-12-07"]), "2027-01-13").current).toBe(1);

  const month = { ...routine("monthly", "2027-01-05"), archivedOn: "2027-01-10" };
  expect(restoreRoutine(month, none, "2027-01-20").schedule).toEqual(month.schedule);
  const later = restoreRoutine(month, new Set(["2027-01-01"]), "2027-04-02");
  expect(computeStreak(later, new Set(["2027-01-01"]), "2027-04-02").current).toBe(1);
});

test("repairing a lost start never moves the two-week count", () => {
  const history = [{ from: "2027-01-11", kind: "biweekly" as const }];
  const [first] = recoverSchedule(history, "2027-01-10T20:00:00Z");

  expect(periodStart(first!, "2027-01-20")).toBe("2027-01-11");
});

test("any day of a running period stands for it, even with a change waiting", () => {
  const today = "2027-01-13";
  const monthly = routine("monthly", "2026-12-10");
  expect(historicalPeriod(monthly, today, today, none)).toBe("2027-01-01");
  expect(historicalPeriod(monthly, "2026-12-25", today, none)).toBe("2026-12-01");

  const changing = {
    ...monthly,
    schedule: editSchedule(monthly.schedule, { kind: "daily" }, today, true),
  };
  expect(historicalPeriod(changing, today, today, none)).toBe("2027-01-01");
  /* Once the change has begun, the same day opens on its own. */
  expect(historicalPeriod(changing, "2027-01-20", "2027-01-20", none)).toBe("2027-01-20");

  /* A monthly pattern opens no extra days in the weeks before it. */
  const weekly = routine("weekly", "2026-11-02");
  const later = {
    ...weekly,
    schedule: editSchedule(weekly.schedule, { kind: "monthly" }, today, true),
  };
  expect(historicalPeriod(later, "2026-12-01", "2027-02-10", none)).toBe("2026-11-30");
});

test("each tab lists its own kinds, with the last day to do them", () => {
  const today = "2027-01-13";
  const all = (["daily", "weekly", "biweekly", "monthly"] as const).map((kind) => ({
    ...routine(kind, today),
    id: kind,
  }));
  const on = (tab: "today" | "week" | "month") =>
    dueRows(all, [], today, tab).map((row) => `${row.kind} ${row.until}`);

  expect(on("today")).toEqual(["daily 2027-01-13"]);
  expect(on("week").sort()).toEqual(["biweekly 2027-01-24", "weekly 2027-01-17"]);
  expect(on("month")).toEqual(["monthly 2027-01-31"]);
});

test("reminders go out on the chosen day, once a period", () => {
  /** Local days of the next reminders from `start`, in Kuala Lumpur at 19:00. */
  const days = (kind: DailyKind, start: string, day: number | undefined, count: number) => {
    const out: string[] = [];
    let from = new Date(`${start}T00:00:00+08:00`);
    for (let i = 0; i < count; i++) {
      const at = nextDailyReminder(
        { time: "19:00", schedule: routine(kind, start).schedule, day },
        KL,
        from,
      )!;
      out.push(new Date(at.getTime() + 8 * 3_600_000).toISOString().slice(0, 16));
      from = new Date(at.getTime() + 1);
    }

    return out;
  };

  expect(days("weekly", "2027-01-13", undefined, 2)).toEqual([
    "2027-01-18T19:00",
    "2027-01-25T19:00",
  ]);
  expect(days("weekly", "2027-01-13", 4, 2)).toEqual(["2027-01-15T19:00", "2027-01-22T19:00"]);
  expect(days("biweekly", "2027-01-13", 13, 2)).toEqual(["2027-01-24T19:00", "2027-02-07T19:00"]);
  expect(days("monthly", "2027-01-13", 30, 4)).toEqual([
    "2027-01-31T19:00",
    "2027-02-28T19:00",
    "2027-03-31T19:00",
    "2027-04-30T19:00",
  ]);
  expect(days("monthly", "2027-12-31", 0, 2)).toEqual(["2028-01-01T19:00", "2028-02-01T19:00"]);
});

test("a skipped clock hour still reminds on the chosen day", () => {
  /* New York, Sunday 14 March 2027: 02:30 does not exist. */
  const schedule = routine("monthly", "2027-03-01").schedule;
  const at = nextDailyReminder(
    { time: "02:30", schedule, day: 13 },
    "America/New_York",
    new Date("2027-03-02T00:00:00Z"),
  );

  expect(at?.toISOString()).toBe("2027-03-14T07:30:00.000Z");
});

test("a new routine is first reminded today, and a reminder knows its period", () => {
  expect(dayInPeriod("monthly", "2027-01-20")).toBe(19);
  expect(dayInPeriod("biweekly", "2027-01-20")).toBe(weekdayOf("2027-01-20"));
  expect(dayInPeriod("daily", "2027-01-20")).toBe(0);

  const { schedule } = routine("monthly", "2027-01-20");
  expect(reminderPeriod({ time: "19:00", schedule }, "2027-02-15")).toBe("2027-02-01");
});
