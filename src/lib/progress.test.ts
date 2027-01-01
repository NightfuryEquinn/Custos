import { expect, test } from "bun:test";
import type { HealthData, HealthRecord } from "@/lib/health";
import { healthProgress, periodDays } from "@/lib/progress";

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

test("periods join up with no day missed or counted twice", () => {
  expect(periodDays("weeks4", TODAY)).toEqual({
    from: "2027-01-01",
    before: { from: "2026-12-04", to: "2026-12-31" },
  });
  expect(periodDays("months12", TODAY)).toEqual({
    from: "2026-02-01",
    before: { from: "2025-02-01", to: "2026-01-28" },
  });
  expect(periodDays("months12", "2028-02-29").before.to).toBe("2027-03-01");

  for (const [period, count] of [
    ["weeks4", 28],
    ["weeks12", 12],
    ["months12", 12],
  ] as const) {
    const { bars, from, now } = healthProgress(
      Array.from({ length: 400 }, (_, i) =>
        press(new Date(Date.UTC(2027, 0, 28 - i)).toISOString().slice(0, 10), 10),
      ),
      period,
      TODAY,
    );
    expect(bars).toHaveLength(count);
    expect(bars[0]!.key).toBe(from);
    expect(bars.reduce((sum, b) => sum + b.workouts, 0)).toBe(now.workouts);
  }
});
