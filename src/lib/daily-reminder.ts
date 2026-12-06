import { scheduleAt, weekdayOf, type DailySchedule } from "./daily";
import { shiftIso } from "./schedule";
import { zonedTodayIso } from "./recurring";
import { zonedLocalToUtcMs } from "./timezone";

export type DailyReminder = { time: string; schedule: DailySchedule[] };

/** First eligible slot at or after the supplied instant. A DST gap rolls forward. */
export function nextDailyReminder(reminder: DailyReminder, zone: string, from: Date): Date | null {
  let day = zonedTodayIso(zone, from);
  for (const rule of reminder.schedule) {
    if (rule.from > day) day = rule.from;
    if (scheduleAt(reminder.schedule, day) !== rule) continue;
    for (let i = 0; i < 8; i++) {
      const candidate = shiftIso(day, i);
      if (scheduleAt(reminder.schedule, candidate) !== rule) break;
      const weekday = weekdayOf(candidate);
      if (rule.kind === "weekly" && weekday !== 0) continue;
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
