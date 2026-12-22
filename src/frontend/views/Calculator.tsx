import { rich } from "@/frontend/lib/hooks/useT";
import { useT } from "@/frontend/lib/hooks/useT";
import { t } from "@/lib/i18n";
import { categoryName, subcategoryName } from "@/frontend/lib/category-name";
import { liveSubs } from "@/frontend/lib/categories";
import { ReadableValue } from "@/frontend/components/ReadableValue";
import { useModalMotion } from "@/frontend/lib/animate";
import { toast } from "@/frontend/lib/feedback";
import { CatGlyph, EmptyState, Icon, Segmented, SummaryCard } from "@/frontend/components/ui";
import {
  computeTax,
  isValidAllocationAmounts,
  isValidTaxLines,
  isValidTaxTotal,
  MY_TAX_PRESETS,
  replaceBudgetAllocations,
  type TaxPreset,
} from "@/frontend/lib/calculator";
import { fmtMoney, getCurrency, roundMoney } from "@/frontend/lib/data";
import {
  preventNegativeKeys,
  preventWheelChange,
  stripNegativeInput,
} from "@/frontend/lib/number-input";
import type { Budgets, CategoryIndex, FinancialWallet } from "@/frontend/lib/types";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

/*
 * Calculator — budgeting helper
 * ─────────────────────────────
 * Client-side only: deduct custom tax lines (a percentage of gross or a fixed
 * amount each) from income, allocate the
 * net across expense categories. Each category can set a ceiling above its
 * subcategory amounts; a blank ceiling uses the subcategory total. Apply
 * writes both to wallet budgets after confirmation.
 * Layout: Income + Deductions share a setup grid on wider screens;
 * Allocate by category uses a live progress bar and responsive cards.
 */

type TaxLine = {
  id: string;
  title: string;
  /** `pct` reads `value` as a percentage of gross; `fixed` as a flat amount. */
  mode: "pct" | "fixed";
  value: string;
  /** When set, this row was added by a tax preset toggle. */
  presetId?: string;
};

type CalculatorProps = {
  wallet: FinancialWallet | null | undefined;
  budgets: Budgets;
  setBudgets: (
    next: Budgets,
    breakdown?: FinancialWallet["subcategoryBudgets"],
  ) => void | Promise<void>;
  budgetsSaving?: boolean;
  currency: string;
  categoryIndex: CategoryIndex;
};

