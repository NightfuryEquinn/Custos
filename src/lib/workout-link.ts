/**
 * Rules that keep a routine and the Exercise template it stands for in step, as pure
 * functions. A check-in is named `routineId:period`, the same as its completion id. Who made a
 * tick is written on the workout, not on the completion, whose size must never change.
 */
import {
  historicalPeriod,
  scheduleAt,
  spansDays,
  type DailyCompletion,
  type DailyRoutine,
} from "@/lib/daily";
import { recordsOf, weightFor, type HealthRecord, type RecordOf } from "@/lib/health";

/** Opens the form for a new routine linked to the workout template whose id follows. */
export const NEW_LINKED_ROUTINE = "new-linked:";

type SessionRecord = RecordOf<"session">;
export type HealthChange = { save?: HealthRecord[]; remove?: string[] };
/** Check-ins to set, by completion id. */
type Checks = { id: string; done: boolean }[];
type LinkState = {
  records: HealthRecord[];
  routines: DailyRoutine[];
  completions: DailyCompletion[];
  today: string;
};

const isSession = (record: HealthRecord): record is SessionRecord => record.data.k === "session";

/** Check-ins a workout stands for: its template's routines, in the period it was done. */
function coveredBy(
  { day, data }: SessionRecord,
  routines: DailyRoutine[],
  recorded: Set<string>,
  today: string,
): string[] {
  if (!data.templateId || !day) return [];

  return routines.flatMap((routine) => {
    if (routine.workout?.templateId !== data.templateId) return [];
    const period = historicalPeriod(routine, day, today, recorded);

    return period ? [`${routine.id}:${period}`] : [];
  });
}

/** The same workout with a new list of ticks it made; an empty list is left out. */
function withTicks(record: SessionRecord, ticked: string[]): SessionRecord {
  const { ticked: _old, ...data } = record.data;

  return { ...record, data: { ...data, ...(ticked.length ? { ticked } : {}) } };
}

/** A workout logged from a template as it is. */
export function sessionFrom(
  template: RecordOf<"workoutTemplate">,
  records: HealthRecord[],
  log: { id: string; at: string; day: string; fromTick?: string },
): HealthRecord {
  const { id, at, day, fromTick } = log;
  const kg = weightFor(records, day);

  return {
    id,
    at,
    day,
    data: {
      k: "session",
      name: template.data.name,
      exercises: template.data.exercises,
      templateId: template.id,
      ...(kg ? { kg } : {}),
      ...(fromTick ? { fromTick } : {}),
    },
  };
}

/**
 * What saving or deleting workouts means for Routine. A new or moved workout ticks its routines; a
 * deleted or moved one takes back only the ticks it made, unless another workout still covers
 * them. Returns the change to save, with the ticks noted on it, and the check-ins to set.
 */
export function planHealthChange(
  change: HealthChange,
  { records, routines, completions, today }: LinkState,
): { change: HealthChange; checks: Checks } {
  const recorded = new Set(completions.map((c) => c.id));
  const done = new Set(completions.filter((c) => c.done).map((c) => c.id));
  const covers = (record: SessionRecord) => coveredBy(record, routines, recorded, today);
  const before = new Map(records.filter(isSession).map((r) => [r.id, r]));
  const checks = new Map<string, boolean>();
  const released = new Set<string>();

  const madeBy = (record: SessionRecord | undefined) => [
    ...(record?.data.ticked ?? []),
    ...(record?.data.fromTick ? [record.data.fromTick] : []),
  ];

  const save = (change.save ?? []).map((record) => {
    if (!isSession(record)) return record;
    const old = before.get(record.id);
    const now = covers(record);
    const kept = madeBy(old).filter((id) => now.includes(id));
    /* An edit only ticks what it newly covers, so a tick undone by hand stays undone. */
    const seen = old ? covers(old) : [];
    const fresh = now.filter((id) => !seen.includes(id) && !done.has(id));

    for (const id of madeBy(old)) if (!now.includes(id)) released.add(id);
    for (const id of fresh) checks.set(id, true);

    return withTicks(record, [...new Set([...kept, ...fresh])]);
  });
  for (const id of change.remove ?? [])
    for (const made of madeBy(before.get(id))) released.add(made);

  const gone = new Set([...(change.remove ?? []), ...save.map((r) => r.id)]);
  const others = [...before.values()].filter((r) => !gone.has(r.id));
  for (const id of released) {
    if (!done.has(id) || checks.get(id)) continue;
    const inSave = save.findIndex((r) => isSession(r) && covers(r).includes(id));
    const heir = inSave >= 0 ? undefined : others.find((r) => covers(r).includes(id));
    /* Another workout still stands for this check-in, so it takes over the tick. */
    if (inSave >= 0) {
      const record = save[inSave] as SessionRecord;
      save[inSave] = withTicks(record, [...(record.data.ticked ?? []), id]);
    } else if (heir) save.push(withTicks(heir, [...(heir.data.ticked ?? []), id]));
    else checks.set(id, false);
  }

  return {
    change: { ...change, save },
    checks: [...checks].map(([id, value]) => ({ id, done: value })),
  };
}

