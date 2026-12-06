import { weekStart } from "./daily";
import { shiftIso } from "./schedule";

/** Week-aligned pages count backwards from the current Sunday in calendar days. */
export function activityWindow(today: string, span: number, anchor?: string) {
  const latest = shiftIso(weekStart(today), 6);
  const offset = anchor
    ? Math.max(0, Math.floor((Date.parse(latest) - Date.parse(anchor)) / (span * 86400000)))
    : 0;
  const end = shiftIso(latest, -offset * span);
  const start = shiftIso(end, 1 - span);
  const days = Array.from({ length: span }, (_, i) => shiftIso(start, i));
  return { offset, start, end, days };
}
