import {
  activityOf,
  kmOf,
  metOf,
  sessionBurn,
  sumFoods,
  weightFor,
  type ActivityId,
  type Exercise,
  type ExerciseGroup,
  type HealthRecord,
} from "@/lib/health";
import { shiftIso, spanDays } from "@/lib/schedule";

/**
 * How eating and training change over time, worked out on the device from health records. A day
 * with nothing logged is unknown, so it never counts as zero in an average.
 */

export const PRESETS = ["days7", "weeks4", "weeks12", "months12"] as const;
export type Preset = (typeof PRESETS)[number];
/** The dates a graph covers: a length that ends today, or two days someone picked. */
export type Range = Preset | { from: string; to: string };

const LENGTHS = { days7: 7, weeks4: 28, weeks12: 84 };

/** Everything logged on one day. A figure is absent when nothing was logged to work it out from. */
export type DayFacts = {
  day: string;
  workouts: number;
  minutes: number;
  groups: Record<ExerciseGroup, number>;
  km: number;
  burned?: number;
  eaten?: number;
  /** Grams, absent when a food that day left its protein blank. */
  protein?: number;
  water?: number;
  weight?: number;
};

/** Every day with a log, oldest first. */
export function dayFacts(records: HealthRecord[]): DayFacts[] {
  const days = new Map<string, DayFacts>();
  const foods = new Map<string, Parameters<typeof sumFoods>[0]>();

  for (const { day, data } of [...records].sort((a, b) => a.at.localeCompare(b.at))) {
    /* Measurements are not part of these figures, so they alone do not make a logged day. */
    if (!day || data.k === "measure") continue;
    const row: DayFacts = days.get(day) ?? {
      day,
      workouts: 0,
      minutes: 0,
      groups: { strength: 0, dynamic: 0, aerobic: 0 },
      km: 0,
    };
    days.set(day, row);
    if (data.k === "weight") row.weight = data.kg;
    if (data.k === "water") row.water = data.ml;
    if (data.k === "meal") foods.set(day, [...(foods.get(day) ?? []), ...data.items]);
    if (data.k !== "session") continue;
    const burned = sessionBurn(data, data.kg ?? weightFor(records, day));
    if (burned !== undefined) row.burned = (row.burned ?? 0) + burned;
    row.workouts++;
    for (const e of data.exercises) {
      row.minutes += e.minutes;
      row.groups[activityOf(e.activity)?.group ?? "strength"] += e.minutes;
      row.km += kmOf(e);
    }
  }
  for (const [day, items] of foods) {
    const { kcal, n, partial } = sumFoods(items);
    Object.assign(days.get(day)!, {
      eaten: kcal,
      ...(partial.has("protein") ? {} : { protein: n.protein }),
    });
  }

  return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
}

/** Same date `years` earlier. 29 February becomes 1 March, which is still one day. */
const yearBefore = (day: string) =>
  shiftIso(`${Number(day.slice(0, 4)) - 1}${day.slice(4, 8)}01`, Number(day.slice(8)) - 1);

/** The 1st of the month after this day. */
const nextMonth = (day: string) => `${shiftIso(`${day.slice(0, 8)}01`, 31).slice(0, 7)}-01`;

/**
 * First and last day of a range, and the equally long one just before it that it is compared with.
 * Days before `earliest` are left out.
 */
export function rangeDays(
  range: Range,
  today: string,
  earliest?: string,
): { from: string; to: string; before: { from: string; to: string } } {
  if (earliest) {
    const { from, to } = rangeDays(range, today);
    const held = (day: string) => (day < earliest ? earliest : day);

    return rangeDays({ from: held(from), to: held(to) }, today);
  }
  if (range === "months12") {
    const from = nextMonth(yearBefore(today));

    return { from, to: today, before: { from: yearBefore(from), to: yearBefore(today) } };
  }
  const { from, to } =
    typeof range === "string" ? { from: shiftIso(today, 1 - LENGTHS[range]), to: today } : range;
  const length = spanDays({ date: from, endDate: to });

  return { from, to, before: { from: shiftIso(from, -length), to: shiftIso(from, -1) } };
}

/** Mean of the days that have a figure. */
function mean(rows: DayFacts[], key: "eaten" | "protein" | "water"): number | undefined {
  const values = rows.flatMap((row) => row[key] ?? []);

  return values.length ? values.reduce((sum, n) => sum + n, 0) / values.length : undefined;
}

