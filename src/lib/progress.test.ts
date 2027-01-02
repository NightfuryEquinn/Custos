import { expect, test } from "bun:test";
import type { HealthData, HealthRecord } from "@/lib/health";
import { dayFacts, healthProgress, rangeDays } from "@/lib/progress";

const TODAY = "2027-01-28";
let n = 0;
const log = (day: string, data: HealthData): HealthRecord => ({
  id: String(n++),
  day,
  at: `${day}T08:00:00.000Z`,
  data,
});
const meal = (day: string, kcal: number, protein?: number) =>
  log(day, {
    k: "meal",
    slot: "lunch",
    items: [
      { name: "Food", serving: "1", kcal, n: protein === undefined ? {} : { protein }, qty: 1 },
    ],
  });
const press = (day: string, kg: number, minutes = 30) =>
  log(day, {
    k: "session",
    name: "",
    kg: 70,
    exercises: [{ activity: "weights", name: day < TODAY ? "Press" : " press ", kg, minutes }],
  });

test("averages use logged days only and leave today out", () => {
  const { now } = healthProgress(
    [meal("2027-01-10", 2000, 80), meal("2027-01-20", 1000), meal(TODAY, 100, 5)],
    "weeks4",
    TODAY,
  );
  expect(now.eaten).toBe(1500);
  /* A food without protein makes that day unknown, not low. */
  expect(now.protein).toBe(80);
  expect(now.mealDays).toBe(2);
  expect(now.water).toBeUndefined();
});

test("a period is compared with the equally long one just before it", () => {
  const records = [
    press("2026-12-04", 10),
    press("2027-01-01", 12.5),
    press("2027-01-27", 15, 60),
    press(TODAY, 14),
  ];
  const { now, before, trainedBefore, lifts, bars } = healthProgress(records, "weeks4", TODAY);
  expect([now.workouts, now.minutes, now.burned]).toEqual([3, 120, 350]);
  expect(before.workouts).toBe(1);
  expect(trainedBefore).toBe(true);
  expect(bars).toHaveLength(28);
  /* The same exercise however its name is typed: the first day against the last. */
  expect(lifts.map((l) => [l.days, l.first.kg, l.last.kg])).toEqual([[3, 12.5, 14]]);

  const first = healthProgress(records.slice(1), "weeks4", TODAY);
  expect(first.trainedBefore).toBe(false);
  expect(first.before.eaten).toBeUndefined();
});

test("ranges join up with no day missed or counted twice", () => {
  expect(rangeDays("weeks4", TODAY)).toEqual({
    from: "2027-01-01",
    to: TODAY,
    before: { from: "2026-12-04", to: "2026-12-31" },
  });
  expect(rangeDays("months12", TODAY)).toEqual({
    from: "2026-02-01",
    to: TODAY,
    before: { from: "2025-02-01", to: "2026-01-28" },
  });
  expect(rangeDays("months12", "2028-02-29").before.to).toBe("2027-03-01");
  expect(rangeDays({ from: "2026-12-05", to: "2026-12-18" }, TODAY).before).toEqual({
    from: "2026-11-21",
    to: "2026-12-04",
  });
  /* Nothing is shown from before the first routine began, whatever was picked. */
  for (const [range, from, to] of [
    ["months12", "2026-12-28", TODAY],
    ["days7", "2027-01-22", TODAY],
    [{ from: "2026-12-01", to: TODAY }, "2026-12-28", TODAY],
    [{ from: "2026-12-01", to: "2026-12-05" }, "2026-12-28", "2026-12-28"],
  ] as const)
    expect(rangeDays(range, TODAY, "2026-12-28")).toMatchObject({ from, to });

  const records = Array.from({ length: 400 }, (_, i) =>
    press(new Date(Date.UTC(2027, 0, 28 - i)).toISOString().slice(0, 10), 10),
  );
  for (const [range, count, unit] of [
    ["days7", 7, "day"],
    ["weeks4", 28, "day"],
    ["weeks12", 12, "week"],
    ["months12", 12, "month"],
    [{ from: TODAY, to: TODAY }, 1, "day"],
    [{ from: "2026-12-01", to: "2026-12-31" }, 31, "day"],
    [{ from: "2026-12-01", to: "2027-01-01" }, 5, "week"],
    /* From the 31st, February must still get its own bar. */
    [{ from: "2026-01-31", to: "2026-09-15" }, 9, "month"],
  ] as const) {
    const progress = healthProgress(records, range, TODAY);
    const { bars, from, to, now } = progress;
    expect(progress.unit).toBe(unit);
    expect(bars).toHaveLength(count);
    expect([bars[0]!.key, bars.at(-1)!.to]).toEqual([from, to]);
    expect(bars.reduce((sum, b) => sum + b.workouts, 0)).toBe(now.workouts);
  }
});

test("a day bar shows today so far, and the average still leaves it out", () => {
  const { now, bars } = healthProgress([meal(TODAY, 100)], "days7", TODAY);
  expect(bars.at(-1)!.eaten).toBe(100);
  expect(now.eaten).toBeUndefined();
});

test("a day with only body measurements is not a logged day", () => {
  expect(dayFacts([log("2027-01-10", { k: "measure", waist: 83 })])).toEqual([]);
});
