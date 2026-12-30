import { errorText } from "@/frontend/lib/error-text";
import { AmountCalculator, isCalculatorFocus } from "@/frontend/components/AmountCalculator";
import { categoryName, subcategoryName } from "@/frontend/lib/category-name";
import { formatLocale } from "@/lib/i18n";
import { useT } from "@/frontend/lib/hooks/useT";
import { ReadableValue } from "@/frontend/components/ReadableValue";
import { useQuery } from "@tanstack/react-query";
import { useSearchReveal, focusSearchRecord } from "@/frontend/lib/search/reveal";
import { useModalMotion } from "@/frontend/lib/animate";
import { FadeIn } from "@/frontend/components/FadeIn";
import { AreaTrend, Donut, MiniSpark, MoMBars } from "@/frontend/charts";
import { CapitalPaceList } from "@/frontend/components/CapitalPaceList";
import { CurrencyPicker } from "@/frontend/components/CurrencyPicker";
import { ViewShortcut } from "@/frontend/components/ViewShortcut";
import { CalendarBlank, ListChecks, PiggyBank, Receipt } from "@phosphor-icons/react";
import {
  CatGlyph,
  EmptyState,
  Icon,
  Segmented,
  SummaryCard,
  TransactionRow,
  glyphTint,
} from "@/frontend/components/ui";
import {
  isIncomeCategory,
  isSavingsCategory,
  liveSubs,
  spendingCategoriesFor,
} from "@/frontend/lib/categories";
import { setSubcategoryBudget } from "@/frontend/lib/subcategory-budgets";
import { buildPiggies } from "@/frontend/lib/piggies";
import { computeSavingsInsights } from "@/frontend/lib/savingsInsights";
import {
  CURRENT_DAY,
  CURRENT_MONTH_KEY,
  MONTHS,
  dayLabel,
  eventCatMeta,
  eventTimeLabel,
  eventDaysForDay,
  fmtBudgetLimit,
  fmtMoney,
  fmtNumber,
  getCurrency,
  isBudgetSet,
  monthLabel,
  monthsWindow,
  pad,
  roundMoney,
  weekdayLabel,
} from "@/frontend/lib/data";
import { fetchFxRates, fxConvert } from "@/frontend/lib/fx";
import { evaluateExpression, isPlainNumber } from "@/frontend/lib/arithmetic";
import {
  INCOME_MIN_EVENTS,
  INCOME_MIN_MONTHS,
  assessIncomeProfile,
  declaresMonthlyIncome,
  type IncomeWindow,
} from "@/frontend/lib/incomeProfile";
import {
  assessSpendingHabit,
  describeHabitShift,
  HABIT_STYLES,
  habitTrajectory,
  type HabitPeriod,
} from "@/frontend/lib/spendingHabits";
import {
  catOf,
  chartActiveKey,
  chartBudgetForPeriod,
  chartSelectionMonth,
  classifyTx,
  dayFlowSeries,
  isIncome,
  isOutgoing,
  isSavings,
  monthExpenses,
  monthStats,
  recurringDueDay,
  recurringLabel,
  recurringMonthlyEquivalent,
  recurringScheduleKey,
  recurringSchedulesForMonth,
  sortExpensesByDateDesc,
  spendingChartSeries,
  type ChartPeriod,
  type WalletFunding,
} from "@/frontend/lib/stats";
import { useTheme } from "@/frontend/lib/hooks/useTheme";
import type {
  Budgets,
  CapitalPlan,
  CategoryIndex,
  Expense,
  FinancialWallet,
  LedgerEvent,
  TodoList,
  ViewId,
} from "@/frontend/lib/types";
import { displayGlyph } from "@/lib/glyphs";
import type { DeleteScope } from "@/lib/delete-scope";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/*
 * Ledger views
 * ────────────
 *   Overview     — summary cards, to-do & schedule, spend/earn trend, donut,
 *                  recent transactions
 *   Transactions — searchable / filterable list grouped by date
 *   Budgets      — category and subcategory budget editing
 *   Insights     — month-over-month and category trends
 *   Recurring    — fixed monthly commitments
 */

/** Trailing window Piggy Insights reads on the Insights view. */
const SAVINGS_WINDOW_MONTHS = 12;

/** Every incomplete task across the lists, with its list's icon. */
function pendingTasks(todoLists: TodoList[]) {
  return todoLists.flatMap((list) =>
    list.tasks
      .filter((task) => !task.done)
      .map((task) => ({ key: `${list.id}:${task.id}`, icon: list.icon, title: task.title })),
  );
}

/** ISO date YYYY-MM-DD for a Date. */
function isoDateOf(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Every event covering today, earliest first. */
function todaysEvents(events: LedgerEvent[], now: Date) {
  return eventDaysForDay(events, isoDateOf(now));
}

/** Used wherever a wallet is legitimately absent (still loading, no wallet selected). */
const EMPTY_WALLET: WalletFunding = { fundingMode: "starting", income: 0, startingBalance: 0 };

const MOBILE_MQ = "(max-width: 639px)";

/** Track whether the viewport is in the phone tier (≤639px). */
function useIsMobile() {
  const [mobile, setMobile] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia(MOBILE_MQ).matches : false,
  );

  useEffect(() => {
    const mq = window.matchMedia(MOBILE_MQ);
    /** Sync React state when the media query flips. */
    const onChange = () => setMobile(mq.matches);

    onChange();
    mq.addEventListener("change", onChange);

    return () => mq.removeEventListener("change", onChange);
  }, []);

  return mobile;
}

type OverviewProps = {
  expenses: Expense[];
  budgets: Budgets;
  wallet: FinancialWallet | null | undefined;
  month: string;
  currency: string;
  categoryIndex: CategoryIndex;
  todoLists?: TodoList[];
  events?: LedgerEvent[];
  setView: (view: ViewId) => void;
  onEdit: (expense: Expense) => void;
  onEditEvent: (event: LedgerEvent) => void;
  balanceExpenses?: Expense[];
  refreshedAt?: number;
  /** Daily progress panel, supplied by the shell once Daily exists. */
  level?: ReactNode;
  daily?: ReactNode;
};

/** Rows Home previews for schedule and transactions; to-dos show every unfinished task. */
const HOME_ROWS = 5;

