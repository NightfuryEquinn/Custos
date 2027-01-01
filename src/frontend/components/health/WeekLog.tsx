import { DatePicker } from "@/frontend/components/DateTimePicker";
import { Icon } from "@/frontend/components/ui";
import { dayLabel } from "@/frontend/lib/data";
import { useT } from "@/frontend/lib/hooks/useT";
import { shiftIso } from "@/lib/schedule";
import type { ReactNode } from "react";

/** First day of the 7 that end on this one. */
const weekStart = (end: string) => shiftIso(end, -6);

/** Arrows and a date that move by one day or by 7. Null follows today, also past midnight. */
export function DayStepper({
  day,
  today,
  step,
  oldest,
  onChange,
}: {
  day: string;
  today: string;
  step: 1 | 7;
  /** First logged day; there is nothing to go back to before it. */
  oldest?: string;
  onChange: (day: string | null) => void;
}) {
  const t = useT();
  const go = (next: string) => onChange(next < today ? next : null);

  return (
    <div
      className="health-stepper"
      role="group"
      aria-label={t(step === 7 ? "health.weekShown" : "meals.day")}
    >
      <button
        type="button"
        className="icon-btn"
        aria-label={t(step === 7 ? "health.prevWeek" : "meals.prevDay")}
        disabled={step === 7 && !(oldest && oldest < weekStart(day))}
        onClick={() => go(shiftIso(day, -step))}
      >
        <Icon name="chevL" size={18} />
      </button>
      <DatePicker value={day} onChange={go} />
      <button
        type="button"
        className="icon-btn"
        aria-label={t(step === 7 ? "health.nextWeek" : "meals.nextDay")}
        disabled={day >= today}
        onClick={() => go(shiftIso(day, step))}
      >
        <Icon name="chevR" size={18} />
      </button>
      {day === today ? null : (
        <button type="button" className="link-btn" onClick={() => onChange(null)}>
          {t("state.today")}
        </button>
      )}
    </div>
  );
}

/** The logged days among the 7 that end on `end`, newest first. Only the newest starts open. */
export function WeekLog<T>({
  byDay,
  end,
  today,
  summary,
  children,
}: {
  byDay: ReadonlyMap<string, T[]>;
  end: string;
  today: string;
  /** One line about a folded day. */
  summary: (rows: T[], day: string) => string;
  /** The rows of an open day. */
  children: (rows: T[], day: string) => ReactNode;
}) {
  const t = useT();
  const days = Array.from({ length: 7 }, (_, i) => shiftIso(end, -i)).filter(
    (day) => byDay.get(day)?.length,
  );

  return (
    <>
      <p className="fld-hint" role="status">
        {`${dayLabel(weekStart(end))} – ${dayLabel(end, true)}`}
        {days.length ? "" : ` · ${t("meals.empty")}`}
      </p>
      {days.map((day, i) => (
        <details key={`${end}:${day}`} className="health-exercise" open={i === 0}>
          <summary>
            <span>
              {day === today ? t("state.today") : dayLabel(day)}
              <small>{summary(byDay.get(day)!, day)}</small>
            </span>
            <Icon name="chevD" size={16} />
          </summary>
          <ul className="health-rows">{children(byDay.get(day)!, day)}</ul>
        </details>
      ))}
    </>
  );
}
