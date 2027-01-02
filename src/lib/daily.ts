/**
 * Routines: recurrence, streaks and points as pure functions. The page is called Routine; the
 * code and stored data keep its first name, Daily.
 *
 * Period keys are calendar strings, never timestamps, so a timezone change cannot relabel
 * history. A key is the `YYYY-MM-DD` a period starts on: the day itself, the Monday of a week
 * or of two weeks (weeks run Monday-Sunday), or the 1st of a month. Points and streaks are
 * always derived from completions; nothing here stores a counter.
 */
import { shiftIso } from "@/lib/schedule";
import { zonedLocalToUtcMs } from "@/lib/timezone";

export const DAILY_POINTS = 10;

export const DAILY_KINDS = ["daily", "weekdays", "weekly", "biweekly", "monthly"] as const;
export type DailyKind = (typeof DAILY_KINDS)[number];

/** The page's tabs: what is due today, in a week or two, and in a month. */
export type DailyTab = "today" | "week" | "month";

/** When a Reflections quest is pushed. */
export const QUEST_SLOTS = ["morning", "night"] as const;
export type QuestSlot = (typeof QUEST_SLOTS)[number];
/** The account's two Reflections times, local `HH:mm`. */
export type ReflectTimes = Record<QuestSlot, string>;
export const DEFAULT_REFLECT_TIMES: ReflectTimes = { morning: "08:00", night: "21:00" };
/** Longest quest text the server keeps for a push. */
export const QUEST_TEXT_MAX = 300;

/**
 * One recurrence rule, in force from `from` until the next entry. Weekdays are 0 = Monday … 6 = Sunday.
 * `from` always starts a period, and every other week is counted from it.
 */
export type DailySchedule = { from: string; kind: DailyKind; weekdays?: number[] };

export type DailyRoutine = {
  id: string;
  title: string;
  notes: string;
  /** `day` is how many days into the period to remind, for routines longer than a day. */
  reminder?: { enabled: boolean; time: string; day?: number };
  /** The Exercise template this routine stands for. With `twoWay`, ticking it logs the workout. */
  workout?: { templateId: string; twoWay: boolean };
  /**
   * Set on a Reflections quest: an every-day routine that is reminded by its own words and lives
   * on Reflections instead of Daily. `archivedOn` is the day it was achieved.
   */
  quest?: { slots: QuestSlot[] };
  /** Sorted by `from`; earlier entries stay in force for the periods they covered. */
  schedule: DailySchedule[];
  /** Last day the routine was active; set when archived. */
  archivedOn?: string;
  createdAt: string;
};

/** A checkbox state for one routine in one period. `id` is `${routineId}:${period}`. */
export type DailyCompletion = {
  id: string;
  routineId: string;
  period: string;
  done: boolean;
  at: string;
};

/** 0 = Monday … 6 = Sunday. */
export const weekdayOf = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;

/** The Monday of the week containing `day`. */
export const weekStart = (day: string) => shiftIso(day, -weekdayOf(day));

/** The 1st of the month after the one `day` is in. */
const nextMonth = (day: string) => `${shiftIso(`${day.slice(0, 7)}-01`, 31).slice(0, 7)}-01`;

/** Whether one occurrence lasts longer than a day, so it can be done on any day of it. */
export const spansDays = (kind: DailyKind) => kind !== "daily" && kind !== "weekdays";

/** The period key `day` falls in under a rule. */
export function periodStart({ kind, from }: DailySchedule, day: string): string {
  if (!spansDays(kind)) return day;
  if (kind === "monthly") return `${day.slice(0, 7)}-01`;
  const monday = weekStart(day);
  if (kind === "weekly") return monday;
  const weeks = (Date.parse(monday) - Date.parse(weekStart(from))) / (7 * 86_400_000);

  return weeks % 2 ? shiftIso(monday, -7) : monday;
}

