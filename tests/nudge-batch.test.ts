import { applyNudgeCheckIn, mergeNudgeCheckIns, type Nudge, type NudgeCheckIn } from "@/lib/nudge";
import { expect, test } from "bun:test";

const day = "2026-12-25";
const row = (count: number) => ({ target: 8, progress: { day, count } }) as unknown as Nudge;
const tap = (change: number, id = "later") => ({ id, day, change }) as NudgeCheckIn;
/** Queue the first tap, then fold the rest into it. */
const batch = (from: number, [first, ...rest]: number[]) =>
  rest.reduce(
    (queued, change) => mergeNudgeCheckIns(queued, tap(change)),
    applyNudgeCheckIn(row(from), tap(first!, "first")).event,
  );

test("a run of taps becomes one check-in with the first tap's id", () => {
  expect(batch(3, [1, 1, 1, -1])).toMatchObject({ id: "first", change: 2, delta: 2, count: 5 });
});

test("a batch lands on the same count as sending each tap", () => {
  for (const taps of [
    [-5, 5],
    [-1, -1, 1],
    [2, -5, 1, 1],
  ]) {
    const single = taps.reduce((nudge, by) => applyNudgeCheckIn(nudge, tap(by)).nudge, row(1));
    expect(applyNudgeCheckIn(row(1), batch(1, taps)).nudge.progress).toEqual(single.progress);
  }
});

test("taps that cancel out leave no change to send", () => {
  expect(batch(3, [1, -1]).delta).toBe(0);
});
