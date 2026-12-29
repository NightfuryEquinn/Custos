import { errorText } from "@/frontend/lib/error-text";
import { weekdayLabels } from "@/frontend/lib/data";
import { useT } from "@/frontend/lib/hooks/useT";
import { useMemo, useState } from "react";
import type { DailyState } from "@/frontend/lib/hooks/useDaily";
import { activityRoutines, historicalPeriod } from "@/lib/daily";
import { activityWindow } from "@/lib/activity-window";
import { shiftIso } from "@/lib/schedule";
import { Icon, Segmented } from "./ui";

export function DailyActivity({
  daily,
  tab,
  initialDay,
  initialRoutineId,
}: {
  daily: DailyState;
  tab: "today" | "week";
  initialDay?: string;
  initialRoutineId?: string;
}) {
  const t = useT();
  const [range, setRange] = useState<"7" | "14" | "28">("7");
  const span = Number(range);
  const [anchor, setAnchor] = useState(initialDay);
  const { offset, start, end, days } = useMemo(
    () => activityWindow(daily.today!, span, anchor),
    [daily.today, span, anchor],
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const filtered = activityRoutines(daily.routines, daily.today!, tab);
  // A routine may have changed cadence since the searched occurrence; still reveal its history.
  const searched = daily.routines.find((routine) => routine.id === initialRoutineId);
  const routines =
    searched && !filtered.some((routine) => routine.id === searched.id)
      ? [searched, ...filtered]
      : filtered;
  const first = routines.reduce(
    (min, r) => (r.schedule[0]?.from && r.schedule[0].from < min ? r.schedule[0].from : min),
    daily.today!,
  );
  const done = new Set(daily.completions.filter((c) => c.done).map((c) => c.id));
  const recorded = new Set(daily.completions.map((c) => c.id));
  return (
    <div className="daily-activity">
      <div className="daily-history-toolbar">
        <Segmented<"7" | "14" | "28">
          label={t("daily.range")}
          value={range}
          onChange={setRange}
          options={[
            { v: "7", label: t("daily.range7") },
            { v: "14", label: t("daily.range14") },
            { v: "28", label: t("daily.range28") },
          ]}
        />
        <div className="daily-history-nav">
          <button
            className="icon-btn"
            aria-label={t("daily.earlier", { span })}
            disabled={!routines.length || start <= first}
            onClick={() => setAnchor(shiftIso(start, -1))}
          >
            <Icon name="chevL" size={16} />
          </button>
          <span aria-live="polite">{t("date.range", { start, end })}</span>
          <button
            className="icon-btn"
            aria-label={t("daily.later", { span })}
            disabled={!offset}
            onClick={() => setAnchor(offset === 1 ? undefined : shiftIso(end, span))}
          >
            <Icon name="chevR" size={16} />
          </button>
        </div>
      </div>
      {!routines.length ? (
        <p className="panel-sub">
          {tab === "today" ? t("daily.noHistory") : t("daily.noWeeklyHistory")}
        </p>
      ) : null}
      {routines.map((routine) => {
        const seen = new Set<string>();
        return (
          <div className="daily-history-routine" key={routine.id}>
            <h3>
              {routine.title}
              {routine.archivedOn ? t("common.archivedSuffix") : ""}
            </h3>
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
              {days.map((day) => {
                const period = historicalPeriod(routine, day, daily.today!, recorded);
                const duplicate = !!period && seen.has(period);
                if (period) seen.add(period);
                const id = `${routine.id}:${period}`;
                const checked = !!period && done.has(id);
                const pending = daily.pending.some((e) => e.targetId === id);
                const label = `${day}: ${duplicate ? t("daily.cellMonday") : !period ? t("daily.cellNone") : checked ? t("daily.cellDone") : t("daily.cellOpen")}`;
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
                    <span>{Number(day.slice(-2))}</span>
                    {checked && !duplicate && (
                      <span className="daily-cell-check" aria-hidden="true">
                        &#10003;
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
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
