import { useT } from "@/frontend/lib/hooks/useT";
import { ReadableValue } from "@/frontend/components/ReadableValue";
import { Donut, MiniSpark } from "@/frontend/charts";
import { CatGlyph, EmptyState, Icon, glyphTint } from "@/frontend/components/ui";
import { dayLabel, fmtMoney, fmtNumber, monthsWindow } from "@/frontend/lib/data";
import { buildPiggies, type Piggy, type Piglet } from "@/frontend/lib/piggies";
import { computeSavingsInsights, monthlyNetForCat } from "@/frontend/lib/savingsInsights";
import type { CategoryIndex, Expense } from "@/frontend/lib/types";
import { useMemo } from "react";

const SPARK_MONTHS = 6;

type PiggiesProps = {
  savingsTxns: Expense[];
  savingsLoading?: boolean;
  allExpenses: Expense[];
  categoryIndex: CategoryIndex;
  currency: string;
  month: string;
  onAddDeposit: (piggy: Piggy, sub: Piglet) => void;
  onWithdraw: (piggy: Piggy) => void;
};

/**
 * One-glance tracker for every savings category ("piggy") and its subs ("piglets").
 *
 * The headline and per-plan reads of Piggy Insights live on the Insights view;
 * what is computed here is the totals row and each card's on-track status, so no
 * Capitals plans are passed — `perPlan` is not rendered on this view.
 */
export function Piggies({
  savingsTxns,
  savingsLoading,
  allExpenses,
  categoryIndex,
  currency,
  month,
  onAddDeposit,
  onWithdraw,
}: PiggiesProps) {
  const t = useT();
  const piggies = useMemo(
    () => buildPiggies(savingsTxns, categoryIndex),
    [savingsTxns, categoryIndex],
  );
  const insights = useMemo(
    () => computeSavingsInsights(savingsTxns, allExpenses, piggies, categoryIndex, month),
    [savingsTxns, allExpenses, piggies, categoryIndex, month],
  );
  const paceById = useMemo(
    () => new Map(insights.perPiggy.map((p) => [p.catId, p])),
    [insights.perPiggy],
  );
  const sparkMonths = useMemo(() => monthsWindow(month, SPARK_MONTHS), [month]);

  const money = (n: number) => fmtMoney(n, { currency });

  if (!piggies.length) {
    return (
      <div className="view">
        {savingsLoading ? (
          <EmptyState title={t("piggy.loading")} sub={t("piggy.loadingHint")} />
        ) : (
          <EmptyState title={t("piggy.empty")} sub={t("piggy.emptyHint")} />
        )}
      </div>
    );
  }

  return (
    <div className="view">
      <div className="piggy-grid" data-tour="tour-piggies-grid">
        {piggies.map((piggy) => {
          const pace = paceById.get(piggy.catId);
          /* `progress` is null unless there is a positive goal, so a piggy without
             one has no ring to draw. */
          const ring =
            piggy.target !== undefined && piggy.progress !== null
              ? {
                  pct: fmtNumber(Math.min(1, Math.max(0, piggy.progress)) * 100),
                  data: [
                    { id: "filled", value: Math.max(piggy.balance, 0), color: piggy.color },
                    {
                      id: "remain",
                      value: Math.max(piggy.target - piggy.balance, 0),
                      color: "var(--hair)",
                    },
                  ],
                }
              : null;
          const spark = [
            ...monthlyNetForCat(savingsTxns, piggy.catId, categoryIndex, sparkMonths).values(),
          ];
          const primarySub = piggy.piglets[0];

          return (
            <div key={piggy.catId} className="piggy-card" data-animate="fade-up">
              <div className="piggy-card-head">
                <span className="piggy-card-glyph" style={glyphTint(piggy.color)}>
                  <CatGlyph glyph={piggy.glyph} id={piggy.catId} />
                </span>
                <div className="piggy-card-title">
                  <h3>{piggy.name}</h3>
                  {piggy.archived ? <span className="piggy-tag">{t("state.archived")}</span> : null}
                </div>
              </div>

              <div className="piggy-card-body">
                {ring ? (
                  <div className="piggy-ring">
                    <Donut
                      data={ring.data}
                      size={92}
                      thickness={12}
                      onHover={() => {}}
                      activeId={null}
                    />
                    <div className="piggy-ring-label">{ring.pct}%</div>
                  </div>
                ) : null}
                <div className="piggy-card-stats">
                  <ReadableValue as="div" className="piggy-balance">
                    {money(piggy.balance)}
                  </ReadableValue>
                  <div className="piggy-target">
                    {piggy.target ? (
                      <ReadableValue className="numeric-inline">
                        {t("piggy.goal", { amount: money(piggy.target) })}
                      </ReadableValue>
                    ) : (
                      t("piggy.noGoal")
                    )}
                  </div>
                  {piggy.deadline ? (
                    <div className="piggy-deadline">
                      {t("piggy.due", { deadline: dayLabel(piggy.deadline) })}
                    </div>
                  ) : null}
                  {pace?.onTrack === false ? (
                    <div className="piggy-status piggy-status--warn">{t("plan.behind")}</div>
                  ) : null}
                  {pace?.onTrack === true ? (
                    <div className="piggy-status piggy-status--ok">{t("plan.onPace")}</div>
                  ) : null}
                </div>
                {spark.some((v) => v !== 0) ? (
                  <MiniSpark values={spark} color={piggy.color} />
                ) : null}
              </div>

              {piggy.piglets.length ? (
                <details className="piggy-piglets">
                  <summary>
                    <span>{t("piggy.subcategories", { count: piggy.piglets.length })}</span>
                    <ReadableValue className="piglet-balance">{money(piggy.balance)}</ReadableValue>
                    <Icon name="chevD" size={15} />
                  </summary>
                  {piggy.piglets.map((p) => (
                    <div key={p.subId} className="piglet-row">
                      <span className="piglet-name">
                        {p.name}
                        {p.archived ? (
                          <span className="piggy-tag">{t("state.archived")}</span>
                        ) : null}
                      </span>
                      <span className="piglet-figures">
                        <ReadableValue className="piglet-balance">{money(p.balance)}</ReadableValue>
                        {p.target && p.progress !== null ? (
                          <span className="piglet-goal">
                            {t("piggy.goal", { amount: money(p.target) })} ·{" "}
                            {fmtNumber(Math.max(0, p.progress) * 100)}%
                          </span>
                        ) : null}
                      </span>
                    </div>
                  ))}
                </details>
              ) : null}

              {primarySub ? (
                <div className="piggy-card-actions">
                  {!primarySub.archived ? (
                    <button
                      type="button"
                      className="ghost-btn"
                      onClick={() => onAddDeposit(piggy, primarySub)}
                    >
                      <Icon name="plus" size={15} /> {t("piggy.deposit")}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="ghost-btn"
                    disabled={!piggy.piglets.some((p) => p.balance > 0)}
                    onClick={() => onWithdraw(piggy)}
                  >
                    <Icon name="minus" size={15} /> {t("piggy.withdraw")}
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