/** The day a tick's workout is logged on, or null for a past week or month, whose day nobody knows. */
function workoutDay(routine: DailyRoutine, period: string, today: string): string | null {
  const rule = scheduleAt(routine.schedule, period);
  if (!rule || !spansDays(rule.kind)) return period;

  return historicalPeriod(routine, today, today, new Set()) === period ? today : null;
}

/**
 * What a tick or untick in Routine means for Exercise. With two-way on, a tick logs the template,
 * and an untick deletes only the workout that tick created. A workout someone logged or edited
 * is `kept`. `checks` are the other routines on the same template, which follow that workout.
 */
export function planTick(
  { routine, period, done }: { routine: DailyRoutine; period: string; done: boolean },
  state: LinkState,
  log: { id: string; at: string },
): { change: HealthChange | null; kept: boolean; checks: Checks } {
  const { records, routines, today } = state;
  const id = `${routine.id}:${period}`;
  /* The tick is saved already, but the list it is read from can still be a moment behind. */
  const completions = [
    ...state.completions.filter((c) => c.id !== id),
    { id, routineId: routine.id, period, done, at: log.at },
  ];
  const recorded = new Set(completions.map((c) => c.id));
  const sessions = records.filter(isSession);
  const standing = sessions.filter(
    (r) =>
      r.data.fromTick !== id &&
      (r.data.ticked?.includes(id) || coveredBy(r, routines, recorded, today).includes(id)),
  );
  const created = sessions.filter((r) => r.data.fromTick === id);

  if (!done) {
    const save: HealthRecord[] = standing
      .filter((r) => r.data.ticked?.includes(id))
      .map((r) =>
        withTicks(
          r,
          r.data.ticked!.filter((tick) => tick !== id),
        ),
      );
    const kept = standing.length > 0;
    if (!created.length) return { change: save.length ? { save } : null, kept, checks: [] };

    const edited = new Map(save.map((r) => [r.id, r]));
    const { change, checks } = planHealthChange(
      { remove: created.map((r) => r.id) },
      { ...state, completions, records: records.map((r) => edited.get(r.id) ?? r) },
    );
    /* A workout can lose this tick and take over another one; the later version has both. */
    for (const r of change.save ?? []) edited.set(r.id, r);

    return { change: { ...change, save: [...edited.values()] }, kept, checks };
  }

  const template = recordsOf(records, "workoutTemplate").find(
    (r) => r.id === routine.workout?.templateId,
  );
  const day = workoutDay(routine, period, today);
  if (!routine.workout?.twoWay || !template || !day || standing.length || created.length)
    return { change: null, kept: false, checks: [] };

  const session = sessionFrom(template, records, { ...log, day, fromTick: id });

  return { ...planHealthChange({ save: [session] }, { ...state, completions }), kept: false };
}
