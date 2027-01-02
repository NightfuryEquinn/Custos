import { periodStart, reminderDay, scheduleAt, weekdayOf, type DailySchedule } from "./daily";
import { shiftIso } from "./schedule";
import { zonedTodayIso } from "./recurring";
import { zonedLocalToUtcMs } from "./timezone";

/** `day` is how many days into a period longer than a day to remind. */
export type DailyReminder = { time: string; schedule: DailySchedule[]; day?: number };

/* A month reminded on its 31st is at most two months and a day from the next one. */
const SEARCH_DAYS = 63;

/** The period a reminder due on `day` is about, so a check-in made earlier in it counts. */
export function reminderPeriod({ schedule }: DailyReminder, day: string): string {
  const rule = scheduleAt(schedule, day);

  return rule ? periodStart(rule, day) : day;
}

/** First eligible slot at or after the supplied instant. A DST gap rolls forward. */
export function nextDailyReminder(reminder: DailyReminder, zone: string, from: Date): Date | null {
  let day = zonedTodayIso(zone, from);
  for (const rule of reminder.schedule) {
    if (rule.from > day) day = rule.from;
    if (scheduleAt(reminder.schedule, day) !== rule) continue;
    for (let i = 0; i < SEARCH_DAYS; i++) {
      const candidate = shiftIso(day, i);
      if (scheduleAt(reminder.schedule, candidate) !== rule) break;
      const weekday = weekdayOf(candidate);
      const due = reminderDay(rule, periodStart(rule, candidate), reminder.day);
      if (candidate !== due) continue;
      if (rule.kind === "weekdays" && !rule.weekdays?.includes(weekday)) continue;
      const at = zonedLocalToUtcMs(candidate, reminder.time, zone);
      // Resolve a missing wall-clock time consistently using the earlier day's offset.
      const previous = zonedLocalToUtcMs(shiftIso(candidate, -1), reminder.time, zone) + 86400000;
      const clock = new Intl.DateTimeFormat("en-GB", {
        timeZone: zone,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(at);
      const slot = clock < reminder.time ? previous : at;
      if (slot >= from.getTime()) return new Date(slot);
    }
  }
  return null;
}