/** The last day of the period that starts on `key`. */
export function periodEnd({ kind }: Pick<DailySchedule, "kind">, key: string): string {
  if (kind === "monthly") return shiftIso(nextMonth(key), -1);

  return shiftIso(key, kind === "weekly" ? 6 : kind === "biweekly" ? 13 : 0);
}

/** The day of a period its reminder goes out. A day past the end, such as 31 June, is the last one. */
export function reminderDay(rule: DailySchedule, key: string, day = 0): string {
  const wanted = shiftIso(key, day);
  const end = periodEnd(rule, key);

  return wanted < end ? wanted : end;
}

/** How many days into a new routine's first period `today` is, so its first reminder is not missed. */
export const dayInPeriod = (kind: DailyKind, today: string) =>
  kind === "monthly" ? Number(today.slice(8)) - 1 : spansDays(kind) ? weekdayOf(today) : 0;

/** The tab a recurrence is listed under. */
export const tabOf = (kind: DailyKind): DailyTab =>
  kind === "monthly" ? "month" : spansDays(kind) ? "week" : "today";

/** Weekdays in Monday-first order, so the same pick always compares equal. */
const sortedDays = (days: number[] | undefined) => [...(days ?? [])].sort((a, b) => a - b);

/** The rule in force on `day`, or null before the routine begins. */
export function scheduleAt(history: DailySchedule[], day: string): DailySchedule | null {
  let hit: DailySchedule | null = null;
  for (const entry of history) {
    if (entry.from > day) break;
    hit = entry;
  }
  return hit;
}

/** Whether `day` starts an occurrence under `rule`. */
function emits(rule: DailySchedule, day: string): boolean {
  if (rule.kind === "weekdays") return !!rule.weekdays?.includes(weekdayOf(day));

  return periodStart(rule, day) === day;
}

/** The period that is due on `today`, or null when nothing is (not scheduled, not started, archived). */
export function currentPeriod(routine: DailyRoutine, today: string): string | null {
  if (routine.archivedOn) return null;
  const rule = scheduleAt(routine.schedule, today);
  if (!rule) return null;
  const period = periodStart(rule, today);

  return emits(rule, period) ? period : null;
}

/**
 * The period Activity can edit on `day`: one scheduled by the rule in force then or by
 * the latest rule, so a new pattern also opens matching past days. A day in `recorded`
 * (completion ids) stays editable whatever the pattern became. Archived pauses stay shut.
 * Every day of the week or month still running stands for that one period, even while a
 * change to another pattern is waiting to start.
 */
export function historicalPeriod(
  routine: DailyRoutine,
  day: string,
  today: string,
  recorded: Set<string>,
): string | null {
  if (day > today || (routine.archivedOn && day > routine.archivedOn)) return null;
  const rule = scheduleAt(routine.schedule, day);
  if (!rule || (rule.kind === "weekdays" && !rule.weekdays?.length)) return null;
  const period = periodStart(rule, day);
  const begun = period >= (routine.schedule[0]?.from ?? day);
  const running = spansDays(rule.kind) && rule === scheduleAt(routine.schedule, today);
  if (running && begun && today <= periodEnd(rule, period)) return period;

  const latest = routine.schedule.at(-1)!;
  const opened = latest.kind !== "biweekly" && latest.kind !== "monthly" && emits(latest, day);
  if (opened || recorded.has(`${routine.id}:${day}`)) return day;

  return begun && emits(rule, period) ? period : null;
}

/** Every occurrence key from the routine's start through `asOf`, ascending. */
function occurrencesUntil(history: DailySchedule[], asOf: string): string[] {
  const keys: string[] = [];
  // ponytail: day-by-day walk, fine for years of history across tens of routines.
  for (let day = history[0]?.from; day && day <= asOf; day = shiftIso(day, 1)) {
    if (emits(scheduleAt(history, day)!, day)) keys.push(day);
  }
  return keys;
}

/** An occurrence is open until its deadline, the last day of its period, passes. */
const isOpen = (history: DailySchedule[], key: string, asOf: string) =>
  asOf <= periodEnd(scheduleAt(history, key)!, key);

