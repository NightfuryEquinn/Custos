import {
  burnOf,
  dailyKcal,
  kmhOf,
  metOf,
  paceOf,
  readNutrients,
  stepServings,
  sumFoods,
  targetsFor,
  type Activity,
  type Exercise,
  type HealthProfile,
  type Sex,
} from "@/lib/health";
import { nudgeBody } from "@/lib/nudge";
import { expect, test } from "bun:test";

const YEAR = 2026;
/** Aged 30, 160 cm; used at 60 kg. */
const profile = (sex: Sex, activity: Activity, more: Partial<HealthProfile> = {}) =>
  ({
    k: "profile",
    birthYear: 1996,
    sex,
    heightCm: 160,
    activity,
    goal: "keep",
    levels: {},
    overrides: {},
    ...more,
  }) satisfies HealthProfile;

test("daily energy follows the 2023 equations", () => {
  /* Worked by hand from the published table, such as 584.90 − 210.3 + 915.2 + 702.6. */
  const expected: [Sex, Activity, number][] = [
    ["female", "low", 1992.4],
    ["female", "light", 2149.87],
    ["female", "moderate", 2286.75],
    ["female", "high", 2506.33],
    ["male", "low", 2314.17],
    ["male", "light", 2480.97],
    ["male", "moderate", 2677.72],
    ["male", "high", 2801.42],
  ];
  for (const [sex, activity, kcal] of expected)
    expect(dailyKcal(profile(sex, activity), 60, YEAR)).toBe(kcal);
});

test("a goal moves energy, but never under the floor or from an underweight body", () => {
  const lose = profile("female", "low", { goal: "lose" });
  expect(dailyKcal(lose, 60, YEAR)).toBe(1492.4);
  expect(dailyKcal(lose, 40, YEAR)).toBe(1758.2);
  expect(dailyKcal({ ...lose, birthYear: 1926, heightCm: 130 }, 45, YEAR)).toBe(1200);
});

test("the water goal follows sex, a typed goal, and the expecting switch", () => {
  const goal = (p: HealthProfile) => targetsFor(p, undefined, YEAR).water?.target;
  expect(goal(profile("female", "low"))).toBe(2200);
  expect(goal(profile("male", "low"))).toBe(3000);
  expect(goal(profile("male", "low", { overrides: { water: 1500 } }))).toBe(1500);
  expect(goal(profile("female", "low", { expecting: true }))).toBeUndefined();
  expect(goal(profile("female", "low", { expecting: true, overrides: { water: 2300 } }))).toBe(
    2300,
  );
});

test("plenty of vitamin A from food is not called high", () => {
  const carrots = { name: "Carrots", serving: "", kcal: 80, n: { vitA: 1670 }, qty: 3 };
  const readings = readNutrients(
    sumFoods([carrots]),
    targetsFor(profile("female", "low"), 60, YEAR),
  );
  expect(readings.find((r) => r.key === "vitA")?.status).toBe("ok");
});

test("a water notification never says the goal", () => {
  const nudge = { target: 2200, unit: "ml", description: "" };
  expect(nudgeBody(nudge)).toContain("2200");
  expect(nudgeBody({ ...nudge, water: true })).not.toMatch(/\d/);
  expect(nudgeBody({ ...nudge, water: true, description: "A glass" })).toBe("A glass");
});

test("speed and incline change the burn, and nothing else does", () => {
  const met = (e: Partial<Exercise>) =>
    Math.round(metOf({ activity: "walk", minutes: 30, ...e }) * 100) / 100;
  /* No speed typed: the plain value, so workouts from before 11.3.0 keep their burn. */
  expect(met({})).toBe(3.8);
  expect(met({ incline: 12 })).toBe(3.8);
  expect(burnOf([{ activity: "weights", minutes: 30, sets: 3, reps: 12, kg: 15 }], 70)).toBe(87.5);
  /* Worked by hand: 80 m/min flat is 8, the climb 17.28, resting 3.5, all over 3.5. */
  expect(met({ kmh: 4.8, incline: 12 })).toBe(8.22);
  expect(met({ kmh: 4.8 })).toBe(3.29);
  expect(met({ activity: "run", kmh: 9.7 })).toBe(10.24);
  expect(met({ activity: "run", kmh: 9.7, incline: 5 })).toBe(12.32);
  for (const [kmh, value] of [
    [11.99, 3.5],
    [12, 5.8],
    [16.1, 6.8],
    [19.3, 8],
    [22.5, 10],
    [25.7, 12],
    [32.2, 16.8],
  ] as const)
    expect(met({ activity: "cycle", kmh, incline: 10 })).toBe(value);
  /* A 2:00 split is 202 W by Concept2's own calculator, and 2:31 just clears 100 W. */
  for (const [min, sec, value] of [
    [2, 0, 14],
    [2, 1, 11],
    [2, 31, 7.5],
    [2, 32, 5],
  ] as const)
    expect(met({ activity: "row", kmh: kmhOf(min, sec, 500) })).toBe(value);
  for (const [min, sec, value] of [
    [1, 12, 14.5],
    [1, 44, 10.5],
    [2, 18, 8],
    [2, 20, 5.8],
  ] as const)
    expect(met({ activity: "swim", kmh: kmhOf(min, sec, 100) })).toBe(value);
  /* An activity without a speed formula ignores one. */
  expect(met({ activity: "spin", kmh: 30 })).toBe(9);
});

test("a pace reads back exactly as it was typed", () => {
  for (const per of [100, 500, 1000])
    for (let seconds = 45; seconds <= 3600; seconds++) {
      const typed = { min: Math.floor(seconds / 60), sec: seconds % 60 };
      expect(paceOf(kmhOf(typed.min, typed.sec, per), per)).toEqual(typed);
    }
  expect(kmhOf(0, 0)).toBeNaN();
});

test("servings step through a half, then whole numbers, then remove", () => {
  expect([2.5, 2, 1, 0.5, 0].map((n) => stepServings(n, -1))).toEqual([2, 1, 0.5, 0, 0]);
  expect([0, 0.25, 0.5, 1.5, 2, 100].map((n) => stepServings(n, 1))).toEqual([
    1, 0.5, 1, 2, 3, 100,
  ]);
});