/** Parse a non-negative number from a draft string; empty → 0. */
function parseNonNeg(raw: string): number {
  const n = parseFloat(raw);

  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** Create a unique local id for ephemeral tax rows. */
function newTaxId(): string {
  return `tax-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Build an empty tax line with a default title. */
function emptyTaxLine(index: number): TaxLine {
  return {
    id: newTaxId(),
    title: index === 0 ? t("calc.tax") : t("calc.taxN", { index: index + 1 }),
    mode: "pct",
    value: "",
  };
}

export function Calculator({
  wallet,
  budgets,
  setBudgets,
  budgetsSaving = false,
  currency,
  categoryIndex,
}: CalculatorProps) {
  const t = useT();
  const expenseCategories = categoryIndex.expenseCategories;
  const grossDirty = useRef(false);
  const draftWallet = useRef<string | undefined>(undefined);
  const [grossDraft, setGrossDraft] = useState("");
  const [taxLines, setTaxLines] = useState<TaxLine[]>(() => [emptyTaxLine(0)]);
  const [amtByCat, setAmtByCat] = useState<Record<string, string>>({});
  const [ceilingByCat, setCeilingByCat] = useState<Record<string, string>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [applied, setApplied] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState("");
  /* `applying` state alone can't stop two clicks landing in the same task. */
  const applyingRef = useRef(false);
  const busy = applying || budgetsSaving;
  const titleId = useId();
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const { dismiss } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    active: confirmOpen,
    onDismiss: busy ? false : () => setConfirmOpen(false),
  });

  /** Prefill income from the active wallet when the wallet changes. */
  useEffect(() => {
    if (draftWallet.current !== wallet?.id) {
      grossDirty.current = false;
      draftWallet.current = wallet?.id;
      setAmtByCat({});
      setCeilingByCat({});
    }
    if (grossDirty.current) return;
    const income = wallet?.income ?? 0;
    setGrossDraft(income > 0 ? String(income) : "");
    setApplied(false);
  }, [wallet?.id, wallet?.income]);

  /** Keep allocation draft keys aligned with expense categories. */
  useEffect(() => {
    const ids = expenseCategories.flatMap((c) => liveSubs(c).map((sub) => `${c.id}:${sub.id}`));

    setAmtByCat((prev) => alignDraftMap(prev, ids));
    setCeilingByCat((prev) =>
      alignDraftMap(
        prev,
        expenseCategories.map((c) => c.id),
      ),
    );
  }, [expenseCategories]);

  const gross = parseNonNeg(grossDraft);
  const taxInputs = taxLines.map((t) => ({ mode: t.mode, value: parseNonNeg(t.value) }));
  const taxOk = isValidTaxLines(gross, taxInputs);
  const taxed = computeTax(gross, taxInputs);
  const net = taxOk ? taxed.net : 0;
  const taxAmount = taxOk ? taxed.taxAmount : 0;

  const savedBreakdown = wallet?.subcategoryBudgets;
  const {
    budgets: nextBudgets,
    subcategoryBudgets: nextBreakdown,
    amountRows,
    overCategoryIds,
  } = useMemo(() => {
    const allocations = Object.fromEntries(
      expenseCategories.map((category) => [
        category.id,
        Object.fromEntries(
          liveSubs(category).map((sub) => [
            sub.id,
            roundMoney(parseNonNeg(amtByCat[`${category.id}:${sub.id}`] ?? "")),
          ]),
        ),
      ]),
    );
    const ceilings: Record<string, number> = {};

    for (const category of expenseCategories) {
      const raw = ceilingByCat[category.id] ?? "";
      if (!raw.trim()) continue;
      ceilings[category.id] = roundMoney(parseNonNeg(raw));
    }

    return replaceBudgetAllocations(
      { budgets, subcategoryBudgets: savedBreakdown },
      allocations,
      ceilings,
    );
  }, [expenseCategories, amtByCat, ceilingByCat, budgets, savedBreakdown]);

  const allocAmtSum = roundMoney(amountRows.reduce((sum, row) => sum + row.amount, 0));
  const allocOk =
    expenseCategories.length > 0 &&
    allocAmtSum > 0 &&
    net > 0 &&
    isValidAllocationAmounts(
      amountRows.map((a) => a.amount),
      net,
    );
  const ceilingsOk = overCategoryIds.length === 0;
  const canApply = gross > 0 && taxOk && allocOk && ceilingsOk;

  /** Which presets currently have rows in the tax list. */
  const activeTaxPresetIds = useMemo(() => {
    const ids = new Set<string>();

    for (const row of taxLines) {
      if (row.presetId) ids.add(row.presetId);
    }

    return ids;
  }, [taxLines]);

  /** Update a tax line field by id; detaches the row from any preset. */
  const patchTax = (id: string, patch: Partial<TaxLine>) => {
    setTaxLines((rows) =>
      rows.map((r) => (r.id === id ? { ...r, ...patch, presetId: undefined } : r)),
    );
  };

  /** Append a new empty tax line (custom; does not clear preset toggles). */
  const addTax = () => {
    setTaxLines((rows) => [...rows, emptyTaxLine(rows.length)]);
  };

  /** Remove a tax line (keep at least one blank row when the list would empty). */
  const removeTax = (id: string) => {
    setTaxLines((rows) => {
      const next = rows.filter((r) => r.id !== id);

      return next.length ? next : [emptyTaxLine(0)];
    });
  };

  /**
   * Toggle a tax preset on (append its lines) or off (remove its lines).
   * Multiple presets can be active at once.
   */
  const toggleTaxPreset = (preset: TaxPreset) => {
    markDirty();

    if (activeTaxPresetIds.has(preset.id)) {
      setTaxLines((rows) => {
        const next = rows.filter((r) => r.presetId !== preset.id);

        return next.length ? next : [emptyTaxLine(0)];
      });

      return;
    }

    setTaxLines((rows) => {
      const withoutPlaceholder =
        rows.length === 1 && !rows[0]?.presetId && !rows[0]?.title.trim() && !rows[0]?.value.trim()
          ? []
          : rows;

      const added = preset.lines.map((line) => ({
        id: newTaxId(),
        title: line.title,
        mode: "pct" as const,
        value: String(line.pct),
        presetId: preset.id,
      }));

      return [...withoutPlaceholder, ...added];
    });
  };

  const openApply = () => {
    setApplyError("");
    setConfirmOpen(true);
  };

  /** Persist computed budgets after modal confirm; success shows only once saved. */
  const applyBudgets = async () => {
    if (!canApply || busy || applyingRef.current) return;
    applyingRef.current = true;
    setApplying(true);
    setApplyError("");

    try {
      await setBudgets(nextBudgets, nextBreakdown);
      setConfirmOpen(false);
      setApplied(true);
      toast(t("calc.applied"));
    } catch (e) {
      setApplyError(e instanceof Error ? e.message : t("calc.applyFailed"));
    } finally {
      applyingRef.current = false;
      setApplying(false);
    }
  };

  /** Clear the success state when the user edits the calculator. */
  const markDirty = () => {
    if (applied) setApplied(false);
  };

  const remainingAmt = net - allocAmtSum;
  const fillPct = net > 0 ? (allocAmtSum / net) * 100 : 0;
  const cur = getCurrency(currency);

  return (
    <div className="view">
      <div className="summary-grid sg-2" data-tour="tour-calculator-summary">
        <SummaryCard
          label={t("calc.taxTotal")}
          tone="spent"
          value={fmtMoney(taxAmount, { currency })}
        />
        <SummaryCard
          label={t("calc.net")}
          tone={taxOk ? "ok" : "danger"}
          value={fmtMoney(net, { currency })}
        />
      </div>

      <div className="calculator-setup-grid">
        <section className="panel" data-tour="tour-calculator-income">
          <div className="panel-head" data-animate="fade-up">
            <h2>{t("money.income")}</h2>
          </div>
          <label className="fld-label">{t("calc.gross")}</label>
          <div className="amount-field">
            <span className="amount-cur">{cur.symbol}</span>
            <input
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              placeholder="0.00"
              value={grossDraft}
              onChange={(e) => {
                markDirty();
                grossDirty.current = true;
                setGrossDraft(stripNegativeInput(e.target.value));
              }}
              onKeyDown={preventNegativeKeys}
              onWheel={preventWheelChange}
            />
          </div>
        </section>

        <section className="panel" data-tour="tour-calculator-tax">
          <div className="panel-head" data-animate="fade-up">
            <h2>{t("calc.deductions")}</h2>
          </div>
          <div className="calculator-presets" role="group" aria-label={t("calc.presets")}>
            {MY_TAX_PRESETS.map((preset) => {
              const pressed = activeTaxPresetIds.has(preset.id);

              return (
                <button
                  key={preset.id}
                  type="button"
                  className={"mini-btn calculator-preset-toggle" + (pressed ? " is-active" : "")}
                  title={preset.description}
                  aria-pressed={pressed}
                  onClick={() => toggleTaxPreset(preset)}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <div className="calculator-tax-list">
            {taxLines.map((line) => (
              <div key={line.id} className="calculator-tax-row" data-animate="fade-up">
                <div className="calculator-tax-title">
                  <label className="fld-label">{t("calc.title")}</label>
                  <input
                    className="text-in"
                    type="text"
                    value={line.title}
                    placeholder={t("calc.taxName")}
                    onChange={(e) => {
                      markDirty();
                      patchTax(line.id, { title: e.target.value });
                    }}
                  />
                </div>
                <div className="calculator-tax-value">
                  <label className="fld-label">
                    {line.mode === "pct" ? t("calc.percent") : t("calc.amount")}
                  </label>
                  <div className="calculator-field">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      placeholder="0"
                      value={line.value}
                      onChange={(e) => {
                        markDirty();
                        patchTax(line.id, { value: stripNegativeInput(e.target.value) });
                      }}
                      onKeyDown={preventNegativeKeys}
                      onWheel={preventWheelChange}
                    />
                    <span className="calculator-field-suffix">
                      {line.mode === "pct" ? "%" : cur.symbol}
                    </span>
                  </div>
                </div>
                <div className="calculator-tax-mode">
                  <label className="fld-label">{t("transaction.type")}</label>
                  <Segmented
                    label={t("calc.deductionType")}
                    options={[
                      { v: "pct", label: "%" },
                      { v: "fixed", label: cur.symbol },
                    ]}
                    value={line.mode}
                    onChange={(mode) => {
                      markDirty();
                      patchTax(line.id, { mode });
                    }}
                  />
                </div>
                <button
                  type="button"
                  className="icon-btn calculator-tax-remove"
                  aria-label={t("calc.removeLine")}
                  disabled={taxLines.length <= 1}
                  onClick={() => {
                    markDirty();
                    removeTax(line.id);
                  }}
                >
                  <Icon name="trash" size={16} />
                </button>
              </div>
            ))}
          </div>
          {!taxOk ? (
            <p className="calculator-warn" role="status">
              {!isValidTaxTotal([taxed.pctSum]) ? t("calc.pctOver") : t("calc.taxOver")}
            </p>
          ) : null}
          <div className="calculator-row-actions">
            <button
              type="button"
              className="ghost-btn sm"
              onClick={() => {
                markDirty();
                addTax();
              }}
            >
              {t("calc.addLine")}
            </button>
            <span className="calculator-meta">
              {t("calc.totalTax", {
                value:
                  [
                    taxed.pctSum > 0 ? formatPct(taxed.pctSum) : null,
                    taxed.fixedSum > 0 ? fmtMoney(taxed.fixedSum, { currency }) : null,
                  ]
                    .filter(Boolean)
                    .join(" + ") || formatPct(0),
                value2: taxOk && taxAmount > 0 ? ` = ${fmtMoney(taxAmount, { currency })}` : "",
              })}
            </span>
          </div>
        </section>
      </div>

      <section className="panel" data-tour="tour-calculator-allocate">
        <div className="panel-head" data-animate="fade-up">
          <h2>{t("calc.allocate")}</h2>
        </div>

        {!expenseCategories.length ? (
          <EmptyState title={t("calc.noCategories")} sub={t("calc.noCategoriesHint")} />
        ) : (
          <>
            <div
              className={
                "calculator-alloc-progress" +
                (allocOk
                  ? " calculator-alloc-progress--ok"
                  : remainingAmt < 0
                    ? " calculator-alloc-progress--over"
                    : " calculator-alloc-progress--under")
              }
              role="status"
              aria-label={t("calc.allocatedOf", {
                allocAmtSum: fmtMoney(allocAmtSum, { currency }),
                net: fmtMoney(net, { currency }),
              })}
            >
              <div className="calculator-alloc-progress-head">
                <span>{t("calc.allocation")}</span>
                <span className="num">
                  {fmtMoney(allocAmtSum, { currency })}
                  {allocOk
                    ? t("calc.ready")
                    : t(remainingAmt > 0 ? "calc.left" : "calc.over", {
                        amount: fmtMoney(Math.abs(remainingAmt), { currency }),
                      })}
                </span>
              </div>
              <div className="calculator-alloc-track" aria-hidden="true">
                <div
                  className="calculator-alloc-fill"
                  style={{ width: `${Math.min(Math.max(fillPct, 0), 100)}%` }}
                />
              </div>
            </div>

            <div className="calculator-alloc-list">
              {expenseCategories.map((c) => {
                const amount = amountRows.find((row) => row.id === c.id)?.amount ?? 0;
                return (
                  <div
                    key={c.id}
                    className="calculator-alloc-row calculator-category-breakdown"
                    data-animate="fade-up"
                  >
                    <div className="calculator-alloc-name">
                      <CatGlyph glyph={c.glyph} id={c.id} />
                      <span>{categoryName(c)}</span>
                    </div>
                    <div className="calculator-alloc-summary">
                      <strong className="num">{fmtMoney(amount, { currency })}</strong>
                      <ReadableValue className="calculator-alloc-amt num">
                        {formatPct(net > 0 ? (amount / net) * 100 : 0)}
                      </ReadableValue>
                    </div>
                    <div className="calculator-alloc-controls">
                      <span>{t("calc.categoryBudget")}</span>
                      <div className="calculator-field calculator-amt-field">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          inputMode="decimal"
                          placeholder={t("calc.subTotal")}
                          value={ceilingByCat[c.id] ?? ""}
                          onChange={(e) => {
                            markDirty();
                            setCeilingByCat((prev) => ({
                              ...prev,
                              [c.id]: stripNegativeInput(e.target.value),
                            }));
                          }}
                          onKeyDown={preventNegativeKeys}
                          onWheel={preventWheelChange}
                          aria-label={t("calc.categoryBudgetOf", { name: c.name })}
                        />
                        <span className="calculator-field-suffix">{cur.symbol}</span>
                      </div>
                    </div>
                    {overCategoryIds.includes(c.id) ? (
                      <p className="calculator-warn" role="status">
                        {t("calc.belowSubs")}
                      </p>
                    ) : null}
                    {liveSubs(c).map((sub) => (
                      <label className="calculator-sub-allocation" key={sub.id}>
                        <span>{subcategoryName(sub)}</span>
                        <div className="calculator-field calculator-amt-field">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            inputMode="decimal"
                            placeholder="0.00"
                            value={amtByCat[`${c.id}:${sub.id}`] ?? ""}
                            onChange={(e) => {
                              markDirty();
                              setAmtByCat((prev) => ({
                                ...prev,
                                [`${c.id}:${sub.id}`]: stripNegativeInput(e.target.value),
                              }));
                            }}
                            onKeyDown={preventNegativeKeys}
                            onWheel={preventWheelChange}
                            aria-label={t("calc.subAmountOf", { name: c.name, name2: sub.name })}
                          />
                          <span className="calculator-field-suffix">{cur.symbol}</span>
                        </div>
                      </label>
                    ))}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      <div className="calculator-apply" data-tour="tour-calculator-apply">
        {overCategoryIds.length > 0 ? (
          <p className="calculator-warn" role="status">
            {t("calc.someBelow")}
          </p>
        ) : null}
        <button
          type="button"
          className={"primary-btn" + (applied ? " calculator-apply-success" : "")}
          disabled={!canApply || applied}
          onClick={openApply}
        >
          {applied ? t("calc.applySuccess") : t("calc.apply")}
        </button>
      </div>

      {confirmOpen
        ? createPortal(
            <div
              ref={scrimRef}
              className="modal-scrim center"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) dismiss();
              }}
            >
              <div
                ref={panelRef}
                className="modal sm"
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
              >
                <div className="modal-head">
                  <h3 id={titleId}>{t("calc.applyTitle")}</h3>
                  <button
                    className="icon-btn"
                    type="button"
                    onClick={dismiss}
                    disabled={busy}
                    aria-label={t("action.close")}
                  >
                    <Icon name="close" size={18} />
                  </button>
                </div>
                <div className="modal-body modal-scroll">
                  <p className="calculator-confirm-lead">
                    {rich(t("calc.applyLead", { wallet: wallet?.name ?? "" }), {
                      strong: (name) => <strong>{name}</strong>,
                    })}
                  </p>
                  <p className="calculator-confirm-lead">
                    <strong>
                      {t("calc.totalBudget", { allocAmtSum: fmtMoney(allocAmtSum, { currency }) })}
                    </strong>
                  </p>
                  <ul className="calculator-confirm-list">
                    {expenseCategories.map((c) => {
                      const before = budgets[c.id] ?? 0;
                      const after = nextBudgets[c.id] ?? 0;
                      const beforeBreakdown = savedBreakdown?.[c.id];
                      const afterBreakdown = nextBreakdown[c.id];
                      const clearing =
                        after === 0 &&
                        (before > 0 ||
                          Object.values(beforeBreakdown ?? {}).some((amount) => amount > 0));
                      const subs = (categoryIndex.catById[c.id]?.subs ?? c.subs).filter(
                        (sub) =>
                          (beforeBreakdown?.[sub.id] ?? 0) > 0 ||
                          (afterBreakdown?.[sub.id] ?? 0) > 0,
                      );
                      const afterSubTotal = roundMoney(
                        Object.values(afterBreakdown ?? {}).reduce((sum, value) => sum + value, 0),
                      );
                      const unallocated = roundMoney(after - afterSubTotal);

                      return (
                        <li key={c.id}>
                          <div className="calculator-confirm-row">
                            <span className="calculator-confirm-name">
                              <CatGlyph glyph={c.glyph} id={c.id} />
                              <span>{categoryName(c)}</span>
                            </span>
                            <span className="num calculator-confirm-amt">
                              {before !== after ? `${fmtMoney(before, { currency })} → ` : ""}
                              {fmtMoney(after, { currency })}
                              {clearing ? (
                                <small className="allocation-confirm-subs">
                                  {t("calc.willClear")}
                                </small>
                              ) : unallocated > 0 ? (
                                <small className="allocation-confirm-subs">
                                  {t("budget.unallocated", {
                                    budget: fmtMoney(unallocated, { currency }),
                                  })}
                                </small>
                              ) : null}
                            </span>
                          </div>
                          {subs.length > 0 ? (
                            <ul className="allocation-confirm-subs">
                              {subs.map((sub) => (
                                <li key={sub.id}>
                                  {subcategoryName(sub)}:{" "}
                                  {fmtMoney(beforeBreakdown?.[sub.id] ?? 0, { currency })} →{" "}
                                  {fmtMoney(afterBreakdown?.[sub.id] ?? 0, { currency })}
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                  {applyError ? (
                    <p className="auth-error auth-error--gap" role="alert">
                      {applyError}
                    </p>
                  ) : null}
                </div>
                <div className="modal-foot">
                  <span />
                  <div className="mf-right">
                    <button type="button" className="ghost-btn" disabled={busy} onClick={dismiss}>
                      {t("action.cancel")}
                    </button>
                    <button
                      type="button"
                      className="primary-btn"
                      disabled={busy}
                      onClick={() => void applyBudgets()}
                    >
                      {applying ? t("calc.applying") : t("calc.confirmApply")}
                    </button>
                  </div>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

/** Format a percentage for status text (trim trailing zeros). */
function formatPct(n: number): string {
  if (!Number.isFinite(n)) return "0%";

  const rounded = Math.round(n * 100) / 100;

  return `${rounded}%`;
}

/** Keep a draft map keyed to the given category ids. */
function alignDraftMap(prev: Record<string, string>, ids: string[]): Record<string, string> {
  const next: Record<string, string> = {};

  for (const id of ids) {
    next[id] = prev[id] ?? "";
  }

  return next;
}
