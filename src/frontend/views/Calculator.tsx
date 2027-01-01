import { errorText } from "@/frontend/lib/error-text";
import { AmountCalculator } from "@/frontend/components/AmountCalculator";
import { rich } from "@/frontend/lib/hooks/useT";
import { useT } from "@/frontend/lib/hooks/useT";
import { t } from "@/lib/i18n";
import { categoryName, subcategoryName } from "@/frontend/lib/category-name";
import { liveSubs } from "@/frontend/lib/categories";
import { useModalMotion } from "@/frontend/lib/animate";
import { toast } from "@/frontend/lib/feedback";
import { CatGlyph, EmptyState, Icon, IconButton, Segmented } from "@/frontend/components/ui";
import {
  computeTax,
  isValidAllocationAmounts,
  isValidTaxLines,
  isValidTaxTotal,
  MY_TAX_PRESETS,
  replaceBudgetAllocations,
  type TaxPreset,
} from "@/frontend/lib/calculator";
import { fmtMoney, fmtNumber, getCurrency, roundMoney } from "@/frontend/lib/data";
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
 * Layout: one worksheet read top to bottom (gross, deductions, net, then
 * allocation) with every amount in the same right-hand column. The amount left
 * and Apply stay in view at the foot.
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

/** A right-aligned money or percentage input; money shows its symbol first. */
function AmountField({
  label,
  unit,
  value,
  onChange,
  placeholder = "0.00",
  className = "",
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const unitLabel = <span className="calculator-field-unit">{unit}</span>;

  return (
    <label className={`calculator-field ${className}`}>
      {unit === "%" ? null : unitLabel}
      <input
        type="number"
        min="0"
        step="0.01"
        inputMode="decimal"
        placeholder={placeholder}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(stripNegativeInput(e.target.value))}
        onKeyDown={preventNegativeKeys}
        onWheel={preventWheelChange}
      />
      {unit === "%" ? unitLabel : <AmountCalculator value={value} onUse={onChange} />}
    </label>
  );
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
      setApplyError(errorText(e, t("calc.applyFailed")));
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
      <section className="panel calculator-sheet">
        <div data-tour="tour-calculator-income">
          <div className="panel-head" data-animate="fade-up">
            <h2>{t("money.income")}</h2>
          </div>
          <div className="calculator-row calculator-row--gross">
            <span>{t("calc.gross")}</span>
            <AmountField
              label={t("calc.gross")}
              unit={cur.symbol}
              value={grossDraft}
              onChange={(value) => {
                markDirty();
                grossDirty.current = true;
                setGrossDraft(value);
              }}
            />
          </div>
        </div>

        <div className="calculator-deductions" data-tour="tour-calculator-tax">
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

          {taxLines.map((line, index) => (
            <div key={line.id} className="calculator-tax-row">
              <input
                className="text-in calculator-tax-title"
                type="text"
                value={line.title}
                placeholder={t("calc.taxName")}
                aria-label={t("calc.taxName")}
                onChange={(e) => {
                  markDirty();
                  patchTax(line.id, { title: e.target.value });
                }}
              />
              <div className="calculator-tax-mode">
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
              <AmountField
                className="calculator-tax-value"
                label={`${line.title}: ${line.mode === "pct" ? t("calc.percent") : t("calc.amount")}`}
                unit={line.mode === "pct" ? "%" : cur.symbol}
                placeholder="0"
                value={line.value}
                onChange={(value) => {
                  markDirty();
                  patchTax(line.id, { value });
                }}
              />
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
              <span className="num calculator-tax-amount">
                {fmtMoney(computeTax(gross, [taxInputs[index]!]).taxAmount, { currency })}
              </span>
            </div>
          ))}

          {!taxOk ? (
            <p className="calculator-warn" role="status">
              {!isValidTaxTotal([taxed.pctSum]) ? t("calc.pctOver") : t("calc.taxOver")}
            </p>
          ) : null}
          <button
            type="button"
            className="ghost-btn sm calculator-add"
            onClick={() => {
              markDirty();
              addTax();
            }}
          >
            <Icon name="plus" size={14} /> {t("calc.addLine")}
          </button>
        </div>

        <div data-tour="tour-calculator-summary">
          <div className="calculator-row">
            <span>
              {t("calc.totalTax", {
                value:
                  [
                    taxed.pctSum > 0 ? formatPct(taxed.pctSum) : null,
                    taxed.fixedSum > 0 ? fmtMoney(taxed.fixedSum, { currency }) : null,
                  ]
                    .filter(Boolean)
                    .join(" + ") || formatPct(0),
              })}
            </span>
            <span className="num">− {fmtMoney(taxAmount, { currency })}</span>
          </div>
          <div className={"calculator-row calculator-net" + (taxOk ? "" : " is-over")}>
            <strong>{t("calc.net")}</strong>
            <strong className="num">{fmtMoney(net, { currency })}</strong>
          </div>
        </div>
      </section>

      <section className="panel calculator-sheet" data-tour="tour-calculator-allocate">
        <div className="panel-head" data-animate="fade-up">
          <div>
            <h2>{t("calc.allocate")}</h2>
            <p className="panel-sub">{t("calc.allocateHint")}</p>
          </div>
        </div>

        {!expenseCategories.length ? (
          <EmptyState title={t("calc.noCategories")} sub={t("calc.noCategoriesHint")} />
        ) : (
          <>
            <div className="calculator-row calculator-columns" aria-hidden="true">
              <span>{t("category.one")}</span>
              <span>{t("calc.share")}</span>
              <span>{t("calc.budget")}</span>
            </div>
            {expenseCategories.map((c) => {
              const amount = amountRows.find((row) => row.id === c.id)?.amount ?? 0;
              const name = categoryName(c);

              return (
                <div key={c.id} className="calculator-group" role="group" aria-label={name}>
                  <div className="calculator-row calculator-category">
                    <span className="calculator-name">
                      <CatGlyph glyph={c.glyph} id={c.id} />
                      <span>{name}</span>
                    </span>
                    <span className="num calculator-share">
                      {formatPct(net > 0 ? (amount / net) * 100 : 0)}
                    </span>
                    <AmountField
                      label={t("calc.categoryBudgetOf", { name })}
                      unit={cur.symbol}
                      placeholder={amount.toFixed(2)}
                      value={ceilingByCat[c.id] ?? ""}
                      onChange={(value) => {
                        markDirty();
                        setCeilingByCat((prev) => ({ ...prev, [c.id]: value }));
                      }}
                    />
                  </div>
                  {overCategoryIds.includes(c.id) ? (
                    <p className="calculator-warn" role="status">
                      {t("calc.belowSubs")}
                    </p>
                  ) : null}
                  {liveSubs(c).map((sub) => (
                    <div className="calculator-row calculator-sub" key={sub.id}>
                      <span>{subcategoryName(sub)}</span>
                      <AmountField
                        label={t("calc.subAmountOf", { name, name2: subcategoryName(sub) })}
                        unit={cur.symbol}
                        value={amtByCat[`${c.id}:${sub.id}`] ?? ""}
                        onChange={(value) => {
                          markDirty();
                          setAmtByCat((prev) => ({ ...prev, [`${c.id}:${sub.id}`]: value }));
                        }}
                      />
                    </div>
                  ))}
                </div>
              );
            })}
          </>
        )}
      </section>

      <div className="calculator-foot" data-tour="tour-calculator-apply">
        {overCategoryIds.length > 0 ? (
          <p className="calculator-warn" role="status">
            {t("calc.someBelow")}
          </p>
        ) : null}
        <div
          className={
            "calculator-progress" + (allocOk ? " is-ok" : remainingAmt < 0 ? " is-over" : "")
          }
          role="status"
        >
          <strong className="num">
            {t(remainingAmt < 0 ? "calc.over" : "calc.left", {
              amount: fmtMoney(Math.abs(remainingAmt), { currency }),
            })}
          </strong>
          <span className="num">
            {t("calc.allocatedOf", {
              allocAmtSum: fmtMoney(allocAmtSum, { currency }),
              net: fmtMoney(net, { currency }),
            })}
          </span>
          <div className="calculator-track" aria-hidden="true">
            <div style={{ width: `${Math.min(Math.max(fillPct, 0), 100)}%` }} />
          </div>
        </div>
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
                    <IconButton
                      icon="close"
                      label={t("action.cancel")}
                      disabled={busy}
                      onClick={dismiss}
                    />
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

/** Format a percentage for status text. */
const formatPct = (n: number) => `${fmtNumber(Number.isFinite(n) ? n : 0)}%`;

/** Keep a draft map keyed to the given category ids. */
function alignDraftMap(prev: Record<string, string>, ids: string[]): Record<string, string> {
  const next: Record<string, string> = {};

  for (const id of ids) {
    next[id] = prev[id] ?? "";
  }

  return next;
}
