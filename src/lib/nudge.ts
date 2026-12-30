import { t } from "@/lib/i18n";
/**
 * Nudges: repeating reminders (drink water, stretch) with a daily count goal.
 *
 * The schedule is a fixed grid inside a daily window: slots start at the window's
 * opening time and repeat every `everyMin` until the window closes, so a late cron
 * pass never drags later slots with it. A nudge with `times` fires at those local times
 * every day instead. Progress is a count keyed to the local day,
 * so a new day reads as zero without anything being reset or deleted.
 */
import { zonedTodayIso } from "@/lib/recurring";
import { shiftIso } from "@/lib/schedule";
import { zonedLocalToUtcMs } from "@/lib/timezone";

export const NUDGE_MIN_EVERY = 30;
export const NUDGE_MAX_EVERY = 720;
/** The reminder cron ticks every 15 minutes, so a finer interval could not be honoured. */
export const NUDGE_EVERY_STEP = 15;
export const NUDGE_DEFAULT_WINDOW = { start: "08:00", end: "22:00" } as const;
/** Set times a nudge can hold, and the ones a new list starts with. */
export const NUDGE_MAX_TIMES = 12;
export const NUDGE_DEFAULT_TIMES = ["08:00", "13:00", "18:00"];
/** A slot that is later than this when the cron reaches it is skipped rather than sent stale. */
export const NUDGE_STALE_MS = 30 * 60_000;

/** Stands in for a nudge's id to open the editor on a new one linked to Water. */
export const NEW_WATER_NUDGE = "new-water";

/** The timing half of a nudge: this is all the server needs to know to fire it. */
export type NudgeRule = {
  everyMin: number;
  windowStart: string;
  windowEnd: string;
  /** Local `HH:mm` times in order. When present they replace the interval and window, which are kept for switching back. */
  times?: string[];
};

export type Nudge = NudgeRule & {
  id: string;
  revision?: number;
  title: string;
  description: string;
  /** Daily goal as a count, with a free-text unit such as "glasses". */
  target: number;
  unit: string;
  /** How much each + / − tap moves the count; absent on older nudges, which read as 1. */
  step?: number;
  /** Count logged on `day`; a different day means nothing has been logged yet today. */
  progress: { day: string; count: number };
  /** Final count per past day (ISO day → count); only days logged since this field shipped. */
  // ponytail: unbounded map (~16 bytes/day inside the E2EE payload); prune old months if it nears the 64 KB cap.
  history?: Record<string, number>;
  enabled: boolean;
  createdAt: string;
  /** Linked to Water in Meals: counted in ml, and its goal is never put in a notification. */
  water?: true;
};

export type NudgeCheckIn = {
  id: string;
  nudgeId: string;
  day: string;
  at: string;
  /** Intended adjustment survives offline rebasing; delta is the applied adjustment. */
  change: number;
  delta: number;
  count: number;
  target: number;
  unit: string;
};

/** Apply a queued operation to its original calendar day, never to the sync day. */
export function applyNudgeCheckIn(row: Nudge, event: NudgeCheckIn) {
  const before =
    row.progress.day === event.day ? row.progress.count : (row.history?.[event.day] ?? 0);
  const count = Math.max(0, before + event.change);
  const history = { ...row.history, [row.progress.day]: row.progress.count, [event.day]: count };
  return {
    nudge: {
      ...row,
      history,
      progress: event.day >= row.progress.day ? { day: event.day, count } : row.progress,
    },
    event: { ...event, delta: count - before, count },
  };
}

/**
 * Fold a later change for the same day into a check-in that has not been sent. Counts
 * stop at zero after each tap, so the net change comes from the counts, not the raw sum.
 */
export function mergeNudgeCheckIns(queued: NudgeCheckIn, next: NudgeCheckIn): NudgeCheckIn {
  const before = queued.count - queued.delta;
  const count = Math.max(0, queued.count + next.change);
  const delta = count - before;

  return { ...next, id: queued.id, change: delta, delta, count };
}