/** Totals and averages over some days. Today is still being eaten, so averages leave it out. */
function summed(rows: DayFacts[], today: string) {
  const total = (pick: (row: DayFacts) => number) => rows.reduce((sum, row) => sum + pick(row), 0);
  const whole = rows.filter((row) => row.day !== today);

  return {
    workouts: total((r) => r.workouts),
    minutes: total((r) => r.minutes),
    km: total((r) => r.km),
    burned: rows.some((r) => r.burned !== undefined) ? total((r) => r.burned ?? 0) : undefined,
    groups: {
      strength: total((r) => r.groups.strength),
      dynamic: total((r) => r.groups.dynamic),
      aerobic: total((r) => r.groups.aerobic),
    },
    eaten: mean(whole, "eaten"),
    protein: mean(whole, "protein"),
    water: mean(whole, "water"),
    mealDays: whole.filter((r) => r.eaten !== undefined).length,
  };
}

/** What one bar stands for. Longer ranges use wider steps, so the bars stay readable. */
function unitOf(from: string, to: string): "day" | "week" | "month" {
  const days = spanDays({ date: from, endDate: to });

  return days <= 31 ? "day" : days <= 26 * 7 ? "week" : "month";
}

/** The bars of a range: every day, every 7 days or every month. The last one stops at `to`. */
function barsOf(from: string, to: string) {
  const unit = unitOf(from, to);
  const bars: { key: string; to: string }[] = [];
  for (let key = from; key <= to;) {
    const next = unit === "month" ? nextMonth(key) : shiftIso(key, unit === "week" ? 7 : 1);
    const last = shiftIso(next, -1);
    bars.push({ key, to: last < to ? last : to });
    key = next;
  }

  return bars;
}

/** What an exercise is compared on: the weight lifted, or the speed and incline. */
export type Mark = Pick<Exercise, "activity" | "kg" | "kmh" | "incline" | "pace">;
export type Lift = { name?: string; activity: ActivityId; days: number; first: Mark; last: Mark };

/** Each exercise done on two or more days with a weight or a speed: its best then and now. */
function liftsOf(records: HealthRecord[], from: string, to: string): Lift[] {
  const found = new Map<string, Map<string, Exercise>>();
  for (const { day, data } of records) {
    if (data.k !== "session" || !day || day < from || day > to) continue;
    for (const e of data.exercises) {
      if (!e.kg && !e.kmh) continue;
      const id = `${e.activity}|${e.name?.trim().toLowerCase() ?? ""}`;
      const days = found.get(id) ?? new Map<string, Exercise>();
      const best = days.get(day);
      /* The heaviest, or the hardest mix of speed and incline; speed settles a tie. */
      const size = (x: Exercise) => x.kg ?? metOf(x) + x.kmh! / 1000;
      if (!best || size(e) > size(best)) days.set(day, e);
      found.set(id, days);
    }
  }

  return [...found.values()]
    .filter((days) => days.size > 1)
    .map((days) => {
      const sorted = [...days].sort(([a], [b]) => a.localeCompare(b)).map(([, e]) => e);
      const last = sorted.at(-1)!;

      return {
        name: last.name,
        activity: last.activity,
        days: days.size,
        first: sorted[0]!,
        last,
      };
    })
    .sort((a, b) => b.days - a.days);
}

/** A range, the one before it, and what to draw for both. */
export function healthProgress(records: HealthRecord[], range: Range, today: string) {
  const { from, to, before } = rangeDays(range, today);
  const all = dayFacts(records);
  const between = (start: string, end: string) =>
    all.filter(({ day }) => day >= start && day <= end);
  const days = between(from, to);

  return {
    from,
    to,
    unit: unitOf(from, to),
    days,
    now: summed(days, today),
    before: summed(between(before.from, before.to), today),
    /** Workouts were being logged before this period, so none then really means none. */
    trainedBefore: all.some((row) => row.day < from && row.workouts > 0),
    bars: barsOf(from, to).map((bar) => ({
      ...bar,
      /* A bar for today alone shows today so far; an average would leave it out. */
      ...summed(between(bar.key, bar.to), bar.key === bar.to ? "" : today),
    })),
    lifts: liftsOf(records, from, to),
    weights: days.flatMap(({ day, weight }) => (weight ? [{ day, kg: weight }] : [])),
  };
}
