/**
 * Life level: points from Reflections, Routine, Nudge, Savings, Exercise and Meals in one score.
 * Always worked out from the records on this device; nothing here is stored or sent.
 */
import {
  DAILY_POINTS,
  periodStart,
  scheduleAt,
  spansDays,
  type DailyCompletion,
  type DailyRoutine,
} from "@/lib/daily";
import type { HealthRecord } from "@/lib/health";
import type { Nudge } from "@/lib/nudge";
import { zonedTodayIso } from "@/lib/recurring";
import { shiftIso } from "@/lib/schedule";

/** Every daily act is worth the same as a Routine tick; achieving a quest is worth ten of them. */
export const ACHIEVED_POINTS = 100;

/** What a nudge pays at each of its steps below the goal; the goal itself pays a full act. */
export const NUDGE_STEP_POINTS = DAILY_POINTS / 2;
const NUDGE_STEPS = [0.25, 0.5, 0.75];

/** Cents saved for one point: 100 in the wallet's own currency. */
const CENTS_PER_POINT = 100 * 100;

/** Each source is the page its points come from. */
export const LEVEL_SOURCES = [
  "reflections",
  "daily",
  "nudge",
  "piggies",
  "exercise",
  "meals",
] as const;
export type LevelSource = (typeof LEVEL_SOURCES)[number];

export type LifeInput = {
  routines: DailyRoutine[];
  completions: DailyCompletion[];
  quests: DailyRoutine[];
  questCompletions: DailyCompletion[];
  nudges: Pick<Nudge, "target" | "progress" | "history">[];
  /** Deposits, with withdrawals as negative amounts. */
  savings: { wallet: string; day: string; amount: number }[];
  /** Empty until health data is turned on. */
  health: HealthRecord[];
};

export type LifeScore = {
  level: number;
  points: number;
  today: number;
  /** Points where this level starts and the next one begins. */
  from: number;
  next: number;
  streak: number;
  best: number;
  sources: Record<LevelSource, { points: number; today: number }>;
};

/** Points a level starts at: 0, 100, 300, 600, 1000… each level takes 100 more than the last. */
export const levelStart = (level: number) => 50 * level * (level - 1);

/** The level that many points has reached, starting at 1. */
export const levelOf = (points: number) => Math.floor((1 + Math.sqrt(1 + points / 12.5)) / 2);

/** Current and longest run of days in a row. Today still being empty does not end a run. */
export function dayStreak(days: Iterable<string>, today: string) {
  let last = "";
  let run = 0;
  let best = 0;
  for (const day of [...new Set(days)].filter((d) => d <= today).sort()) {
    run = last && shiftIso(last, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    last = day;
  }

  return { streak: last >= shiftIso(today, -1) ? run : 0, best };
}

/**
 * The day a check-in was made for. A routine longer than a day is filed under the first day of its
 * period, so the tick's own time decides which day of that period it counts on.
 */
function tickDay(completion: DailyCompletion, routine: DailyRoutine | undefined, zone: string) {
  const { period, at } = completion;
  const rule = routine && scheduleAt(routine.schedule, period);
  if (!rule || !spansDays(rule.kind)) return period;
  const day = zonedTodayIso(zone, new Date(at));

  return periodStart(rule, day) === period ? day : period;
}

/**
 * Points one day of a nudge is worth. Steps that round up to the same count pay once, and one that
 * rounds up to the goal is the goal, so a goal of 1 still pays a single act for its single tap.
 */
function nudgePoints(count: number, target: number) {
  const steps = new Set(NUDGE_STEPS.map((step) => Math.ceil(target * step)));
  const passed = [...steps].filter((step) => step < target && count >= step).length;

  return passed * NUDGE_STEP_POINTS + (count >= target ? DAILY_POINTS : 0);
}

/** Points a wallet's savings balance is worth. An overdrawn one is worth none. */
const savedPoints = (cents: number) => Math.max(0, Math.floor(cents / CENTS_PER_POINT));

/**
 * Add everything up. Meals and workouts count once a day however many are logged, so eating or
 * training more never pays more.
 */
export function lifeScore(input: LifeInput, today: string, zone: string): LifeScore {
  const earned: { source: LevelSource; day: string; points: number }[] = [];
  /** Record one award. */
  const add = (source: LevelSource, day: string, points = DAILY_POINTS) =>
    earned.push({ source, day, points });

  const byId = new Map(input.routines.map((r) => [r.id, r]));
  for (const c of input.completions)
    if (c.done) add("daily", tickDay(c, byId.get(c.routineId), zone));

  for (const c of input.questCompletions) if (c.done) add("reflections", c.period);
  for (const q of input.quests) if (q.archivedOn) add("reflections", q.archivedOn, ACHIEVED_POINTS);

  /* ponytail: past days are held to the nudge's goal of today, because its history keeps counts
     only; read each check-in's own target if changing a goal must never move old points. */
  for (const { history, progress, target } of input.nudges)
    for (const [day, count] of Object.entries({ ...history, [progress.day]: progress.count })) {
      const points = nudgePoints(count, target);
      if (points) add("nudge", day, points);
    }

  /* Points follow each wallet's balance, so moving the same money in and out earns nothing. */
  const saved = new Map<string, number>();
  for (const { wallet, day, amount } of input.savings) {
    if (day > today) continue;
    const key = `${day} ${wallet}`;
    saved.set(key, (saved.get(key) ?? 0) + Math.round(amount * 100));
  }
  const balances = new Map<string, number>();
  for (const key of [...saved.keys()].sort()) {
    const [day, wallet] = key.split(" ") as [string, string];
    const from = balances.get(wallet) ?? 0;
    const to = from + saved.get(key)!;
    balances.set(wallet, to);
    const points = savedPoints(to) - savedPoints(from);
    if (points) add("piggies", day, points);
  }

  for (const [kind, source] of [
    ["session", "exercise"],
    ["meal", "meals"],
  ] as const) {
    const days = new Set(input.health.flatMap((r) => (r.data.k === kind && r.day ? r.day : [])));
    for (const day of days) add(source, day);
  }

  const sources = Object.fromEntries(
    LEVEL_SOURCES.map((id) => [id, { points: 0, today: 0 }]),
  ) as LifeScore["sources"];
  let points = 0;
  let onDay = 0;
  for (const award of earned) {
    points += award.points;
    sources[award.source].points += award.points;
    if (award.day !== today) continue;
    onDay += award.points;
    sources[award.source].today += award.points;
  }
  const level = levelOf(points);

  return {
    level,
    points,
    today: onDay,
    from: levelStart(level),
    next: levelStart(level + 1),
    ...dayStreak(
      earned.flatMap((award) => (award.points > 0 ? award.day : [])),
      today,
    ),
    sources,
  };
}
