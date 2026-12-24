import { applyNudgeCheckIn, monthLog, type Nudge, type NudgeCheckIn } from "@/lib/nudge";
import { expect, test } from "bun:test";

const row = {
  target: 8,
  progress: { day: "2026-12-25", count: 3 },
  history: { "2026-12-20": 5 },
} as unknown as Nudge;
const change = (day: string, by: number) =>
  applyNudgeCheckIn(row, { day, change: by } as NudgeCheckIn).nudge;

test("correcting a past day leaves today's count alone", () => {
  const next = change("2026-12-20", 3);

  expect(next.progress).toEqual(row.progress);
  expect(Object.fromEntries(monthLog(next, "2026-12"))).toEqual({
    "2026-12-25": 3,
    "2026-12-20": 8,
  });
});

test("a past day can be filled in or cleared", () => {
  expect(Object.fromEntries(monthLog(change("2026-12-10", 2), "2026-12"))["2026-12-10"]).toBe(2);
  expect(monthLog(change("2026-12-20", -5), "2026-12")).toEqual([["2026-12-25", 3]]);
});