// ── Overview ────────────────────────────────────────────────────────
/** Home: this month at a glance, Daily progress, today's schedule, to-dos, and recent transactions. */
export function Overview({
  expenses,
  budgets,
  wallet,
  month,
  currency,
  categoryIndex,
  todoLists = [],
  events = [],
  balanceExpenses,
  refreshedAt = 0,
  level,
  daily,
  setView,
  onEdit,
  onEditEvent,
}: OverviewProps) {
  const t = useT();
  const loadedAt = useMemo(() => new Date(refreshedAt || Date.now()), [refreshedAt]);
  const st = useMemo(
    () =>
      monthStats(expenses, budgets, wallet ?? EMPTY_WALLET, month, categoryIndex, events, {
        balanceExpenses,
      }),
    [expenses, budgets, wallet, month, categoryIndex, events, balanceExpenses],
  );
  const pendingTodos = useMemo(() => pendingTasks(todoLists), [todoLists]);
  const todayEvents = useMemo(() => todaysEvents(events, loadedAt), [events, loadedAt]);
  const recent = sortExpensesByDateDesc(st.list).slice(0, HOME_ROWS);

  return (
    <div className="view journal-view">
      <section
        className="journal-summary"
        aria-label={t("home.summaryLabel", { month: monthLabel(month) })}
      >
        <div className="trend-total" data-animate="fade-up">
          <span className="trend-key">{t("money.remaining")}</span>
          <ReadableValue
            as="strong"
            className={"trend-now" + (st.remaining < 0 ? " trend-now--danger" : "")}
          >
            {fmtMoney(st.remaining, { currency })}
          </ReadableValue>
        </div>
        <div className="trend-total" data-animate="fade-up">
          <span className="trend-key">{t("money.spent")}</span>
          <ReadableValue as="strong" className="trend-now">
            {fmtMoney(st.spent, { currency })}
          </ReadableValue>
        </div>
        <div className="trend-total" data-animate="fade-up">
          <span className="trend-key">{t("money.earned")}</span>
          <ReadableValue as="strong" className="trend-now trend-now--earn">
            {fmtMoney(st.earned, { currency })}
          </ReadableValue>
        </div>
        <div className="trend-total" data-animate="fade-up">
          <span className="trend-key">{t("money.saved")}</span>
          <ReadableValue as="strong" className="trend-now trend-now--saved">
            {fmtMoney(st.saved, { currency })}
          </ReadableValue>
        </div>
        <div className="trend-total" data-animate="fade-up">
          <span className="trend-key">{t("budget.reserved")}</span>
          <ReadableValue as="strong" className="trend-now">
            {fmtMoney(st.totalHeld, { currency })}
          </ReadableValue>
        </div>
      </section>
      <div className="journal-columns">
        <section className="journal-timeline" aria-label={t("home.todayLabel")}>
          {level}
          <section className="panel">
            <div className="panel-head panel-head--row" data-animate="fade-up">
              <h2>{t("home.agenda")}</h2>
              <ViewShortcut
                icon={CalendarBlank}
                label={t("home.openSchedule")}
                onClick={() => setView("schedule")}
                tour="tour-home-open-schedule"
              />
            </div>
            <div className="recent-list">
              {todayEvents.length ? (
                todayEvents.slice(0, HOME_ROWS).map((day) => {
                  const ev = day.ev;
                  /* Always resolves: unknown types fall back to the "custom" entry. */
                  const cat = eventCatMeta(ev)!;

                  return (
                    <button
                      key={ev.id}
                      type="button"
                      className="recent-row"
                      onClick={() => (onEditEvent ? onEditEvent(ev) : setView("schedule"))}
                    >
                      <span className="rr-glyph" style={glyphTint(cat.color)}>
                        {displayGlyph(cat.glyph, cat.id)}
                      </span>
                      <span className="rr-main">
                        <span className="rr-note">{ev.title}</span>
                        <span className="rr-sub">
                          {cat.name} · {eventTimeLabel(ev, day)}
                        </span>
                      </span>
                    </button>
                  );
                })
              ) : (
                <EmptyState title={t("home.agendaEmpty")} />
              )}
            </div>
          </section>
          <section className="panel">
            <div className="panel-head panel-head--row" data-animate="fade-up">
              <h2>{t("nav.todos")}</h2>
              <ViewShortcut
                icon={ListChecks}
                label={t("home.openTodos")}
                onClick={() => setView("todos")}
                tour="tour-home-open-todos"
              />
            </div>
            <div className="recent-list">
              {pendingTodos.length ? (
                pendingTodos.map((task) => (
                  <button
                    key={task.key}
                    type="button"
                    className="recent-row"
                    onClick={() => setView("todos")}
                  >
                    <span className="rr-glyph" style={{ background: "var(--surface-3)" }}>
                      {task.icon}
                    </span>
                    <span className="rr-main">
                      <span className="rr-note">{task.title}</span>
                    </span>
                  </button>
                ))
              ) : (
                <EmptyState title={t("todo.allDone")} />
              )}
            </div>
          </section>
          {daily}
        </section>
        <div className="journal-margin">
          <section className="panel">
            <div className="panel-head panel-head--row" data-animate="fade-up">
              <h2>{t("home.recent")}</h2>
              <ViewShortcut
                icon={Receipt}
                label={t("home.openTransactions")}
                onClick={() => setView("transactions")}
                tour="tour-home-open-transactions"
              />
            </div>
            <div className="recent-list">
              {recent.length ? (
                recent.map((e) => {
                  const cat = categoryIndex.catById[catOf(e.sub, categoryIndex)];
                  if (!cat) return null;

                  return (
                    <button
                      type="button"
                      key={e.id}
                      className="recent-row"
                      onClick={() => onEdit(e)}
                    >
                      <span className="rr-glyph" style={glyphTint(cat.color)}>
                        {displayGlyph(cat.glyph, cat.id)}
                      </span>
                      <span className="rr-main">
                        <span className="rr-note">{e.note}</span>
                        <span className="rr-sub">
                          {categoryIndex.subById[e.sub]
                            ? subcategoryName(categoryIndex.subById[e.sub]!)
                            : e.sub}{" "}
                          · {dayLabel(e.date)}
                        </span>
                      </span>
                      <ReadableValue
                        as="span"
                        className={"rr-amt" + (isIncome(e) ? " income" : " expense")}
                      >
                        {isIncome(e) ? "+" : "−"}
                        {fmtMoney(e.amount, { currency })}
                      </ReadableValue>
                    </button>
                  );
                })
              ) : (
                <EmptyState title={t("transaction.empty")} />
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

type TransactionsProps = {
  expenses: Expense[];
  month: string;
  currency: string;
  categoryIndex: CategoryIndex;
  onEdit: (expense: Expense) => void;
  onDelete: (id: string, opts?: { scope?: DeleteScope; fromDate?: string }) => void | Promise<void>;
};

type FilterOption = { id: string; label: string; glyph?: string; catId?: string };

/** Multi-select dropdown for the Transactions category/subcategory filters. */
function MultiFilterDropdown({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: FilterOption[];
  selected: Set<string>;
  onToggle: (id: string) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const { requestClose } = useModalMotion(scrimRef, panelRef, { variant: "picker", active: open });

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  const triggerLabel =
    selected.size === 0
      ? t("filter.all", { label })
      : selected.size === 1
        ? (options.find((o) => selected.has(o.id))?.label ?? `1 ${label}`)
        : `${selected.size} ${label}`;

  const menu = open
    ? createPortal(
        <div
          ref={scrimRef}
          className="picker-scrim"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) requestClose(() => setOpen(false));
          }}
        >
          <div
            ref={panelRef}
            className="picker-menu picker-menu--category"
            role="listbox"
            aria-multiselectable="true"
            aria-label={label}
          >
            <div className="picker-category-list">
              {options.map((o) => {
                const active = selected.has(o.id);
                return (
                  <button
                    key={o.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={"picker-category-item" + (active ? " active" : "")}
                    onClick={() => onToggle(o.id)}
                  >
                    {o.glyph ? <CatGlyph glyph={o.glyph} id={o.catId ?? o.id} /> : null}
                    <span className="pci-label">{o.label}</span>
                    {active ? <Icon name="check" size={14} /> : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>,
        document.body,
      )
    : null;

  return (
    <div className="picker-wrap txn-filter-wrap">
      <button
        type="button"
        className="picker-trigger"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((o) => !o)}
      >
        <span className="picker-trigger-label">{triggerLabel}</span>
        <Icon name="chevD" size={16} />
      </button>
      {menu}
    </div>
  );
}

// ── Transactions ────────────────────────────────────────────────────
export function Transactions({
  expenses,
  month,
  currency,
  categoryIndex,
  onEdit,
  onDelete,
}: TransactionsProps) {
  const t = useT();
  const [q, setQ] = useState("");
  const [selectedCats, setSelectedCats] = useState<Set<string>>(new Set());
  const [selectedSubs, setSelectedSubs] = useState<Set<string>>(new Set());

  const { dates, groups } = useMemo(() => {
    let rows = monthExpenses(expenses, month);
    if (selectedCats.size) {
      rows = rows.filter((e) =>
        selectedCats.has(isIncome(e) ? "income" : catOf(e.sub, categoryIndex)),
      );
    }
    if (selectedSubs.size) rows = rows.filter((e) => selectedSubs.has(e.sub));
    if (q.trim()) {
      const s = q.toLowerCase();
      rows = rows.filter((e) => {
        const sub = categoryIndex.subById[e.sub];
        const cat = categoryIndex.catById[catOf(e.sub, categoryIndex)];

        // Match the stored English names too, so an English search still works in Chinese.
        return [
          e.note,
          sub?.name,
          sub && subcategoryName(sub),
          cat?.name,
          cat && categoryName(cat),
        ].some((text) => text?.toLowerCase().includes(s));
      });
    }
    const subRows = sortExpensesByDateDesc(rows);
    const byDate: Record<string, typeof subRows> = {};
    subRows.forEach((e) => {
      (byDate[e.date] = byDate[e.date] || []).push(e);
    });
    const sortedDates = Object.keys(byDate).sort((a, b) => (a < b ? 1 : -1));

    return { dates: sortedDates, groups: byDate };
  }, [expenses, month, selectedCats, selectedSubs, q, categoryIndex]);

  const sortedCats = useMemo(
    () =>
      [...categoryIndex.categories].sort((a, b) =>
        categoryName(a).localeCompare(categoryName(b), formatLocale(), { sensitivity: "base" }),
      ),
    [categoryIndex.categories],
  );

  const categoryOptions = useMemo<FilterOption[]>(
    () =>
      sortedCats.map((c) => ({
        id: c.type === "income" ? "income" : c.id,
        label: categoryName(c),
        glyph: c.glyph,
        catId: c.id,
      })),
    [sortedCats],
  );

  /** Subs of only the selected categories — empty (and the dropdown hidden) until one is picked. */
  const subOptions = useMemo<FilterOption[]>(
    () =>
      selectedCats.size
        ? sortedCats
            .filter((c) => selectedCats.has(c.type === "income" ? "income" : c.id))
            .flatMap((c) => c.subs.map((s) => ({ id: s.id, label: subcategoryName(s) })))
        : [],
    [sortedCats, selectedCats],
  );

  /* A sub stays selected only while its parent category is — deselecting the
     category should drop its subs from the filter too, not leave them
     silently still narrowing the list. */
  useEffect(() => {
    setSelectedSubs((prev) => {
      if (!prev.size) return prev;
      const validIds = new Set(subOptions.map((o) => o.id));
      const next = new Set([...prev].filter((id) => validIds.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [subOptions]);

  const toggleCat = (id: string) => {
    setSelectedCats((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const toggleSub = (id: string) => {
    setSelectedSubs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const clearFilters = () => {
    setSelectedCats(new Set());
    setSelectedSubs(new Set());
  };

  return (
    <div className="view">
      <div className="txn-toolbar" data-tour="tour-txn-toolbar">
        <div className="search">
          <Icon name="search" size={17} />
          <input
            aria-label={t("transaction.search")}
            placeholder={t("transaction.searchHint")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>
      <div className="txn-filters" data-tour="tour-txn-filters">
        <MultiFilterDropdown
          label={t("nav.categories")}
          options={categoryOptions}
          selected={selectedCats}
          onToggle={toggleCat}
        />
        {selectedCats.size > 0 ? (
          <MultiFilterDropdown
            label={t("category.subcategories")}
            options={subOptions}
            selected={selectedSubs}
            onToggle={toggleSub}
          />
        ) : null}
        {selectedCats.size > 0 || selectedSubs.size > 0 ? (
          <button
            type="button"
            className="txn-filter-clear"
            aria-label={t("filter.clear")}
            onClick={clearFilters}
          >
            <Icon name="close" size={14} />
          </button>
        ) : null}
      </div>

      <section
        key={[...selectedCats].join(",") + ":" + [...selectedSubs].join(",") + ":" + q}
        className="panel txn-panel txn-panel--filter"
        data-animate-skip={q || selectedCats.size || selectedSubs.size ? true : undefined}
        data-tour="tour-txn-list"
      >
        {dates.length ? (
          dates.map((d) => {
            // `dates` is Object.keys(groups), so this is always populated — the
            // fallback only appeases noUncheckedIndexedAccess.
            const dayRows = groups[d] ?? [];

            return (
              <div key={d} className="txn-group">
                <div
                  className="txn-group-head"
                  data-animate="fade-up"
                  data-animate-key={`date:${d}`}
                >
                  <div className="txn-date">
                    <div className="txn-day">{new Date(d + "T00:00:00").getDate()}</div>
                    <div className="txn-wd">{weekdayLabel(d)}</div>
                  </div>
                  <span className="txn-group-total">
                    {(() => {
                      const dayNet = dayRows.reduce(
                        (s, e) => s + (isIncome(e) ? e.amount : -e.amount),
                        0,
                      );
                      return (dayNet >= 0 ? "+" : "−") + fmtMoney(Math.abs(dayNet), { currency });
                    })()}
                  </span>
                </div>
                {dayRows.map((e) => (
                  <TransactionRow
                    key={e.id}
                    exp={e}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    currency={currency}
                    walletName={undefined}
                    categoryIndex={categoryIndex}
                  />
                ))}
              </div>
            );
          })
        ) : (
          <EmptyState title={t("filter.noMatch")} sub={t("filter.noMatchHint")} />
        )}
      </section>
    </div>
  );
}

type BudgetEditTarget = { catId: string; subId?: string };

type BudgetsProps = {
  expenses: Expense[];
  budgets: Budgets;
  setBudgets: (
    budgets: Budgets,
    subcategoryBudgets?: FinancialWallet["subcategoryBudgets"],
  ) => void | Promise<void>;
  budgetsSaving?: boolean;
  wallet: FinancialWallet | null | undefined;
  month: string;
  currency: string;
  categoryIndex: CategoryIndex;
  events?: LedgerEvent[];
  setView?: (view: ViewId) => void;
};

// ── Budgets ─────────────────────────────────────────────────────────
export function Budgets({
  expenses,
  budgets,
  setBudgets,
  budgetsSaving = false,
  wallet,
  month,
  currency,
  categoryIndex,
  events = [],
  setView,
}: BudgetsProps) {
  const t = useT();
  const st = useMemo(
    () => monthStats(expenses, budgets, wallet ?? EMPTY_WALLET, month, categoryIndex, events),
    [expenses, budgets, wallet, month, categoryIndex, events],
  );
  const [editTarget, setEditTarget] = useState<BudgetEditTarget | null>(null);
  const [draft, setDraft] = useState("");
  const [editError, setEditError] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  /* Refs flip synchronously: they stop a blur right after Enter/Escape (or a
     double commit) from re-saving, and unlike state they never read stale. */
  const editRef = useRef<BudgetEditTarget | null>(null);
  const savingEditRef = useRef(false);
  const draftEvaluated = useMemo(() => evaluateExpression(draft), [draft]);
  const draftIsExpression = draftEvaluated !== null && !isPlainNumber(draft);
  const totalBudget = st.totalBudget;
  const totalSpent = st.spent;
  const totalHeld = st.totalHeld;
  const totalAvailable = totalBudget - totalSpent - (st.saved - st.withdrawn) - totalHeld;

  /** Open the inline editor for a category ceiling or one subcategory amount. */
  const startEdit = (catId: string, subId?: string) => {
    editRef.current = { catId, subId };
    setEditTarget({ catId, subId });
    const current = subId ? wallet?.subcategoryBudgets?.[catId]?.[subId] : budgets[catId];
    setDraft(isBudgetSet(current) ? String(current) : "");
    setEditError("");
  };
  useSearchReveal(["budget"], (target) => {
    if (!categoryIndex.catById[target.id]) return false;
    startEdit(target.id);
    focusSearchRecord(`budget:${target.id}`);
    return true;
  });
  const closeEdit = () => {
    editRef.current = null;
    setEditTarget(null);
    setEditError("");
  };
  /**
   * Commit the drafted amount. Blank means "unchanged" (clear a budget by typing
   * 0); an invalid draft keeps the editor open with an inline error.
   */
  const commit = async () => {
    const target = editRef.current;
    if (!target || savingEditRef.current) return;
    if (!draft.trim()) return closeEdit();
    if (draftEvaluated === null || draftEvaluated < 0) {
      setEditError(t("budget.amountInvalid"));
      return;
    }
    const v = roundMoney(draftEvaluated);
    const { catId, subId } = target;

    if (subId) {
      const current = wallet?.subcategoryBudgets?.[catId]?.[subId] ?? 0;
      if (v === current) return closeEdit();
      const next = setSubcategoryBudget(budgets, wallet?.subcategoryBudgets ?? {}, catId, subId, v);
      if (next.error) {
        setEditError(next.error);
        return;
      }

      savingEditRef.current = true;
      setSavingEdit(true);
      setEditError("");
      try {
        await setBudgets(next.budgets, next.subcategoryBudgets);
        closeEdit();
      } catch (e) {
        setEditError(errorText(e, t("budget.saveFailed")));
      } finally {
        savingEditRef.current = false;
        setSavingEdit(false);
      }
      return;
    }

    const childTotal = Object.values(wallet?.subcategoryBudgets?.[catId] ?? {}).reduce(
      (sum, n) => sum + n,
      0,
    );
    if (v < roundMoney(childTotal)) {
      setEditError(t("budget.belowSubs"));
      return;
    }
    if (v === (budgets[catId] ?? 0)) return closeEdit();

    savingEditRef.current = true;
    setSavingEdit(true);
    setEditError("");
    try {
      await setBudgets({ ...budgets, [catId]: v });
      closeEdit();
    } catch (e) {
      setEditError(errorText(e, t("budget.saveFailed")));
    } finally {
      savingEditRef.current = false;
      setSavingEdit(false);
    }
  };

  /** Whether the open editor is this category ceiling or subcategory row. */
  const editing = (catId: string, subId?: string) =>
    editTarget?.catId === catId && editTarget.subId === subId;

  return (
    <div className="view">
      <div className="summary-grid sg-5" data-tour="tour-budgets-summary">
        <SummaryCard label={t("budget.total")} value={fmtMoney(totalBudget, { currency })} />
        <SummaryCard
          label={t("budget.spentSoFar")}
          tone="spent"
          value={fmtMoney(totalSpent, { currency })}
        />
        <SummaryCard
          label={t("money.saved")}
          tone="saved"
          value={fmtMoney(st.saved, { currency })}
        />
        <SummaryCard
          label={t("budget.reserved")}
          tone="saved"
          value={fmtMoney(totalHeld, { currency })}
        />
        <SummaryCard
          label={t("budget.available")}
          tone={totalAvailable < 0 ? "danger" : "ok"}
          value={fmtMoney(totalAvailable, { currency })}
        />
      </div>

      <section className="panel">
        <div className="panel-head" data-animate="fade-up">
          <h2>{t("budget.byCategory")}</h2>
        </div>
        <div className="budget-edit-list" data-tour="tour-budgets-list">
          {categoryIndex.expenseCategories.map((c) => {
            const spent = st.byCat[c.id] || 0;
            const held = st.byCatHeld[c.id] || 0;
            const budget = budgets[c.id];
            const budgetSet = isBudgetSet(budget);
            const spentPct = budgetSet ? spent / budget : 0;
            const committed = spent + held;
            const over = budgetSet && committed > budget;
            const available = budgetSet ? budget - committed : 0;
            return (
              <div key={c.id} data-search-id={`budget:${c.id}`} className="bedit">
                <div className="be-top">
                  <div className="be-name">
                    <CatGlyph glyph={c.glyph} id={c.id} /> {categoryName(c)}
                    {held > 0 ? (
                      <span className="budget-hold" title={t("budget.holdActive")}>
                        <Icon name="lock" size={11} />
                        {fmtMoney(held, { currency })}
                      </span>
                    ) : null}
                    {isSavingsCategory(c) && setView ? (
                      <ViewShortcut
                        icon={PiggyBank}
                        label={t("budget.openSavings")}
                        onClick={() => setView("piggies")}
                      />
                    ) : null}
                  </div>
                  {editing(c.id) ? (
                    <>
                      {draftIsExpression ? (
                        <FadeIn className="amount-live-total">
                          = {fmtMoney(draftEvaluated, { currency })}
                        </FadeIn>
                      ) : null}
                      <div className="be-edit">
                        <span className="be-cur">{getCurrency(currency).symbol}</span>
                        <input
                          autoFocus
                          disabled={savingEdit || budgetsSaving}
                          type="text"
                          inputMode="text"
                          value={draft}
                          aria-label={t("budget.fieldLabel", { name: categoryName(c) })}
                          aria-invalid={!!editError}
                          aria-describedby={editError ? "budget-edit-error" : undefined}
                          onChange={(e) => {
                            setDraft(e.target.value);
                            setEditError("");
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void commit();
                            if (e.key === "Escape") closeEdit();
                          }}
                          onBlur={(e) => {
                            if (!isCalculatorFocus(e)) void commit();
                          }}
                        />
                        <AmountCalculator
                          value={draft}
                          disabled={savingEdit || budgetsSaving}
                          onUse={(value) => {
                            setDraft(value);
                            setEditError("");
                          }}
                          onLeave={() => void commit()}
                        />
                      </div>
                    </>
                  ) : (
                    <button
                      type="button"
                      className={"be-amt" + (over ? " over" : "")}
                      onClick={() => startEdit(c.id)}
                    >
                      {fmtMoney(spent, { currency })}{" "}
                      <span className="br-of">/ {fmtBudgetLimit(budget, { currency })}</span>
                    </button>
                  )}
                </div>
                {editing(c.id) && editError ? (
                  <p className="fld-error" id="budget-edit-error" role="alert">
                    {editError}
                  </p>
                ) : null}
                <div className="br-track tall">
                  <div
                    className="br-fill"
                    style={{
                      width: Math.min(spentPct, 1) * 100 + "%",
                      background: over ? "var(--danger)" : c.color,
                    }}
                  />
                </div>
                <div className="be-meta">
                  {!budgetSet ? (
                    <span>{t("budget.notSet")}</span>
                  ) : over ? (
                    <span className="br-over-txt">
                      {t("budget.overBy", {
                        committed: fmtMoney(committed - budget, { currency }),
                      })}
                    </span>
                  ) : held > 0 ? (
                    <span>
                      {t(isSavingsCategory(c) ? "budget.heldSaved" : "budget.heldSpent", {
                        available: fmtMoney(available, { currency }),
                        spent: fmtMoney(spent, { currency }),
                        held: fmtMoney(held, { currency }),
                      })}
                    </span>
                  ) : (
                    <span>
                      {t("budget.left", { budget: fmtMoney(budget - spent, { currency }) })}
                    </span>
                  )}
                  <div className="be-subs">
                    {liveSubs(categoryIndex.catById[c.id] ?? c).map((sub) => {
                      const amount = wallet?.subcategoryBudgets?.[c.id]?.[sub.id];
                      const subEditing = editing(c.id, sub.id);

                      return (
                        <div key={sub.id} className="be-sub-row">
                          <span className="be-sub-name">{subcategoryName(sub)}</span>
                          {subEditing ? (
                            <div className="be-edit">
                              <span className="be-cur">{getCurrency(currency).symbol}</span>
                              <input
                                autoFocus
                                disabled={savingEdit || budgetsSaving}
                                type="text"
                                inputMode="text"
                                value={draft}
                                aria-label={t("budget.subFieldLabel", {
                                  name: categoryName(c),
                                  name2: subcategoryName(sub),
                                })}
                                aria-invalid={!!editError}
                                aria-describedby={editError ? "budget-edit-error" : undefined}
                                onChange={(e) => {
                                  setDraft(e.target.value);
                                  setEditError("");
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") void commit();
                                  if (e.key === "Escape") closeEdit();
                                }}
                                onBlur={(e) => {
                                  if (!isCalculatorFocus(e)) void commit();
                                }}
                              />
                              <AmountCalculator
                                value={draft}
                                disabled={savingEdit || budgetsSaving}
                                onUse={(value) => {
                                  setDraft(value);
                                  setEditError("");
                                }}
                                onLeave={() => void commit()}
                              />
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="be-amt"
                              onClick={() => startEdit(c.id, sub.id)}
                            >
                              {isBudgetSet(amount)
                                ? fmtMoney(amount, { currency })
                                : t("budget.unset")}
                            </button>
                          )}
                          {subEditing && draftIsExpression ? (
                            <FadeIn className="amount-live-total">
                              = {fmtMoney(draftEvaluated, { currency })}
                            </FadeIn>
                          ) : null}
                          {subEditing && editError ? (
                            <p className="fld-error" id="budget-edit-error" role="alert">
                              {editError}
                            </p>
                          ) : null}
                        </div>
                      );
                    })}
                    {(categoryIndex.catById[c.id]?.subs ?? c.subs)
                      .filter(
                        (sub) =>
                          sub.archived && isBudgetSet(wallet?.subcategoryBudgets?.[c.id]?.[sub.id]),
                      )
                      .map((sub) => (
                        <div key={sub.id} className="be-sub-row">
                          <span className="be-sub-name">
                            {t("common.archivedName", { name: subcategoryName(sub) })}
                          </span>
                          <span className="be-sub-label">
                            {fmtMoney(wallet?.subcategoryBudgets?.[c.id]?.[sub.id] ?? 0, {
                              currency,
                            })}
                          </span>
                        </div>
                      ))}
                    {wallet?.subcategoryBudgets?.[c.id] &&
                    (budget ?? 0) >
                      Object.values(wallet.subcategoryBudgets[c.id]!).reduce(
                        (sum, n) => sum + n,
                        0,
                      ) ? (
                      <span className="be-sub-note">
                        {t("budget.unallocated", {
                          budget: fmtMoney(
                            (budget ?? 0) -
                              Object.values(wallet.subcategoryBudgets[c.id]!).reduce(
                                (sum, n) => sum + n,
                                0,
                              ),
                            { currency },
                          ),
                        })}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

type MonthBreakdownProps = {
  expenses: Expense[];
  budgets: Budgets;
  wallet: FinancialWallet | null | undefined;
  month: string;
  currency: string;
  categoryIndex: CategoryIndex;
  balanceExpenses?: Expense[];
};

/** The month's category donut and spending/earning trend — the detailed view Home leaves to Insights. */
function MonthBreakdown({
  expenses,
  budgets,
  wallet,
  month,
  currency,
  categoryIndex,
  balanceExpenses,
}: MonthBreakdownProps) {
  const t = useT();
  const st = useMemo(
    () =>
      monthStats(expenses, budgets, wallet ?? EMPTY_WALLET, month, categoryIndex, undefined, {
        balanceExpenses,
      }),
    [expenses, budgets, wallet, month, categoryIndex, balanceExpenses],
  );
  const [hoverCat, setHoverCat] = useState<string | null>(null);
  const [expandedCat, setExpandedCat] = useState<Record<string, boolean>>({});
  const [catKind, setCatKind] = useState<"expense" | "income">("expense");
  const isMobile = useIsMobile();
  const donutSize = isMobile ? 168 : 188;
  const donutThickness = isMobile ? 12 : 14;
  const catByCat = catKind === "income" ? st.incomeByCat : st.byCat;
  const catBySub = catKind === "income" ? st.incomeBySub : st.bySub;
  const catSourceCategories = useMemo(
    () =>
      catKind === "income"
        ? [
            ...categoryIndex.incomeCategories,
            ...categoryIndex.archivedCategories.filter((c) => isIncomeCategory(c)),
          ]
        : spendingCategoriesFor(categoryIndex, (id) => (st.byCat[id] || 0) > 0),
    [categoryIndex, catKind, st.byCat],
  );
  const donutData = useMemo(
    () =>
      catSourceCategories
        .map((c) => ({
          id: c.id,
          label: categoryName(c),
          value: catByCat[c.id] || 0,
          color: c.color,
          glyph: displayGlyph(c.glyph, c.id),
        }))
        .filter((d) => d.value > 0)
        .sort((a, b) => b.value - a.value),
    [catSourceCategories, catByCat],
  );
  const totalAll = useMemo(() => donutData.reduce((s, d) => s + d.value, 0), [donutData]);

  const [yy, mm] = month.split("-").map(Number);
  const days = new Date(yy ?? 0, mm ?? 0, 0).getDate();
  const todayCap = month === CURRENT_MONTH_KEY ? CURRENT_DAY : days;
  /** Per-day spend / income split by source — powers the trend hover card. */
  const dayFlows = useMemo(
    () => dayFlowSeries(st.list, month, categoryIndex, todayCap),
    [st.list, month, categoryIndex, todayCap],
  );
  const trendDetails = useMemo(
    () => dayFlows.map((f) => ({ ...f, label: `${weekdayLabel(f.day)}, ${dayLabel(f.day)}` })),
    [dayFlows],
  );
  /** Cumulative spend and earnings per day of the selected month. */
  const { cum, earnCum } = useMemo(() => {
    const spentPoints: Array<{ x: string; v: number }> = [];
    const earnedPoints: Array<{ x: string; v: number }> = [];
    let spentRun = 0;
    let earnedRun = 0;
    for (const flow of dayFlows) {
      spentRun += flow.spent;
      earnedRun += flow.earned;
      spentPoints.push({ x: flow.label, v: spentRun });
      earnedPoints.push({ x: flow.label, v: earnedRun });
    }
    return { cum: spentPoints, earnCum: earnedPoints };
  }, [dayFlows]);
  /** The trend line's own running total includes savings deposits (it
   *  mirrors the chart's budget line, which counts the savings envelope) —
   *  pull that back out so the Spending figure doesn't double up with the
   *  Saved figure next to it. */
  const trendSpent = (cum.length ? cum[cum.length - 1]!.v : 0) - st.saved;

  const { accent } = useTheme();
  const activeCat = hoverCat;

  return (
    <>
      <section className="panel donut-panel" data-tour="tour-insights-donut">
        <div className="panel-head panel-head--row" data-animate="fade-up">
          <h3>{t("chart.byCategory")}</h3>
          <Segmented
            label={t("chart.breakdownType")}
            options={[
              { v: "expense", label: t("money.expense") },
              { v: "income", label: t("money.income") },
            ]}
            value={catKind}
            onChange={setCatKind}
          />
        </div>
        <div className="donut-wrap">
          <div className="donut-stage">
            <Donut
              data={donutData}
              size={donutSize}
              thickness={donutThickness}
              onHover={setHoverCat}
              activeId={activeCat}
            />
            <div className="donut-center">
              <div className="dc-label">
                {activeCat && categoryIndex.catById[activeCat]
                  ? categoryName(categoryIndex.catById[activeCat])
                  : t("chart.total", { currency })}
              </div>
              <ReadableValue as="div" className="dc-value">
                {activeCat ? fmtNumber(catByCat[activeCat] ?? 0) : fmtNumber(totalAll)}
              </ReadableValue>
            </div>
          </div>
          {donutData.length ? (
            <ul className="legend">
              {donutData.map((d) => {
                const open = expandedCat[d.id] ?? false;
                const subs = categoryIndex.catById[d.id]?.subs ?? [];
                const subRows = subs
                  .map((s) => ({ ...s, value: catBySub[s.id] || 0 }))
                  .filter((s) => s.value > 0)
                  .sort((a, b) => b.value - a.value);

                return (
                  <li
                    key={d.id}
                    className={"legend-block" + (activeCat && activeCat !== d.id ? " dim" : "")}
                  >
                    <button
                      type="button"
                      className="legend-row"
                      aria-expanded={subRows.length ? open : undefined}
                      aria-label={
                        subRows.length
                          ? t(open ? "category.collapse" : "category.expand", { name: d.label })
                          : d.label
                      }
                      onClick={() => {
                        if (!subRows.length) return;
                        setExpandedCat((e) => ({ ...e, [d.id]: !open }));
                      }}
                      onMouseEnter={() => setHoverCat(d.id)}
                      onMouseLeave={() => setHoverCat(null)}
                      onTouchStart={() => setHoverCat(d.id)}
                    >
                      <span className="legend-expand">
                        {subRows.length ? <Icon name="chevD" size={14} /> : null}
                      </span>
                      <span className="lg-swatch">{d.glyph}</span>
                      <span className="lg-name">{d.label}</span>
                      <ReadableValue as="span" className="lg-amt">
                        {fmtMoney(d.value, { currency })}
                      </ReadableValue>
                    </button>
                    {subRows.length ? (
                      <div className={"legend-sub-reveal" + (open ? "" : " is-collapsed")}>
                        <ul className="legend-sub-list">
                          {subRows.map((s) => (
                            <li key={s.id}>
                              <span className="lg-name">{subcategoryName(s)}</span>
                              <ReadableValue as="span" className="lg-amt lg-sub-amt">
                                {fmtMoney(s.value, { currency })}
                              </ReadableValue>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState
              title={catKind === "income" ? t("chart.noIncome") : t("chart.noSpending")}
              sub={t("chart.emptyHint")}
            />
          )}
        </div>
      </section>

      <section className="panel trend-panel" data-tour="tour-insights-trend">
        <div className="trend-stats">
          <div className="trend-total" data-animate="fade-up">
            <span className="trend-key">
              <i className="trend-dot" style={{ background: accent }} /> {t("money.spending")}
            </span>
            <ReadableValue as="span" className="trend-now">
              {fmtMoney(trendSpent, { currency })}
            </ReadableValue>
          </div>
          <div className="trend-total" data-animate="fade-up">
            <span className="trend-key">
              <i className="trend-dot trend-dot--earn" /> {t("money.earning")}
            </span>
            <ReadableValue as="span" className="trend-now trend-now--earn">
              {fmtMoney(st.earned, { currency })}
            </ReadableValue>
          </div>
          <div className="trend-total" data-animate="fade-up">
            <span className="trend-key">
              <i className="trend-dot trend-dot--saved" /> {t("money.saved")}
            </span>
            <ReadableValue as="span" className="trend-now trend-now--saved">
              {fmtMoney(st.saved, { currency })}
            </ReadableValue>
          </div>
          <div className="trend-total" data-animate="fade-up">
            <span className="trend-key">
              <i
                className={
                  "trend-dot" + (st.remaining < 0 ? " trend-dot--danger" : " trend-dot--ok")
                }
              />
              {t("money.remaining")}
            </span>
            <ReadableValue
              as="span"
              className={"trend-now" + (st.remaining < 0 ? " trend-now--danger" : " trend-now--ok")}
            >
              {fmtMoney(st.remaining, { currency })}
            </ReadableValue>
          </div>
        </div>
        <AreaTrend
          points={cum.length ? cum : [{ x: "1", v: 0 }]}
          compare={earnCum.length ? earnCum : [{ x: "1", v: 0 }]}
          accent={accent}
          height={210}
          budgetLine={st.totalBudget}
          details={trendDetails.length ? trendDetails : null}
          format={(n) => fmtMoney(n, { currency })}
        />
      </section>
    </>
  );
}

type InsightsProps = {
  expenses: Expense[];
  budgets: Budgets;
  wallet: FinancialWallet | null | undefined;
  month: string;
  currency: string;
  categoryIndex: CategoryIndex;
  capitalPlans: CapitalPlan[];
  setMonth: (month: string) => void;
  balanceExpenses?: Expense[];
};

/** One of the four Kakeibo questions: the question and its figure, then the detail behind it. */
function Chapter({
  number,
  question,
  label,
  lead,
  note,
  tour,
  children,
}: {
  number: number;
  question: string;
  /** What the lead figure measures. */
  label?: string;
  lead?: string;
  note?: ReactNode;
  tour?: string;
  children: ReactNode;
}) {
  const id = `kakeibo-${number}`;

  return (
    <section className="kakeibo" data-tour={tour} aria-labelledby={id}>
      <header className="kakeibo-head" data-animate="fade-up">
        <span className="kakeibo-no" aria-hidden="true">
          {number}
        </span>
        <h2 id={id}>{question}</h2>
        {lead ? (
          <div className="kakeibo-lead">
            <p className="kakeibo-label">{label}</p>
            <ReadableValue as="p" className="kakeibo-figure">
              {lead}
            </ReadableValue>
            <p className="kakeibo-note">{note}</p>
          </div>
        ) : null}
      </header>
      <div className="kakeibo-body">{children}</div>
    </section>
  );
}

// ── Insights ────────────────────────────────────────────────────────
export function Insights({
  expenses,
  budgets,
  wallet,
  month,
  currency,
  categoryIndex,
  capitalPlans,
  setMonth,
  balanceExpenses,
}: InsightsProps) {
  const t = useT();
  const { accent } = useTheme();
  const [chartPeriod, setChartPeriod] = useState<ChartPeriod>("monthly");
  const [habitPeriod, setHabitPeriod] = useState<HabitPeriod>("month");
  const [incomeWindow, setIncomeWindow] = useState<IncomeWindow>("6mo");
  const [viewCurrency, setViewCurrency] = useState(currency);
  const fxQuery = useQuery({
    queryKey: ["fx", currency],
    queryFn: () => fetchFxRates(currency),
    staleTime: 60 * 60 * 1000,
  });
  const fxRates = fxQuery.data?.rates ?? null;
  const fxStatus = fxQuery.data ? "ready" : fxQuery.isFetching ? "loading" : "error";

  useEffect(() => {
    setViewCurrency(currency);
  }, [currency]);

  const canConvert =
    viewCurrency === currency ||
    (fxStatus === "ready" && typeof fxRates?.[viewCurrency] === "number");
  const displayCurrency = canConvert ? viewCurrency : currency;
  const money = (n: number) =>
    fmtMoney(roundMoney(fxConvert(n, currency, displayCurrency, fxRates)), {
      currency: displayCurrency,
    });

  // The month names follow the language.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const chartMonths = useMemo(() => monthsWindow(month), [month, t]);

  /*
   * Insights only carries the wallet-scoped 36-month `expenses` window (not
   * the all-time savingsTxns the Piggies view uses), so balances shown here
   * are windowed rather than lifetime — fine for pace/streak analysis, not
   * meant to be read as a piggy's true balance.
   */
  const savingsSlice = useMemo(
    () => expenses.filter((e) => ["savings", "withdrawal"].includes(classifyTx(e, categoryIndex))),
    [expenses, categoryIndex],
  );
  const windowedPiggies = useMemo(
    () => buildPiggies(savingsSlice, categoryIndex),
    [savingsSlice, categoryIndex],
  );
  const savingsInsights = useMemo(
    () =>
      computeSavingsInsights(
        savingsSlice,
        expenses,
        windowedPiggies,
        categoryIndex,
        month,
        SAVINGS_WINDOW_MONTHS,
        capitalPlans,
      ),
    [savingsSlice, expenses, windowedPiggies, categoryIndex, month, capitalPlans],
  );

  /** Pre-aggregate spend and income by month and category once for Insights charts. */
  const monthlyAgg = useMemo(() => {
    const monthKeys = new Set(chartMonths.map((m) => m.key));
    type Bucket = {
      spent: number;
      earned: number;
      byCat: Record<string, number>;
      /** Income keyed by subcategory — most wallets have a single income category. */
      byIncomeSub: Record<string, number>;
    };
    const byMonth = new Map<string, Bucket>();
    for (const key of monthKeys)
      byMonth.set(key, { spent: 0, earned: 0, byCat: {}, byIncomeSub: {} });

    for (const e of expenses) {
      const key = e.date.slice(0, 7);
      if (!monthKeys.has(key)) continue;
      const bucket = byMonth.get(key)!;
      const cat = catOf(e.sub, categoryIndex);

      const cls = classifyTx(e, categoryIndex);
      if (cls === "withdrawal") continue;
      if (cls === "income") {
        bucket.earned += e.amount;
        bucket.byIncomeSub[e.sub] = (bucket.byIncomeSub[e.sub] || 0) + e.amount;
        continue;
      }
      if (!isOutgoing(e) || isSavings(e, categoryIndex)) continue;
      bucket.spent += e.amount;
      bucket.byCat[cat] = (bucket.byCat[cat] || 0) + e.amount;
    }

    return byMonth;
  }, [expenses, chartMonths, categoryIndex]);

  const chartBars = useMemo(() => {
    return spendingChartSeries(chartPeriod, expenses, month, categoryIndex).map((bar) => ({
      ...bar,
      spent: roundMoney(fxConvert(bar.spent, currency, displayCurrency, fxRates)),
      earned: roundMoney(fxConvert(bar.earned, currency, displayCurrency, fxRates)),
    }));
  }, [chartPeriod, expenses, month, categoryIndex, currency, displayCurrency, fxRates]);
  const cur = useMemo(
    () => monthStats(expenses, budgets, wallet ?? EMPTY_WALLET, month, categoryIndex),
    [expenses, budgets, wallet, month, categoryIndex],
  );
  const spendingBudget = cur.spendingBudget;
  const chartBudget = useMemo(
    () =>
      roundMoney(
        fxConvert(
          chartBudgetForPeriod(chartPeriod, spendingBudget, month),
          currency,
          displayCurrency,
          fxRates,
        ),
      ),
    [chartPeriod, spendingBudget, month, currency, displayCurrency, fxRates],
  );
  const activeChartKey = chartActiveKey(chartPeriod, month);
  const idx = MONTHS.findIndex((m) => m.key === month);
  const prevKey = idx > 0 ? (MONTHS[idx - 1]?.key ?? null) : null;
  const prev = useMemo(
    () =>
      prevKey
        ? monthStats(expenses, budgets, wallet ?? EMPTY_WALLET, prevKey, categoryIndex)
        : null,
    [expenses, budgets, wallet, prevKey, categoryIndex],
  );

  const catRows = useMemo(
    () =>
      // Retired envelopes stay in the list while they still have spend anywhere
      // in the charted window, so the rows keep summing to the period total.
      spendingCategoriesFor(categoryIndex, (id) =>
        chartMonths.some((mo) => (monthlyAgg.get(mo.key)?.byCat[id] || 0) > 0),
      )
        .map((c) => {
          const now = cur.byCat[c.id] || 0;
          const was = prev ? prev.byCat[c.id] || 0 : 0;
          const series = chartMonths.map((mo) =>
            roundMoney(
              fxConvert(
                monthlyAgg.get(mo.key)?.byCat[c.id] || 0,
                currency,
                displayCurrency,
                fxRates,
              ),
            ),
          );
          const delta = was ? (now - was) / was : now > 0 ? 1 : 0;

          return { c, now, was, delta, series };
        })
        .sort((a, b) => b.now - a.now),
    [categoryIndex, cur.byCat, prev, chartMonths, monthlyAgg, currency, displayCurrency, fxRates],
  );

  // top subcategories this month
  const subTotals: Record<string, number> = {};
  cur.list
    .filter((e) => isOutgoing(e) && !isSavings(e, categoryIndex))
    .forEach((e) => {
      subTotals[e.sub] = (subTotals[e.sub] || 0) + e.amount;
    });
  const topSubs = Object.entries(subTotals)
    .map(([sub, v]) => ({ sub, v }))
    .sort((a, b) => b.v - a.v)
    .slice(0, 6);
  const maxSub = topSubs.length ? (topSubs[0]?.v ?? 1) : 1;

  // ── Income ────────────────────────────────────────────────────────
  /** Income totals per subcategory for one month's transactions. */
  const incomeBySub = useCallback(
    (list: Expense[]) => {
      const totals: Record<string, number> = {};
      for (const e of list) {
        if (classifyTx(e, categoryIndex) !== "income") continue;
        totals[e.sub] = (totals[e.sub] || 0) + e.amount;
      }

      return totals;
    },
    [categoryIndex],
  );

  /** One row per income source that has ever paid out inside the chart window. */
  const incomeRows = useMemo(() => {
    const now = incomeBySub(cur.list);
    const was = prev ? incomeBySub(prev.list) : {};
    const sources = new Set([...Object.keys(now), ...Object.keys(was)]);
    for (const mo of chartMonths) {
      for (const sub of Object.keys(monthlyAgg.get(mo.key)?.byIncomeSub ?? {})) sources.add(sub);
    }

    return [...sources]
      .map((sub) => {
        const meta = categoryIndex.subById[sub];
        const cat = meta ? categoryIndex.catById[meta.catId] : null;
        const amount = now[sub] || 0;
        const before = was[sub] || 0;
        const series = chartMonths.map((mo) =>
          roundMoney(
            fxConvert(
              monthlyAgg.get(mo.key)?.byIncomeSub[sub] || 0,
              currency,
              displayCurrency,
              fxRates,
            ),
          ),
        );

        return {
          sub,
          name: meta ? subcategoryName(meta) : sub,
          cat,
          now: amount,
          delta: before ? (amount - before) / before : amount > 0 ? 1 : 0,
          series,
        };
      })
      .filter((row) => row.cat)
      .sort((a, b) => b.now - a.now);
  }, [
    categoryIndex.subById,
    categoryIndex.catById,
    cur.list,
    prev,
    chartMonths,
    monthlyAgg,
    currency,
    displayCurrency,
    fxRates,
    incomeBySub,
  ]);

  // top income sources this month
  const topIncomeSubs = Object.entries(incomeBySub(cur.list))
    .map(([sub, v]) => ({ sub, v }))
    .sort((a, b) => b.v - a.v)
    .slice(0, 6);
  const maxIncomeSub = topIncomeSubs.length ? (topIncomeSubs[0]?.v ?? 1) : 1;

  const netKept = cur.earned - cur.spent;
  const keptPct = fmtNumber(cur.earned ? (netKept / cur.earned) * 100 : 0);

  const habit = useMemo(
    () => assessSpendingHabit(expenses, habitPeriod, month, categoryIndex),
    [expenses, habitPeriod, month, categoryIndex],
  );
  const habitTrail = useMemo(
    () => habitTrajectory(expenses, month, categoryIndex),
    [expenses, month, categoryIndex], // deliberately NOT habitPeriod — the trail is always the trailing 6 months
  );
  const habitTrailMaxSpend = useMemo(
    () => Math.max(...habitTrail.map((p) => p.spend), 1),
    [habitTrail],
  );
  const habitShift = useMemo(
    () => (habit.status === "ready" ? describeHabitShift(habitTrail) : null),
    [habit.status, habitTrail],
  );
  const incomeProfile = useMemo(
    () => assessIncomeProfile(expenses, month, incomeWindow, categoryIndex),
    [expenses, month, incomeWindow, categoryIndex],
  );
  const showDeclaredIncomeNote = declaresMonthlyIncome(wallet);

  /** "Vs last month +RM 80.00, 6% higher" under a chapter's figure. */
  const versusLast = (now: number, before: number | undefined, more: "good" | "bad") => {
    if (before === undefined) return t("insights.noPrior");
    const delta = now - before;
    const tone = !delta ? "" : delta > 0 === (more === "good") ? "is-good" : "is-bad";

    return (
      <>
        {t("insights.vsLastMonth")}{" "}
        <ReadableValue as="span" className={tone}>
          {(delta >= 0 ? "+" : "−") + money(Math.abs(delta))}
        </ReadableValue>{" "}
        (
        {t(delta >= 0 ? "insights.higher" : "insights.lower", {
          pct: fmtNumber((Math.abs(delta) / (before || 1)) * 100),
        })}
        )
      </>
    );
  };
  const monthName = monthLabel(month, true);

  return (
    <div className="view kakeibo-view">
      <div className="insights-fx" data-tour="tour-insights-fx">
        <div className="insights-fx-main">
          <label className="fld-label" htmlFor="insights-currency">
            {t("insights.viewIn")}
          </label>
          <CurrencyPicker
            id="insights-currency"
            className="insights-fx-select"
            value={viewCurrency}
            onChange={setViewCurrency}
            badgeFor={(code) => (code === currency ? "wallet" : null)}
          />
        </div>
      </div>

      <Chapter
        number={1}
        question={t("insights.askIncome")}
        label={`${t("money.income")} · ${monthName}`}
        lead={money(cur.earned)}
        note={versusLast(cur.earned, prev?.earned, "good")}
        tour="tour-insights-income"
      >
        <section className="panel">
          <div className="panel-head" data-animate="fade-up">
            <h3>{t("insights.incomeTrends")}</h3>
            <p className="panel-sub">{t("insights.bySource")}</p>
          </div>
          <div className="cat-trend-list">
            {incomeRows.length ? (
              incomeRows.map(({ sub, name, cat, now, delta, series }) => (
                <div key={sub} className="ctrow" data-animate="fade-up">
                  <div className="ct-name">
                    <CatGlyph glyph={cat!.glyph} id={cat!.id} /> {name}
                  </div>
                  <MiniSpark values={series} color={cat!.color} />
                  <ReadableValue as="div" className="ct-amt">
                    {money(now)}
                  </ReadableValue>
                  <div
                    className={
                      "ct-delta ct-delta--income " +
                      (delta > 0.001 ? "up" : delta < -0.001 ? "down" : "flat")
                    }
                  >
                    {delta > 0.001 ? "▲" : delta < -0.001 ? "▼" : "—"}{" "}
                    {fmtNumber(Math.abs(delta * 100))}%
                  </div>
                </div>
              ))
            ) : (
              <EmptyState title={t("chart.noIncome")} sub={t("insights.incomeEmptyHint")} />
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head" data-animate="fade-up">
            <h3>{t("insights.topSources")}</h3>
            <p className="panel-sub">{monthLabel(month, true)}</p>
          </div>
          <div className="topsub-list">
            {topIncomeSubs.length ? (
              topIncomeSubs.map(({ sub, v }) => {
                const s = categoryIndex.subById[sub];
                const c = s ? categoryIndex.catById[s.catId] : null;
                if (!s || !c) return null;
                return (
                  <div key={sub} className="ts-row">
                    <div className="ts-head">
                      <span>
                        {subcategoryName(s)} <span className="ts-cat">· {categoryName(c)}</span>
                      </span>
                      <ReadableValue as="span" className="ts-amt">
                        {money(v)}
                      </ReadableValue>
                    </div>
                    <div className="ts-track">
                      <div
                        className="ts-fill"
                        style={{ width: (v / maxIncomeSub) * 100 + "%", background: c.color }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <EmptyState
                title={t("insights.nothingEarned")}
                sub={t("insights.nothingEarnedIn", { month: monthLabel(month, true) })}
              />
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head profile-head" data-animate="fade-up">
            <div>
              <h3>{t("insights.incomeProfile")}</h3>
              <p className="panel-sub">
                {incomeProfile.status === "ready"
                  ? t("insights.basedOnIncome", { windowLabel: incomeProfile.windowLabel })
                  : t("insights.needsHistory", { windowLabel: incomeProfile.windowLabel })}
              </p>
            </div>
            <Segmented
              label={t("insights.incomePeriod")}
              options={[
                { v: "6mo", label: t("insights.last6") },
                { v: "12mo", label: t("insights.last12") },
              ]}
              value={incomeWindow}
              onChange={setIncomeWindow}
            />
          </div>

          {incomeProfile.status === "insufficient" ? (
            <div className="profile-locked">
              <div className="profile-locked-mark" aria-hidden="true">
                ◌
              </div>
              <div className="profile-locked-copy">
                <p className="profile-locked-title">
                  {t("insights.incomeLocked", { INCOME_MIN_EVENTS, INCOME_MIN_MONTHS })}
                </p>
                <p className="profile-locked-sub">
                  {incomeProfile.txHave === 0
                    ? t("insights.incomeNone", { windowLabel: incomeProfile.windowLabel })
                    : t("insights.incomeHave", {
                        txHave: incomeProfile.txHave,
                        txNeeded: incomeProfile.txNeeded,
                        monthsHave: incomeProfile.monthsHave,
                        monthsNeeded: incomeProfile.monthsNeeded,
                        windowLabel: incomeProfile.windowLabel,
                      })}
                </p>
              </div>
              <div
                className="profile-progress"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={incomeProfile.txNeeded}
                aria-valuenow={Math.min(incomeProfile.txHave, incomeProfile.txNeeded)}
                aria-label={t("insights.incomeProgress")}
              >
                <div
                  className="profile-progress-fill"
                  style={{
                    width: `${Math.min(100, (incomeProfile.txHave / incomeProfile.txNeeded) * 100)}%`,
                  }}
                />
              </div>
            </div>
          ) : (
            <div className={"profile-result profile-tinted style-" + incomeProfile.style.id}>
              <div className="profile-identity">
                <div className="profile-crown">
                  <p className="profile-temperament">{incomeProfile.style.temperament}</p>
                  <span className={"profile-confidence conf-" + incomeProfile.confidence.level}>
                    {t("insights.confidence", {
                      level: t(`level.${incomeProfile.confidence.level}`),
                    })}
                  </span>
                </div>
                <h4 className="profile-title">
                  {incomeProfile.style.title}
                  {incomeProfile.blend.secondary && (
                    <span className="profile-blend">
                      {t("insights.streakOf", { trait: incomeProfile.blend.secondary.trait })}
                    </span>
                  )}
                </h4>
              </div>
            </div>
          )}

          {showDeclaredIncomeNote && (
            <p className="profile-callout">
              {t("insights.declaredNote", {
                income: money(wallet?.income ?? 0),
                value:
                  incomeProfile.status === "ready" ? money(incomeProfile.metrics.monthlyMean) : "—",
              })}
            </p>
          )}
        </section>
      </Chapter>

      <Chapter
        number={2}
        question={t("insights.askKept")}
        label={`${t("insights.netKept")} · ${monthName}`}
        lead={money(netKept)}
        note={cur.earned ? t("insights.keptShare", { keptPct }) : t("insights.noIncomeRecorded")}
        tour="tour-insights-savings"
      >
        <section className="panel">
          <div className="panel-head" data-animate="fade-up">
            <div>
              <h3>{t("insights.savings")}</h3>
            </div>
          </div>
          <div className="summary-grid sg-2">
            <SummaryCard
              label={t("insights.toPlans")}
              tone="ok"
              value={money(savingsInsights.capitalNetFlow)}
              sub={t("insights.toSavings", { piggyNetFlow: money(savingsInsights.piggyNetFlow) })}
            />
            <SummaryCard
              label={t("insights.savingStreak")}
              value={t("insights.months", { count: savingsInsights.currentStreak })}
            />
          </div>
          {savingsInsights.headlines.length ? (
            <ul className="piggy-headlines piggy-headlines--spaced">
              {savingsInsights.headlines.map((h) => (
                <li key={h.id} className={`piggy-headline piggy-headline--${h.tone}`}>
                  {h.text}
                </li>
              ))}
            </ul>
          ) : (
            <p className="panel-sub piggy-headlines-empty">{t("insights.keepSaving")}</p>
          )}
          <CapitalPaceList plans={savingsInsights.perPlan} money={money} />
        </section>
      </Chapter>

      <Chapter
        number={3}
        question={t("insights.askSpent")}
        label={`${t("money.spending")} · ${monthName}`}
        lead={money(cur.spent)}
        note={versusLast(cur.spent, prev?.spent, "bad")}
      >
        <MonthBreakdown
          expenses={expenses}
          budgets={budgets}
          wallet={wallet}
          month={month}
          currency={currency}
          categoryIndex={categoryIndex}
          balanceExpenses={balanceExpenses}
        />

        <div className="kakeibo-body" data-tour="tour-insights-trends">
          <section className="panel">
            <div className="panel-head" data-animate="fade-up">
              <h3>{t("insights.categoryTrends")}</h3>
              <p className="panel-sub">{t("insights.vsPrevious")}</p>
            </div>
            <div className="cat-trend-list">
              {catRows.map(({ c, now, delta, series }) => (
                <div key={c.id} className="ctrow" data-animate="fade-up">
                  <div className="ct-name">
                    <CatGlyph glyph={c.glyph} id={c.id} /> {categoryName(c)}
                  </div>
                  <MiniSpark values={series} color={c.color} />
                  <ReadableValue as="div" className="ct-amt">
                    {money(now)}
                  </ReadableValue>
                  <div
                    className={
                      "ct-delta " + (delta > 0.001 ? "up" : delta < -0.001 ? "down" : "flat")
                    }
                  >
                    {delta > 0.001 ? "▲" : delta < -0.001 ? "▼" : "—"}{" "}
                    {fmtNumber(Math.abs(delta * 100))}%
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head" data-animate="fade-up">
              <h3>{t("insights.topSubs")}</h3>
              <p className="panel-sub">{monthLabel(month, true)}</p>
            </div>
            <div className="topsub-list">
              {topSubs.length ? null : (
                <EmptyState title={t("chart.noSpending")} sub={t("chart.emptyHint")} />
              )}
              {topSubs.map(({ sub, v }) => {
                const s = categoryIndex.subById[sub];
                const c = s ? categoryIndex.catById[s.catId] : null;
                if (!s || !c) return null;
                return (
                  <div key={sub} className="ts-row">
                    <div className="ts-head">
                      <span>
                        {subcategoryName(s)} <span className="ts-cat">· {categoryName(c)}</span>
                      </span>
                      <ReadableValue as="span" className="ts-amt">
                        {money(v)}
                      </ReadableValue>
                    </div>
                    <div className="ts-track">
                      <div
                        className="ts-fill"
                        style={{ width: (v / maxSub) * 100 + "%", background: c.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </Chapter>

      <Chapter number={4} question={t("insights.askChange")}>
        <section className="panel" data-tour="tour-insights-habits">
          <div className="panel-head profile-head" data-animate="fade-up">
            <div>
              <h3>{t("insights.expenseProfile")}</h3>
              <p className="panel-sub">
                {t("insights.basedOnExpense", { periodLabel: habit.periodLabel })}
              </p>
            </div>
            <Segmented
              label={t("insights.expensePeriod")}
              options={[
                { v: "month", label: t("insights.perMonth") },
                { v: "year", label: t("insights.perYear") },
                { v: "rolling90", label: t("insights.last90") },
              ]}
              value={habitPeriod}
              onChange={setHabitPeriod}
            />
          </div>

          {habit.status === "insufficient" ? (
            <div className="profile-locked">
              <div className="profile-locked-mark" aria-hidden="true">
                ◌
              </div>
              <div className="profile-locked-copy">
                <p className="profile-locked-title">{t("insights.styleLocked")}</p>
                <p className="profile-locked-sub">
                  {habit.daysHave === 0
                    ? t("insights.habitNone", { period: habit.periodLabel })
                    : t("insights.habitHave", {
                        have: habit.daysHave,
                        needed: habit.daysNeeded,
                        period: habit.periodLabel,
                      })}{" "}
                  {t("insights.habitMore", { days: habit.daysNeeded - habit.daysHave })}
                </p>
              </div>
              <div
                className="profile-progress"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={habit.daysNeeded}
                aria-valuenow={habit.daysHave}
                aria-label={t("insights.styleProgress")}
              >
                <div
                  className="profile-progress-fill"
                  style={{ width: `${(habit.daysHave / habit.daysNeeded) * 100}%` }}
                />
              </div>
            </div>
          ) : (
            <div className={"profile-result profile-tinted style-" + habit.style.id}>
              <div className="profile-identity">
                <div className="profile-crown">
                  <p className="profile-temperament">{habit.style.temperament}</p>
                  <span className={"profile-confidence conf-" + habit.confidence.level}>
                    {t("insights.confidence", { level: t(`level.${habit.confidence.level}`) })}
                  </span>
                </div>
                <h4 className="profile-title">
                  {habit.style.title}
                  {habit.blend.secondary && (
                    <span className="profile-blend">
                      {t("insights.streakOf", { trait: habit.blend.secondary.trait })}
                    </span>
                  )}
                </h4>
              </div>

              <div className="profile-signals">
                <div className="profile-signal">
                  <p className="psig-label">{t("insights.busiestDay")}</p>
                  <ReadableValue as="p" className="psig-value">
                    {habit.metrics.topDowSampleDate
                      ? weekdayLabel(habit.metrics.topDowSampleDate)
                      : "—"}
                  </ReadableValue>
                  <p className="psig-hint">
                    {t("insights.shareOf", {
                      topDowShare: fmtNumber(habit.metrics.topDowShare * 100),
                    })}
                  </p>
                </div>
              </div>

              <div className="profile-trajectory">
                <p className="ptrl-note">{habitShift}</p>
                <div className="ptrl-grid">
                  {habitTrail.map((pt) => {
                    const isReady = pt.status === "ready";
                    return (
                      <button
                        key={pt.monthKey}
                        type="button"
                        className={
                          "ptrl-col profile-tinted " +
                          (isReady ? "style-" + pt.styleId : "") +
                          (pt.monthKey === month ? " is-active" : "")
                        }
                        onClick={() => setMonth(pt.monthKey)}
                        disabled={!isReady}
                      >
                        <div
                          className={"ptrl-bar" + (isReady ? "" : " is-empty")}
                          style={{
                            height: isReady
                              ? `${Math.max(6, (pt.spend / habitTrailMaxSpend) * 100)}%`
                              : "4px",
                          }}
                        />
                        <p className="ptrl-label">{monthLabel(pt.monthKey, false).split(" ")[0]}</p>
                        <p className="ptrl-style">
                          {pt.styleId ? HABIT_STYLES[pt.styleId].trait : "—"}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="panel" data-tour="tour-insights-chart">
          <div className="panel-head insights-chart-head" data-animate="fade-up">
            <div>
              <h3>{t("insights.monthOverMonth")}</h3>
            </div>
            <Segmented
              label={t("chart.period")}
              options={[
                { v: "daily", label: t("chart.daily") },
                { v: "monthly", label: t("chart.monthly") },
                { v: "quarterly", label: t("chart.quarterly") },
                { v: "yearly", label: t("chart.yearly") },
              ]}
              value={chartPeriod}
              onChange={setChartPeriod}
            />
          </div>
          <MoMBars
            months={chartBars}
            accent={accent}
            activeKey={activeChartKey}
            onSelect={(key) => setMonth(chartSelectionMonth(chartPeriod, key))}
            budget={chartBudget}
            format={money}
          />
        </section>
      </Chapter>
    </div>
  );
}

type RecurringProps = {
  expenses: Expense[];
  month: string;
  currency: string;
  categoryIndex: CategoryIndex;
  onEdit: (expense: Expense) => void;
};

// ── Recurring ───────────────────────────────────────────────────────
export function Recurring({ expenses, month, currency, categoryIndex, onEdit }: RecurringProps) {
  const t = useT();
  const list = recurringSchedulesForMonth(expenses, month);
  const total = roundMoney(list.reduce((s, e) => s + e.amount, 0));
  const monthlyEq = roundMoney(
    list.reduce((s, e) => s + recurringMonthlyEquivalent(e.amount, e.recurring), 0),
  );

  return (
    <div className="view">
      <div className="summary-grid sg-2" data-tour="tour-recurring-summary">
        <SummaryCard label={t("recurring.thisMonth")} value={fmtMoney(total, { currency })} />
        <SummaryCard
          label={t("recurring.monthlyEquivalent")}
          tone="spent"
          value={fmtMoney(monthlyEq, { currency })}
        />
      </div>
      <section className="panel">
        <div className="panel-head" data-animate="fade-up">
          <h2>{t("recurring.heading")}</h2>
        </div>
        <div className="rec-list" data-tour="tour-recurring-list">
          {list.length ? (
            list.map((e) => {
              const s = categoryIndex.subById[e.sub];
              const c = s ? categoryIndex.catById[s.catId] : null;
              if (!s || !c) return null;
              const dueDay = recurringDueDay(e, month);
              const scheduleKey = recurringScheduleKey(e);
              return (
                <button
                  type="button"
                  key={scheduleKey}
                  className="rec-row"
                  data-animate="fade-up"
                  onClick={() => onEdit(e)}
                >
                  <span className="rec-glyph" style={glyphTint(c.color)}>
                    {displayGlyph(c.glyph, c.id)}
                  </span>
                  <span className="rec-main">
                    <span className="rec-note">{e.note}</span>
                    <span className="rec-sub">
                      {categoryName(c)} · {subcategoryName(s)} · {recurringLabel(e.recurring)}
                    </span>
                  </span>
                  <span className="rec-day">
                    <span className="rec-day-n">{dueDay}</span>
                    <span className="rec-day-l">{monthLabel(month, false)}</span>
                  </span>
                  <ReadableValue as="span" className="rec-amt">
                    {fmtMoney(e.amount, { currency })}
                  </ReadableValue>
                </button>
              );
            })
          ) : (
            <EmptyState title={t("recurring.empty")} sub={t("recurring.emptyHint")} />
          )}
        </div>
      </section>
    </div>
  );
}
