import {
  dailyKcal,
  readNutrients,
  sumFoods,
  targetsFor,
  type Activity,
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