/**
 * Consecutive completed occurrences. Unscheduled days never break a streak, an
 * occurrence that is still open is not yet a miss, and an archived routine is
 * evaluated as of its archive day.
 */
export function computeStreak(routine: DailyRoutine, done: Set<string>, today: string) {
  const asOf = routine.archivedOn ?? today;
  let current = 0;
  let best = 0;
  for (const key of occurrencesUntil(routine.schedule, asOf)) {
    if (done.has(key)) best = Math.max(best, ++current);
    else if (!isOpen(routine.schedule, key, asOf)) current = 0;
  }
  return { current, best };
}

/** Lifetime points: one fixed award per completed occurrence, so undo/recheck cannot inflate it. */
export const points = (completions: DailyCompletion[]) =>
  DAILY_POINTS * completions.filter((c) => c.done).length;

/** Where a rule that starts now begins: the period of its kind that `today` is in. */
const firstStart = (kind: DailyKind, today: string) =>
  periodStart({ kind, from: weekStart(today) }, today);

/** A routine that starts in the current eligible period, so no history is owed. */
export function newRoutine(
  input: { title: string; notes?: string; kind: DailyKind; weekdays?: number[] },
  today: string,
  nowIso: string,
): Omit<DailyRoutine, "id"> {
  const rule: DailySchedule = {
    from: firstStart(input.kind, today),
    kind: input.kind,
    ...(input.kind === "weekdays" ? { weekdays: sortedDays(input.weekdays) } : {}),
  };
  return { title: input.title, notes: input.notes ?? "", schedule: [rule], createdAt: nowIso };
}

/** The first day a new pattern can start without touching a period that is already done. */
function changeStart(current: DailyKind | undefined, next: DailyKind, today: string): string {
  if (next === "monthly") return nextMonth(today);
  const monday = shiftIso(weekStart(today), 7);
  if (!spansDays(next)) return current === "weekly" ? monday : shiftIso(today, 1);
  /* A 1st before that Monday would begin one more month, only to close it days later. */
  if (current === "monthly" && nextMonth(today) < monday) return weekStart(today);

  return monday;
}

/**
 * Change the recurrence. With nothing completed it starts in the current period. Otherwise it
 * starts tomorrow, next Monday or on the next 1st, whichever begins a period of the new kind;
 * two weeks or a month still running close early rather than hold the change back. Earlier
 * periods always keep their rule, so Activity can still edit them.
 */
export function editSchedule(
  history: DailySchedule[],
  next: Omit<DailySchedule, "from">,
  today: string,
  hasCompletions: boolean,
): DailySchedule[] {
  if (next.kind === "weekdays") next = { ...next, weekdays: sortedDays(next.weekdays) };

  const kept = history.filter((entry) => entry.from <= today); // drops a pending future change
  const current = scheduleAt(kept, today);
  if (current && current.kind === next.kind && String(current.weekdays) === String(next.weekdays)) {
    return kept;
  }
  const from = hasCompletions
    ? changeStart(current?.kind, next.kind, today)
    : firstStart(next.kind, today);

  return [...kept.filter((entry) => entry.from < from), { from, ...next }];
}

/**
 * Editing a routine with nothing completed used to erase its earlier rules. A first
 * rule that starts after the creation day is that damage: the old rule is gone, so
 * the earliest surviving one is extended back to when the routine began.
 */
export function recoverSchedule(history: DailySchedule[], createdAt: string): DailySchedule[] {
  const [first, ...rest] = history;
  if (!first) return history;

  const from = periodStart(first, createdAt.slice(0, 10));

  return from < first.from ? [{ ...first, from }, ...rest] : history;
}

/**
 * Bring an archived routine back. Completions were never touched, so points are
 * intact; the streak is kept by pausing the schedule over the archived gap (a
 * rule that emits nothing, so those days are unscheduled rather than missed) and
 * resuming the latest recurrence in the current period. An occurrence still open
 * and unchecked on the archive day sits inside the pause, so it is no miss either.
 */
