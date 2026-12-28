import { rich, useT } from "@/frontend/lib/hooks/useT";
import { LoadingBloom } from "@/frontend/components/LoadingBloom";
import { EmptyState } from "@/frontend/components/ui";
import { ViewShortcut } from "@/frontend/components/ViewShortcut";
import type { DailyState } from "@/frontend/lib/hooks/useDaily";
import type { ViewId } from "@/frontend/lib/types";
import { dueRows, progressOf } from "@/lib/daily";
import { ArrowRight } from "@phosphor-icons/react";
import { useMemo } from "react";

/** Rows Home previews, matching its other lists. */
const HOME_ROWS = 5;

/** Home's Daily section: today's progress and what is still to do. */
export function DailyHomePanel({
  daily,
  setView,
}: {
  daily: DailyState;
  setView: (view: ViewId) => void;
}) {
  const t = useT();
  const { routines, completions, ready, today } = daily;
  /* Every row walks its whole history for the streak, so only do it when Daily changes. */
  const rows = useMemo(
    () => (ready && today ? dueRows(routines, completions, today, "today") : []),
    [routines, completions, ready, today],
  );
  const { done, total } = progressOf(rows);
  const left = rows.filter((row) => !row.done).slice(0, HOME_ROWS);

  return (
    <section className="panel">
      <div className="panel-head panel-head--row" data-animate="fade-up">
        <h2>{t("nav.daily")}</h2>
        <ViewShortcut
          icon={ArrowRight}
          label={t("home.openDaily")}
          onClick={() => setView("daily")}
          tour="tour-home-open-daily"
        />
      </div>
      {daily.loading ? (
        <LoadingBloom size="sm" />
      ) : !daily.ready ? (
        <EmptyState title={t("daily.unavailable")} />
      ) : total ? (
        <>
          <div className="daily-progress">
            <span className="daily-count">
              {rich(t("daily.doneToday", { done, total }), {
                strong: (text) => <strong>{text}</strong>,
              })}
            </span>
            <progress value={done} max={total} aria-label={t("daily.progress")} />
          </div>
          <div className="recent-list">
            {left.length ? (
              left.map((row) => (
                <button
                  key={row.routine.id}
                  type="button"
                  className="recent-row"
                  onClick={() => setView("daily")}
                >
                  <span className="rr-main">
                    <span className="rr-note">{row.routine.title}</span>
                    {row.routine.notes ? (
                      <span className="daily-note">{row.routine.notes}</span>
                    ) : null}
                  </span>
                </button>
              ))
            ) : (
              <p className="daily-all-done" role="status">
                {t("daily.allDone")}
              </p>
            )}
          </div>
        </>
      ) : (
        <EmptyState title={daily.routines.length ? t("daily.nothingDue") : t("daily.none")} />
      )}
    </section>
  );
}
