import { newRoutine, restoreRoutine, type DailyRoutine } from "@/lib/daily";
import { dayStreak, levelOf, levelStart, lifeScore, type LifeInput } from "@/lib/level";
import { expect, test } from "bun:test";

const ZONE = "Asia/Kuala_Lumpur";
const TODAY = "2026-12-30"; // a Wednesday
const none: LifeInput = {
  routines: [],
  completions: [],
  quests: [],
  questCompletions: [],
  nudges: [],
  savings: [],
  health: [],
};
/** A finished check-in. */
const tick = (routineId: string, period: string, at = `${period}T04:00:00Z`) => ({
  id: `${routineId}:${period}`,
  routineId,
  period,
  done: true,
  at,
});

test("a level starts exactly at its border", () => {
  for (let level = 1; level < 200; level++) {
    expect(levelOf(levelStart(level))).toBe(level);
    expect(levelOf(levelStart(level + 1) - 1)).toBe(level);
  }
});

test("a streak survives an open today and ends after a missed day", () => {
  expect(dayStreak(["2026-12-28", "2026-12-29"], TODAY)).toEqual({ streak: 2, best: 2 });
  expect(dayStreak(["2026-12-26", "2026-12-27", "2026-12-28"], TODAY)).toEqual({
    streak: 0,
    best: 3,
  });
  expect(dayStreak([], TODAY)).toEqual({ streak: 0, best: 0 });
});

test("meals and workouts count once a day, and weights not at all", () => {
  const meal = { k: "meal", slot: "lunch", items: [] } as const;
  const { points, sources } = lifeScore(
    {
      ...none,
      health: [
        { id: "a", day: TODAY, at: "", data: { ...meal, items: [] } },
        { id: "b", day: TODAY, at: "", data: { ...meal, items: [] } },
        { id: "c", day: TODAY, at: "", data: { k: "session", name: "", exercises: [] } },
        { id: "d", day: TODAY, at: "", data: { k: "weight", kg: 70 } },
      ],
    },
    TODAY,
    ZONE,
  );
  expect(points).toBe(20);
  expect(sources.meals).toEqual({ points: 10, today: 10 });
});

test("a nudge pays half at 25%, 50% and 75%, and in full at its goal", () => {
  /** Today's points for a count towards a goal. */
  const run = (count: number, target: number) =>
    lifeScore(
      { ...none, nudges: [{ target, progress: { day: TODAY, count }, history: {} }] },
      TODAY,
      ZONE,
    ).today;
  expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((count) => run(count, 8))).toEqual([
    0, 0, 5, 5, 10, 10, 15, 15, 25, 25,
  ]);
  expect(run(1, 1)).toBe(10); // one tap is one act
  expect([1, 2].map((count) => run(count, 2))).toEqual([5, 15]);
  expect([1, 2, 3].map((count) => run(count, 3))).toEqual([5, 10, 20]);

  const nudge = {
    target: 8,
    progress: { day: TODAY, count: 7 },
    history: { "2026-12-28": 8, "2026-12-29": 3, [TODAY]: 9 },
  };
  expect(lifeScore({ ...none, nudges: [nudge] }, TODAY, ZONE)).toMatchObject({
    points: 45,
    today: 15,
    streak: 3,
  });
});

test("a weekly tick counts on the day it was made, inside its own week", () => {
  const weekly: DailyRoutine = {
    id: "w",
    ...newRoutine({ title: "Call home", kind: "weekly" }, TODAY, `${TODAY}T00:00:00Z`),
  };
  const run = (at: string) =>
    lifeScore(
      { ...none, routines: [weekly], completions: [tick("w", "2026-12-28", at)] },
      TODAY,
      ZONE,
    ).today;
  expect(run("2026-12-30T01:00:00Z")).toBe(10);
  expect(run("2026-12-29T17:00:00Z")).toBe(10); // already Wednesday in Kuala Lumpur
  expect(run("2027-01-06T01:00:00Z")).toBe(0); // ticked a week late
});

test("achieving a quest pays 100 and bringing it back takes that away, keeping its days", () => {
  const quest: DailyRoutine = {
    id: "q",
    ...newRoutine({ title: "Swim", kind: "daily" }, "2026-12-29", "2026-12-29T00:00:00Z"),
    quest: { slots: ["morning"] },
  };
  const questCompletions = [tick("q", "2026-12-29"), tick("q", TODAY)];
  const achieved = { ...quest, archivedOn: TODAY };
  const back = restoreRoutine(achieved, new Set(["2026-12-29", TODAY]), TODAY);
  const run = (q: DailyRoutine) =>
    lifeScore({ ...none, quests: [q], questCompletions }, TODAY, ZONE);

  expect(run(quest)).toMatchObject({ points: 20, level: 1, streak: 2 });
  expect(run(achieved)).toMatchObject({ points: 120, level: 2, today: 110 });
  expect(run(back).points).toBe(20);
  expect(back.quest).toEqual({ slots: ["morning"] });
});

test("every 100 saved is a point, following each wallet's balance", () => {
  /** Score a list of [day, amount, wallet]. */
  const run = (...rows: [day: string, amount: number, wallet?: string][]) =>
    lifeScore(
      { ...none, savings: rows.map(([day, amount, wallet = "a"]) => ({ day, amount, wallet })) },
      TODAY,
      ZONE,
    );
  const before = "2026-12-29";

  expect(run([before, 99.99]).points).toBe(0);
  expect(run([TODAY, 50], [before, 50])).toMatchObject({ points: 1, today: 1, streak: 1 });
  expect(run([before, 33.33], [TODAY, 66.67]).points).toBe(1);
  expect(run([before, 1000], [TODAY, -400])).toMatchObject({ points: 6, today: -4, best: 1 });
  expect(run([TODAY, 500], [TODAY, -500])).toMatchObject({ points: 0, today: 0, streak: 0 });
  expect(run([TODAY, 50, "a"], [TODAY, 50, "b"]).points).toBe(0);
  expect(run([before, -900, "a"], [TODAY, 200, "b"]).points).toBe(2);
  expect(run(["2026-12-31", 1000])).toMatchObject({ points: 0, best: 0 });
});
