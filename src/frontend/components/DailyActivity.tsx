import { errorText } from "@/frontend/lib/error-text";
import { dayLabel, monthLabel, weekdayLabels } from "@/frontend/lib/data";
import { useT } from "@/frontend/lib/hooks/useT";
import { useState } from "react";
import type { DailyState } from "@/frontend/lib/hooks/useDaily";
import { activityRoutines, historicalPeriod, weekStart, type DailyTab } from "@/lib/daily";
import { rangeDays, type Range } from "@/lib/progress";
import { shiftIso } from "@/lib/schedule";
import { RangeHead, useRange } from "./health/RangeChart";
import { Icon } from "./ui";

/** Whole weeks, Monday first, that cover these dates, without the weeks before `begun`. */
function weeksBetween(from: string, to: string, begun: string): string[] {
  const days: string[] = [];
  const end = shiftIso(weekStart(to), 6);
  for (let day = weekStart(from > begun ? from : begun); day <= end; day = shiftIso(day, 1))
    days.push(day);

  return days;
}

/** Shown when a tab has no routines to look back on. */
const NO_HISTORY = {
  today: "daily.noHistory",
  week: "daily.noWeeklyHistory",
  month: "daily.noMonthlyHistory",
} as const;

/** Past check-ins, one fold to a routine, over the dates the user picks. */
export function DailyActivity({
  daily,
  tab,
  initialDay,
  initialRoutineId,
}: {
  daily: DailyState;
  tab: DailyTab;
  initialDay?: string;
  initialRoutineId?: string;
}) {
  const t = useT();
  const today = daily.today!;
  const [kept, keep] = useRange("daily", "days7");
  /* Opened from search: show that week, without changing the dates the user chose. */
  const [found, setFound] = useState<Range | null>(() => {
    if (!initialDay) return null;
    const from = weekStart(initialDay);
    const sunday = shiftIso(from, 6);

    return { from, to: sunday < today ? sunday : today };
  });
  const range = found ?? kept;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const filtered = activityRoutines(daily.routines, today, tab);
  // A routine may have changed cadence since the searched occurrence; still reveal its history.
  const searched = daily.routines.find((routine) => routine.id === initialRoutineId);
  const routines =
    searched && !filtered.some((routine) => routine.id === searched.id)
      ? [searched, ...filtered]
      : filtered;
  /* Nothing can be ticked before the first of these routines began. */
  const earliest = routines.flatMap((routine) => routine.schedule[0]?.from ?? []).sort()[0];
  const { from, to } = rangeDays(range, today, earliest);
  const [open, setOpen] = useState(() => new Set([(searched ?? routines[0])?.id]));
  const done = new Set(daily.completions.filter((c) => c.done).map((c) => c.id));
  const recorded = new Set(daily.completions.map((c) => c.id));
  return (
    <div className="daily-activity">
      <RangeHead
        title={t("daily.activity")}
        range={range}
        today={today}
        earliest={earliest}
        onChange={(next) => {
          setFound(null);
          keep(next);
        }}
      />
      {!routines.length ? <p className="panel-sub">{t(NO_HISTORY[tab])}</p> : null}
      {routines.map((routine) => {
        const seen = new Set<string>();
        const isOpen = open.has(routine.id);
        const days = isOpen ? weeksBetween(from, to, routine.schedule[0]?.from ?? from) : [];

        return (
          <details
            className="daily-history-routine"
            key={routine.id}
            open={isOpen}
            onToggle={(event) => {
              const shown = event.currentTarget.open;
              setOpen((prev) => {
                const next = new Set(prev);
                if (shown) next.add(routine.id);
                else next.delete(routine.id);

                return next;
              });
            }}
          >
            <summary>
              <span>
                {routine.title}
                {routine.archivedOn ? t("common.archivedSuffix") : ""}
              </span>
              <Icon name="chevD" size={16} />
            </summary>
            {isOpen && !days.length ? <p className="panel-sub">{t("range.none")}</p> : null}
            {days.length ? (
              <div
                role="group"
                className="daily-heatmap"
                aria-label={t("daily.activityOf", { title: routine.title })}
              >
                {weekdayLabels().map((name) => (
                  <span className="daily-weekday" key={name} aria-hidden="true">
                    {name}
                  </span>
                ))}
                {days.map((day, i) => {
                  const period = historicalPeriod(routine, day, today, recorded);
                  const duplicate = !!period && seen.has(period);
                  if (period) seen.add(period);
                  const id = `${routine.id}:${period}`;
                  const checked = !!period && done.has(id);
                  const pending = daily.pending.some((e) => e.targetId === id);
                  const label = `${dayLabel(day, true)}: ${duplicate ? t("daily.cellSame") : !period ? t("daily.cellNone") : checked ? t("daily.cellDone") : t("daily.cellOpen")}`;
                  return (
                    <button
                      key={day}
                      data-search-id={`daily:${routine.id}:${day}`}
                      type="button"
                      className={`daily-heat-cell${!period || duplicate ? " unavailable" : ""}${checked && !duplicate ? " complete" : ""}${day === daily.today ? " today" : ""}`}
                      disabled={!period || duplicate || busy.has(id)}
                      aria-label={label}
                      aria-current={day === daily.today ? "date" : undefined}
                      data-hint={label}
                      aria-pressed={checked && !duplicate}
                      aria-busy={busy.has(id) || undefined}
                      data-pending={pending || undefined}
                      onClick={async () => {
                        if (!period) return;
                        setBusy((prev) => new Set(prev).add(id));
                        setError("");
                        try {
                          await daily.setHistoricalDone({ routine, period, done: !checked });
                        } catch (err) {
                          setError(errorText(err, t("daily.checkInFailed")));
                        } finally {
                          setBusy((prev) => {
                            const next = new Set(prev);
                            next.delete(id);
                            return next;
                          });
                        }
                      }}
                    >
                      <span>
                        {i === 0 || day.endsWith("-01") ? (
                          <small>{monthLabel(day.slice(0, 7))}</small>
                        ) : null}
                        {Number(day.slice(-2))}
                      </span>
                      {checked && !duplicate && (
                        <span className="daily-cell-check" aria-hidden="true">
                          &#10003;
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </details>
        );
      })}
      {routines.length ? <p className="panel-sub">{t("daily.gridHint")}</p> : null}
      {error ? (
        <p role="alert" className="auth-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