export function restoreRoutine(
  routine: DailyRoutine,
  done: Set<string>,
  today: string,
): DailyRoutine {
  const { archivedOn, ...active } = routine;
  const last = routine.schedule.at(-1);
  if (!archivedOn || !last) return active;

  const rule = scheduleAt(routine.schedule, archivedOn);
  const key = rule && periodStart(rule, archivedOn);
  const openKey = key && emits(rule, key) ? key : null;
  const pauseFrom = openKey && !done.has(openKey) ? openKey : shiftIso(archivedOn, 1);
  const resumeFrom = periodStart(last, today);
  // Restored within the period it was archived in: nothing was skipped, so no gap to bridge.
  if (resumeFrom <= pauseFrom) return active;

  const resume: DailySchedule = {
    from: resumeFrom,
    kind: last.kind,
    ...(last.kind === "weekdays" ? { weekdays: sortedDays(last.weekdays) } : {}),
  };
  const pause: DailySchedule = { from: pauseFrom, kind: "weekdays", weekdays: [] };
  const kept = routine.schedule.filter((entry) => entry.from < pauseFrom);

  return { ...active, schedule: [...kept, pause, resume] };
}

/** Milliseconds from `nowMs` until the first instant of the day after `today` in `timeZone`. */
export const msUntilNextDay = (today: string, timeZone: string, nowMs: number) =>
  zonedLocalToUtcMs(shiftIso(today, 1), "00:00", timeZone) - nowMs;

/** One checklist row: a routine, the period due now, and where it stands. */
export type DailyRow = {
  routine: DailyRoutine;
  period: string;
  done: boolean;
  streak: { current: number; best: number };
  kind: DailyKind;
  /** Last day it can be done. */
  until: string;
};

/**
 * The routines due on `today` for one tab: Today holds daily and selected-weekday routines,
 * Week holds weekly and biweekly ones, Month the monthly ones. Incomplete rows come first and
 * completed rows stay visible beneath them.
 */
export function dueRows(
  routines: DailyRoutine[],
  completions: DailyCompletion[],
  today: string,
  tab: DailyTab,
): DailyRow[] {
  const doneBy = new Map<string, Set<string>>();
  for (const c of completions) {
    if (c.done) doneBy.set(c.routineId, (doneBy.get(c.routineId) ?? new Set()).add(c.period));
  }
  const rows: DailyRow[] = [];
  for (const routine of routines) {
    const period = currentPeriod(routine, today);
    const rule = scheduleAt(routine.schedule, today);
    if (!period || !rule || tabOf(rule.kind) !== tab) continue;
    const doneSet = doneBy.get(routine.id) ?? new Set<string>();
    rows.push({
      routine,
      period,
      done: doneSet.has(period),
      streak: computeStreak(routine, doneSet, today),
      kind: rule.kind,
      until: periodEnd(rule, period),
    });
  }

  return rows.sort(
    (a, b) =>
      Number(a.done) - Number(b.done) || a.routine.createdAt.localeCompare(b.routine.createdAt),
  );
}

/** History follows the tab's routine kind, including routines not due today. */
export function activityRoutines(
  routines: DailyRoutine[],
  today: string,
  tab: DailyTab,
): DailyRoutine[] {
  return routines.filter((routine) => {
    const asOf = routine.archivedOn && routine.archivedOn < today ? routine.archivedOn : today;
    const rule = scheduleAt(routine.schedule, asOf);
    return !!rule && tabOf(rule.kind) === tab;
  });
}

/**
 * Active routines with nothing due today (a weekday routine on an off day, or one that
 * starts later). Listing them keeps every routine reachable for editing and archiving.
 */
export const idleRoutines = (routines: DailyRoutine[], today: string) =>
  routines.filter((r) => !r.archivedOn && currentPeriod(r, today) === null);

/** How many of a tab's rows are done. */
export const progressOf = (rows: DailyRow[]) => ({
  done: rows.filter((r) => r.done).length,
  total: rows.length,
});
