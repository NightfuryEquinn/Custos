import { newRoutine, type DailyCompletion, type DailyKind, type DailyRoutine } from "@/lib/daily";
import type { HealthRecord } from "@/lib/health";
import { planHealthChange, planTick, type HealthChange } from "@/lib/workout-link";
import { expect, test } from "bun:test";

/* Wednesday. */
const TODAY = "2027-01-13";
const LOG = { id: "made", at: `${TODAY}T04:00:00Z` };
const PERIOD: Record<string, string> = {
  daily: TODAY,
  weekly: "2027-01-11",
  biweekly: "2027-01-11",
  monthly: "2027-01-01",
};

const template: HealthRecord = {
  id: "t",
  at: "2027-01-01T00:00:00Z",
  data: { k: "workoutTemplate", name: "Push", exercises: [{ activity: "weights", minutes: 30 }] },
};
/** A workout from the template. */
const workout = (id: string, day: string, extra: object = {}): HealthRecord => ({
  id,
  day,
  at: `${day}T05:00:00Z`,
  data: { k: "session", name: "Push", exercises: [], templateId: "t", ...extra },
});
/** A routine linked to the template. */
const linked = (id: string, kind: DailyKind, twoWay = true, weekdays?: number[]): DailyRoutine => ({
  id,
  ...newRoutine({ title: id, kind, weekdays }, "2026-12-14", "2026-12-14T00:00:00Z"),
  ...(kind === "biweekly" ? { schedule: [{ from: "2026-12-14", kind }] } : {}),
  workout: { templateId: "t", twoWay },
});

/** Both sides in memory, changed only through the rules the app uses. */
function world(routines: DailyRoutine[], records: HealthRecord[] = [template]) {
  const done = new Map<string, boolean>();
  let rows = records;
  const state = () => ({
    records: rows,
    routines,
    today: TODAY,
    completions: [...done].map(([id, value]): DailyCompletion => {
      const [routineId, period] = id.split(":") as [string, string];

      return { id, routineId, period, done: value, at: LOG.at };
    }),
  });
  /** Save and delete records, then set the check-ins. */
  const apply = (change: HealthChange | null, checks: { id: string; done: boolean }[]) => {
    const saved = change?.save ?? [];
    const gone = new Set([...(change?.remove ?? []), ...saved.map((r) => r.id)]);
    rows = [...rows.filter((r) => !gone.has(r.id)), ...saved];
    for (const check of checks) done.set(check.id, check.done);
  };

  return {
    /** Save or delete a workout in Exercise. */
    change(change: HealthChange) {
      const plan = planHealthChange(change, state());
      apply(plan.change, plan.checks);
    },
    /** Tick or untick in Routine; says whether a workout was left alone. */
    tick(id: string, value: boolean) {
      const [routineId, period] = id.split(":") as [string, string];
      const routine = routines.find((r) => r.id === routineId)!;
      done.set(id, value);
      const plan = planTick({ routine, period, done: value }, state(), LOG);
      apply(plan.change, plan.checks);

      return plan.kept;
    },
    ticks: () => [...done].flatMap(([id, value]) => (value ? id : [])).sort(),
    workouts: () => rows.filter((r) => r.data.k === "session").map((r) => r.id),
  };
}

for (const kind of ["daily", "weekly", "biweekly", "monthly"] as const) {
  const id = `a:${PERIOD[kind]}`;
  const a = linked("a", kind);

  test(`${kind}: a workout ticks the routine, and deleting it takes the tick back`, () => {
    const w = world([a]);
    w.change({ save: [workout("s", TODAY)] });
    expect(w.ticks()).toEqual([id]);
    w.change({ remove: ["s"] });
    expect(w.ticks()).toEqual([]);
  });

  test(`${kind}: a tick logs the workout, and unticking removes only that one`, () => {
    const w = world([a]);
    w.tick(id, true);
    expect(w.workouts()).toEqual(["made"]);
    expect(w.tick(id, false)).toBe(false);
    expect(w.workouts()).toEqual([]);

    w.change({ save: [workout("mine", TODAY)] });
    expect(w.tick(id, false)).toBe(true);
    expect(w.workouts()).toEqual(["mine"]);
  });

  test(`${kind}: one-way ticks log nothing`, () => {
    const w = world([linked("a", kind, false)]);
    w.tick(id, true);
    expect(w.workouts()).toEqual([]);
  });

  test(`${kind}: ticking one routine ticks the others on the template, and back`, () => {
    const w = world([a, linked("b", "weekly"), linked("c", "monthly", false)]);
    w.tick(id, true);
    expect(w.ticks()).toEqual([id, "b:2027-01-11", "c:2027-01-01"]);
    expect(w.workouts()).toEqual(["made"]);
    w.tick(id, false);
    expect(w.ticks()).toEqual([]);
    expect(w.workouts()).toEqual([]);
  });
}

test("a sibling ticked by hand stays ticked", () => {
  const w = world([linked("a", "daily"), linked("b", "weekly", false)]);
  w.tick("b:2027-01-11", true);
  w.tick(`a:${TODAY}`, true);
  w.tick(`a:${TODAY}`, false);
  expect(w.ticks()).toEqual(["b:2027-01-11"]);
});

test("a sibling stays ticked while another workout covers it", () => {
  const w = world([linked("a", "daily"), linked("b", "monthly")]);
  w.tick(`a:${TODAY}`, true);
  w.change({ save: [workout("early", "2027-01-05")] });
  w.tick(`a:${TODAY}`, false);
  expect(w.ticks()).toEqual(["a:2027-01-05", "b:2027-01-01"]);
  w.change({ remove: ["early"] });
  expect(w.ticks()).toEqual([]);
});

test("an edited workout outlives the tick that made it", () => {
  const w = world([linked("a", "daily")]);
  w.tick(`a:${TODAY}`, true);
  w.change({ save: [workout("made", TODAY)] });
  expect(w.tick(`a:${TODAY}`, false)).toBe(true);
  expect(w.workouts()).toEqual(["made"]);
});

test("a second workout in the period adds nothing and keeps the tick when one goes", () => {
  const w = world([linked("a", "monthly")]);
  w.change({ save: [workout("s1", "2027-01-04")] });
  w.change({ save: [workout("s2", TODAY)] });
  w.change({ remove: ["s1"] });
  expect(w.ticks()).toEqual(["a:2027-01-01"]);
  w.change({ remove: ["s2"] });
  expect(w.ticks()).toEqual([]);
});

test("a past week or month is ticked without guessing the day of a workout", () => {
  const w = world([linked("a", "weekly"), linked("b", "biweekly"), linked("c", "monthly")]);
  for (const id of ["a:2027-01-04", "b:2026-12-28", "c:2026-12-01"]) w.tick(id, true);
  expect(w.workouts()).toEqual([]);
});

test("unscheduled days, archived routines and deleted templates do nothing", () => {
  const off = world([linked("a", "weekdays", true, [0, 2, 4])]);
  off.change({ save: [workout("s", "2027-01-12")] });
  expect(off.ticks()).toEqual([]);

  const archived = world([{ ...linked("a", "monthly"), archivedOn: "2027-01-10" }]);
  archived.change({ save: [workout("s", TODAY)] });
  expect(archived.ticks()).toEqual([]);

  const dead = world([linked("a", "monthly")], []);
  dead.tick("a:2027-01-01", true);
  expect(dead.ticks()).toEqual(["a:2027-01-01"]);
  expect(dead.workouts()).toEqual([]);
});
