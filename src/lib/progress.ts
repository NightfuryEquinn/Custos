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
import { shiftIso } from "@/lib/schedule";

/**
 * How eating and training change over time, worked out on the device from health records. A day
 * with nothing logged is unknown, so it never counts as zero in an average.
 */

export const PERIODS = ["weeks4", "weeks12", "months12"] as const;
export type Period = (typeof PERIODS)[number];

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
    if (!day) continue;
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

/** First day of a period, and the days of the equally long one it is compared with. */
export function periodDays(period: Period, today: string) {
  if (period === "months12") {
    const from = `${shiftIso(`${yearBefore(today).slice(0, 8)}01`, 31).slice(0, 7)}-01`;

    return { from, before: { from: yearBefore(from), to: yearBefore(today) } };
  }
  const length = period === "weeks4" ? 28 : 84;
  const from = shiftIso(today, 1 - length);

  return { from, before: { from: shiftIso(from, -length), to: shiftIso(from, -1) } };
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
export type Summary = ReturnType<typeof summed>;

/** The bars of a period: every day, every 7 days up to today, or every month. */
function barsOf(period: Period, from: string, today: string) {
  const bars: { key: string; to: string }[] = [];
  for (let key = from; key <= today;) {
    const next =
      period === "weeks4"
        ? shiftIso(key, 1)
        : period === "weeks12"
          ? shiftIso(key, 7)
          : `${shiftIso(key, 31).slice(0, 7)}-01`;
    bars.push({ key, to: shiftIso(next, -1) });
    key = next;
  }

  return bars;
}

/** What an exercise is compared on: the weight lifted, or the speed and incline. */
export type Mark = Pick<Exercise, "activity" | "kg" | "kmh" | "incline" | "pace">;
export type Lift = { name?: string; activity: ActivityId; days: number; first: Mark; last: Mark };

/** Each exercise done on two or more days with a weight or a speed: its best then and now. */
function liftsOf(records: HealthRecord[], from: string, today: string): Lift[] {
  const found = new Map<string, Map<string, Exercise>>();
  for (const { day, data } of records) {
    if (data.k !== "session" || !day || day < from || day > today) continue;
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

/** A period, the one before it, and what to draw for both. */
export function healthProgress(records: HealthRecord[], period: Period, today: string) {
  const { from, before } = periodDays(period, today);
  const all = dayFacts(records);
  const between = (start: string, end: string) =>
    all.filter(({ day }) => day >= start && day <= end);
  const days = between(from, today);

  return {
    from,
    days,
    now: summed(days, today),
    before: summed(between(before.from, before.to), today),
    /** Workouts were being logged before this period, so none then really means none. */
    trainedBefore: all.some((row) => row.day < from && row.workouts > 0),
    bars: barsOf(period, from, today).map(({ key, to }) => ({
      key,
      ...summed(between(key, to), today),
    })),
    lifts: liftsOf(records, from, today),
    weights: days.flatMap(({ day, weight }) => (weight ? [{ day, kg: weight }] : [])),
  };
}