/** Minutes after midnight for an `HH:mm` string. */
export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];

  return h * 60 + m;
};

/** `HH:mm` for minutes after midnight. */
const toHhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** Local calendar day and minute-of-day of an instant in an IANA zone. */
function localClock(ms: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);

  return { day: zonedTodayIso(timeZone, new Date(ms)), minute: part("hour") * 60 + part("minute") };
}

/**
 * Whether times are in order and at least one cron tick apart, midnight included. Closer
 * ones would come due in the same pass and arrive as a single notification.
 */
export const timesSpaced = (times: string[]) =>
  times.every((time, i) => {
    const before = i ? toMinutes(times[i - 1]!) : toMinutes(times.at(-1)!) - 1440;

    return toMinutes(time) - before >= NUDGE_EVERY_STEP;
  });

/** The first slot strictly after `afterMs`: later today if one is left, else the next day's first. */
export function nextNudgeAt(rule: NudgeRule, afterMs: number, timeZone: string): Date {
  if (rule.times?.length) {
    const { day: today } = localClock(afterMs, timeZone);
    for (let shift = 0; ; shift++) {
      for (const time of rule.times) {
        const ms = zonedLocalToUtcMs(shiftIso(today, shift), time, timeZone);
        if (ms > afterMs) return new Date(ms);
      }
    }
  }

  const first = toMinutes(rule.windowStart);
  const last = toMinutes(rule.windowEnd);
  const { day, minute } = localClock(afterMs, timeZone);
  let slot =
    minute < first
      ? first
      : first + (Math.floor((minute - first) / rule.everyMin) + 1) * rule.everyMin;
  let at = day;

  /* A few passes cover a clock change landing between the arithmetic and the conversion. */
  for (let pass = 0; pass < 4; pass++) {
    if (slot > last) {
      at = shiftIso(at, 1);
      slot = first;
    }
    const ms = zonedLocalToUtcMs(at, toHhmm(slot), timeZone);
    if (ms > afterMs) return new Date(ms);
    slot += rule.everyMin;
  }

  return new Date(afterMs + rule.everyMin * 60_000);
}

/** The count logged today: yesterday's progress reads as zero. */
export const countToday = (nudge: Pick<Nudge, "progress">, today: string) =>
  nudge.progress.day === today ? nudge.progress.count : 0;

/** Whether today's goal has been reached. */
export const goalMet = (nudge: Pick<Nudge, "progress" | "target">, today: string) =>
  countToday(nudge, today) >= nudge.target;

/** Logged days in `monthKey` (YYYY-MM), newest first; today's `progress` overrides `history`. */
export function monthLog(
  nudge: Pick<Nudge, "progress" | "history">,
  monthKey: string,
): Array<[day: string, count: number]> {
  const days = { ...nudge.history, [nudge.progress.day]: nudge.progress.count };

  return Object.entries(days)
    .filter(([day, count]) => day.startsWith(monthKey) && count > 0)
    .sort(([a], [b]) => (a < b ? 1 : -1));
}

/** "Every 30 min", "Every 2 h", "Every 1 h 30 min". */
export function everyLabel(everyMin: number): string {
  const h = Math.floor(everyMin / 60);
  const m = everyMin % 60;

  if (!h) return t("nudge.everyMinutes", { m });

  return m ? t("nudge.everyBoth", { h, m }) : t("nudge.everyHours", { h });
}

/**
 * Body text of the push: the goal, then the description when there is one. The server can read
 * it, and a calculated water goal gives away the person's sex, so a water nudge leaves it out.
 */
export function nudgeBody(nudge: Pick<Nudge, "target" | "unit" | "description" | "water">): string {
  if (nudge.water) return nudge.description.trim() || t("water.push");
  const goal = `${nudge.target} ${nudge.unit}`.trim();

  return nudge.description.trim() ? `${goal} today · ${nudge.description.trim()}` : `${goal} today`;
}
