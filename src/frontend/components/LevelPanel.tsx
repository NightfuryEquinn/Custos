import { LoadingBloom } from "@/frontend/components/LoadingBloom";
import { EmptyState, Icon } from "@/frontend/components/ui";
import { ViewShortcut } from "@/frontend/components/ViewShortcut";
import { rich, useT } from "@/frontend/lib/hooks/useT";
import { NAV_ITEM_BY_ID, navLabel } from "@/frontend/lib/nav";
import type { ViewId } from "@/frontend/lib/types";
import { formatLocale } from "@/lib/i18n";
import { LEVEL_SOURCES, type LifeScore } from "@/lib/level";
import { ArrowRight } from "@phosphor-icons/react";

/** Home's life dashboard: level, points, streak and where the points came from. */
export function LevelPanel({
  score,
  loading,
  healthOn,
  setView,
}: {
  score: LifeScore | null;
  loading: boolean;
  /** Exercise and Meals are listed only once health data is on. */
  healthOn: boolean;
  setView: (view: ViewId) => void;
}) {
  const t = useT();
  const count = new Intl.NumberFormat(formatLocale());
  /** A run of days in words. */
  const days = (n: number) => t("daily.streak.day", { n });

  if (!score) {
    return (
      <section className="panel">
        {loading ? <LoadingBloom size="sm" /> : <EmptyState title={t("level.unavailable")} />}
      </section>
    );
  }

  const { level, points, today, from, next, streak, best, sources } = score;
  const shown = LEVEL_SOURCES.filter((id) => healthOn || (id !== "exercise" && id !== "meals"));

  return (
    <section className="panel level-panel" data-tour="tour-home-level">
      <div className="panel-head panel-head--row" data-animate="fade-up">
        <h2>{t("level.title", { n: level })}</h2>
        <ViewShortcut
          icon={ArrowRight}
          label={t("level.open")}
          onClick={() => setView("reflections")}
        />
      </div>
      <div className="daily-progress">
        <span className="daily-count">
          {rich(t("level.points", { points: count.format(points) }), {
            strong: (text) => <strong>{text}</strong>,
          })}
        </span>
        {today > 0 ? <span>{t("level.today", { points: count.format(today) })}</span> : null}
        <progress value={points - from} max={next - from} aria-label={t("level.progress")} />
        <span>{t("level.next", { points: count.format(next - points), n: level + 1 })}</span>
      </div>
      {points ? (
        <>
          <dl className="health-facts">
            <div>
              <dt>{t("level.streak")}</dt>
              <dd>{days(streak)}</dd>
            </div>
            <div>
              <dt>{t("level.best")}</dt>
              <dd>{days(best)}</dd>
            </div>
          </dl>
          <div className="recent-list">
            {shown.map((id) => (
              <button key={id} type="button" className="recent-row" onClick={() => setView(id)}>
                <span className="rr-glyph">
                  <Icon name={NAV_ITEM_BY_ID.get(id)![1]} size={16} />
                </span>
                <span className="rr-main">
                  <span className="rr-note">{navLabel(id)}</span>
                  {sources[id].today > 0 ? (
                    <span className="rr-sub">
                      {t("level.today", { points: count.format(sources[id].today) })}
                    </span>
                  ) : null}
                </span>
                <span className="rr-amt">{count.format(sources[id].points)}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="dm-lead">{t("level.start")}</p>
      )}
    </section>
  );
}
