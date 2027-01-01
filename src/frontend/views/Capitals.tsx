import { errorText } from "@/frontend/lib/error-text";
import { AmountCalculator, isCalculatorFocus } from "@/frontend/components/AmountCalculator";
import { useT } from "@/frontend/lib/hooks/useT";
import { formatLocale } from "@/lib/i18n";
import { ReadableValue } from "@/frontend/components/ReadableValue";
import { DatePicker } from "@/frontend/components/DateTimePicker";
import { useSearchReveal, focusSearchRecord } from "@/frontend/lib/search/reveal";
import { ConfirmDialog, EmptyState, Icon, IconButton } from "@/frontend/components/ui";
import { isPlainNumber } from "@/frontend/lib/arithmetic";
import { openConfirm, toast } from "@/frontend/lib/feedback";
import {
  newCapitalItem,
  planBudgetProgress,
  planIsOverbudget,
  planMoney,
  planMonthlyPlan,
  planSavedTotal,
} from "@/frontend/lib/capitals";
import { CAPITAL_TEMPLATES, type CapitalTemplate } from "@/frontend/lib/capitalTemplates";
import { fmtMoney, fmtNumber } from "@/frontend/lib/data";
import { useModalMotion } from "@/frontend/lib/animate";
import type {
  CapitalItem,
  CapitalPlan,
  CapitalTemplateId,
  CategoryIndex,
  Expense,
} from "@/frontend/lib/types";
import { TODO_ICON_OPTIONS } from "@/lib/glyphs";
import { Fragment, forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { createPortal } from "react-dom";

/*
 * Capitals — future financial planner
 * ────────────────────────────────────
 * Standalone checklists for big life expenses (marriage, trips, loans, or
 * fully custom plans). Each plan carries a total budget (or falls back to the
 * sum of its item estimates) and an optional target date; monthly save is what
 * was still to set aside at the start of the month — the unpaid budget less the
 * plan's pot — divided by the months left, with a "left this month" sub-line
 * that shrinks as deposits land. Savings deposits can optionally be assigned to a
 * plan (otherwise Piggies), and paying an item draws that pot down.
 * Overbudget plans show Overpaid. Line items can optionally be "logged" into
 * the real ledger when paid.
 */

type CapitalsProps = {
  capitalPlans: CapitalPlan[];
  savingsTxns: Expense[];
  categoryIndex: CategoryIndex;
  currency: string;
  onSavePlan: (data: Partial<CapitalPlan> & { id?: string }) => Promise<CapitalPlan>;
  onDeletePlan: (id: string) => Promise<unknown>;
  onLogItem: (plan: CapitalPlan, item: CapitalItem) => void;
};

/** Imperative handle so the shell's quick-add FAB can trigger New Plan. */
export type CapitalsHandle = { openAdd: () => void };

type EditorMode = { type: "add-plan" } | { type: "edit-plan"; planId: string };

const ICONS = TODO_ICON_OPTIONS;

/** A money field's text as a non-negative number, or null when blank or not a plain number. */
function parseAmount(text: string): number | null {
  const t = text.trim();
  if (!t || !isPlainNumber(t)) return null;
  const n = Number(t);

  return Number.isFinite(n) ? n : null;
}

/**
 * Add / edit modal for a plan. Draft state lives here so the unsaved-changes
 * baseline is taken when the modal opens; `onSave` persists and closes it, and
 * rejects with the reason a save failed.
 */
function PlanEditor({
  mode,
  plans,
  onSave,
  onClose,
}: {
  mode: EditorMode;
  plans: CapitalPlan[];
  onSave: (data: Partial<CapitalPlan> & { id?: string }, message: string) => Promise<void>;
  onClose: () => void;
}) {
  const t = useT();
  const plan = mode.type === "edit-plan" ? plans.find((p) => p.id === mode.planId) : undefined;
  const [templateId, setTemplateId] = useState<CapitalTemplateId>("custom");
  const [name, setName] = useState(plan?.name ?? "");
  const [glyph, setGlyph] = useState(plan?.glyph ?? "🎯");
  const [targetDate, setTargetDate] = useState(plan?.targetDate ?? "");
  const [initialBudget, setInitialBudget] = useState(
    plan?.initialBudget != null && plan.initialBudget > 0 ? String(plan.initialBudget) : "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  /* `saving` state alone can't stop two clicks in the same task from both
     saving — a ref flips synchronously, so the second call always sees it. */
  const savingRef = useRef(false);
  const fields = JSON.stringify([templateId, name, glyph, targetDate, initialBudget]);
  const [baseline] = useState(fields);
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLFormElement>(null);
  const { dismiss } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    onDismiss: saving ? false : onClose,
    dirty: fields !== baseline,
  });

  const editing = mode.type === "edit-plan";
  /* The budget is optional: blank means none (0), but text must be a number. */
  const budget = initialBudget.trim() ? parseAmount(initialBudget) : 0;
  const valid = !!name.trim() && budget !== null;

  const pickTemplate = (template: CapitalTemplate | null) => {
    if (!template) {
      setTemplateId("custom");
      setGlyph("🎯");
      return;
    }
    setTemplateId(template.id);
    setGlyph(template.glyph);
    if (!name) setName(template.name);
  };

  const save = async () => {
    if (!valid || budget === null || saving || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      if (mode.type === "add-plan") {
        const items: CapitalItem[] = [];
        if (templateId !== "custom") {
          const template = CAPITAL_TEMPLATES.find((t) => t.id === templateId);
          for (const itemName of template?.items ?? []) items.push(newCapitalItem(itemName, items));
        }
        await onSave(
          {
            name: name.trim(),
            glyph,
            templateId,
            targetDate: targetDate || undefined,
            initialBudget: budget,
            createdAt: new Date().toISOString(),
            items,
          },
          t("plan.added"),
        );
      } else {
        await onSave(
          {
            id: mode.planId,
            name: name.trim(),
            glyph,
            targetDate: targetDate || undefined,
            initialBudget: budget,
          },
          t("plan.updated"),
        );
      }
    } catch (e) {
      setError(errorText(e, t("plan.saveFailed")));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return createPortal(
    <div
      ref={scrimRef}
      className="modal-scrim center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <form
        ref={panelRef}
        className="modal sm"
        role="dialog"
        aria-modal="true"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="modal-head">
          <h3>{editing ? t("plan.edit") : t("plan.new")}</h3>
          <button
            className="icon-btn"
            type="button"
            onClick={dismiss}
            aria-label={t("action.close")}
            disabled={saving}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="modal-body modal-scroll">
          <div className="dm-sec">
            {mode.type === "add-plan" ? (
              <>
                <label className="fld-label">{t("plan.template")}</label>
                <div className="capital-template-row">
                  <button
                    type="button"
                    className={"fchip" + (templateId === "custom" ? " active" : "")}
                    onClick={() => pickTemplate(null)}
                  >
                    {t("plan.custom")}
                  </button>
                  {CAPITAL_TEMPLATES.map((template) => (
                    <button
                      key={template.id}
                      type="button"
                      className={"fchip" + (templateId === template.id ? " active" : "")}
                      onClick={() => pickTemplate(template)}
                    >
                      {template.glyph} {template.name}
                    </button>
                  ))}
                </div>
              </>
            ) : null}

            <label className="fld-label" htmlFor="capital-plan-name">
              {t("plan.name")}
            </label>
            <input
              id="capital-plan-name"
              className="text-in wallet-field"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("plan.nameHint")}
            />

            <label className="fld-label">{t("plan.targetDate")}</label>
            <DatePicker value={targetDate} onChange={setTargetDate} className="wallet-field" />

            <label className="fld-label" htmlFor="capital-plan-budget">
              {t("plan.budget")}
            </label>
            <span className="field-affix wallet-field">
              <input
                id="capital-plan-budget"
                className="text-in"
                type="text"
                inputMode="decimal"
                value={initialBudget}
                onChange={(e) => setInitialBudget(e.target.value)}
                placeholder="0"
                aria-invalid={budget === null || undefined}
              />
              <AmountCalculator value={initialBudget} onUse={setInitialBudget} />
            </span>
            {budget === null ? <p className="fld-error">{t("form.numberInvalid")}</p> : null}

            <label className="fld-label">{t("form.icon")}</label>
            <div className="cat-glyph-row">
              {ICONS.map((g) => (
                <button
                  key={g}
                  type="button"
                  className={"cat-glyph-btn" + (glyph === g ? " active" : "")}
                  onClick={() => setGlyph(g)}
                >
                  {g}
                </button>
              ))}
            </div>

            {error ? (
              <p className="auth-error auth-error--gap" role="alert">
                {error}
              </p>
            ) : null}
          </div>
        </div>
        <div className="modal-foot">
          <span />
          <div className="mf-right">
            <IconButton
              icon="close"
              label={t("action.cancel")}
              onClick={dismiss}
              disabled={saving}
            />
            <button className="primary-btn" type="submit" disabled={saving || !valid}>
              {saving ? t("state.saving") : editing ? t("action.saveChanges") : t("plan.add")}
            </button>
          </div>
        </div>
      </form>
    </div>,
    document.body,
  );
}

/** "14 Mar 2027": a plan's target date can be years out, so include the year. */
function dueDateLabel(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleString(formatLocale(), {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export const Capitals = forwardRef<CapitalsHandle, CapitalsProps>(function Capitals(
  { capitalPlans, savingsTxns, categoryIndex, currency, onSavePlan, onDeletePlan, onLogItem },
  ref,
) {
  const t = useT();
  const [plans, setPlans] = useState(capitalPlans);
  const [editor, setEditor] = useState<EditorMode | null>(null);
  /* Disables plan delete buttons while any plan save is in flight; each action
     reports its own progress, so this carries no label. */
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /* `busy` state can't stop two clicks landing in the same task (a
     touch-synthesized click racing the real one) from both calling
     persistPlan before either's setBusy(true) commits — a ref flips
     synchronously, so the second call always sees it. */
  const persistingRef = useRef(false);
  const [itemDraftFor, setItemDraftFor] = useState<string | null>(null);
  const [itemName, setItemName] = useState("");
  const [itemCost, setItemCost] = useState("");
  const [itemError, setItemError] = useState("");
  const [addingItem, setAddingItem] = useState(false);
  const [editingCost, setEditingCost] = useState<string | null>(null);
  const [costDraft, setCostDraft] = useState("");
  const [costError, setCostError] = useState("");
  const [itemBusy, setItemBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<
    { type: "plan"; id: string } | { type: "item"; planId: string; itemId: string } | null
  >(null);

  useEffect(() => {
    setPlans(capitalPlans);
  }, [capitalPlans]);

  const money = (n: number) => fmtMoney(n, { currency });

  /**
   * Save a plan. Resolves with the saved plan (undefined when another save is
   * already running) and rejects on failure, so each caller shows the reason
   * where the user is looking.
   */
  const persistPlan = async (data: Partial<CapitalPlan> & { id?: string }) => {
    if (persistingRef.current) return undefined;
    persistingRef.current = true;
    setBusy(true);
    try {
      const saved = await onSavePlan(data);
      setPlans((prev) =>
        data.id ? prev.map((p) => (p.id === saved.id ? saved : p)) : [...prev, saved],
      );

      return saved;
    } finally {
      persistingRef.current = false;
      setBusy(false);
    }
  };

  const openAddPlan = () => {
    setEditor({ type: "add-plan" });
    setError("");
  };

  useImperativeHandle(ref, () => ({ openAdd: openAddPlan }));

  useSearchReveal(["capital"], (target) => {
    const plan = plans.find((row) => row.id === (target.parentId ?? target.id));
    if (!plan) return false;
    if (target.parentId) {
      if (!plan.items.some((item) => item.id === target.id)) return false;
      focusSearchRecord(`capital-item:${target.id}`);
    } else openEditPlan(plan);
    return true;
  });

  const openEditPlan = (plan: CapitalPlan) => {
    setEditor({ type: "edit-plan", planId: plan.id });
    setError("");
  };

  /** Save from the plan editor: close it and confirm with a toast. */
  const saveEditor = async (data: Partial<CapitalPlan> & { id?: string }, message: string) => {
    if (!(await persistPlan(data))) return;
    setEditor(null);
    toast(message);
  };

  /** Rejects on failure so the confirm dialog shows why. */
  const removePlan = async (planId: string) => {
    await onDeletePlan(planId);
    setPlans((prev) => prev.filter((p) => p.id !== planId));
    toast(t("plan.deleted"));
  };

  /** Open the inline "add item" draft row for a plan. */
  const openAddItem = (planId: string) => {
    if (itemBusy) return;
    setItemDraftFor(planId);
    setItemName("");
    setItemCost("");
    setItemError("");
  };

  /** Commit the draft item to a plan and persist. The draft stays open on failure. */
  const submitAddItem = async (plan: CapitalPlan) => {
    if (itemBusy) return;
    if (!itemName.trim()) return;
    /* Blank means 0, but text must be a number. */
    const cost = itemCost.trim() ? parseAmount(itemCost) : 0;
    if (cost === null) {
      setItemError(t("form.amountInvalid"));
      return;
    }
    const item = newCapitalItem(itemName.trim(), plan.items);
    item.estimatedCost = cost;
    setItemError("");
    setItemBusy(true);
    setAddingItem(true);
    try {
      if (await persistPlan({ id: plan.id, items: [...plan.items, item] })) setItemDraftFor(null);
    } catch (err) {
      setItemError(errorText(err, t("plan.itemAddFailed")));
    } finally {
      setItemBusy(false);
      setAddingItem(false);
    }
  };

  /** Remove an item from a plan and persist. Rejects on failure so the confirm dialog shows why. */
  const removeItem = async (plan: CapitalPlan, itemId: string) => {
    if (itemBusy) throw new Error(t("form.stillSaving"));
    setItemBusy(true);
    try {
      const saved = await persistPlan({
        id: plan.id,
        items: plan.items.filter((i) => i.id !== itemId),
      });
      if (saved) toast(t("plan.itemDeleted"));
    } finally {
      setItemBusy(false);
    }
  };

  /**
   * Flip an item's paid state and persist. Un-ticking also drops `actualCost`
   * and the logged-expense link, which described a payment that is no longer
   * being claimed — left behind, they would keep the item tied to a ledger row
   * it no longer represents.
   */
  const applyPaidToggle = async (plan: CapitalPlan, item: CapitalItem) => {
    if (itemBusy) throw new Error(t("form.stillSaving"));
    setItemBusy(true);
    try {
      const items = plan.items.map((i) => {
        if (i.id !== item.id) return i;
        if (!i.paid) return { ...i, paid: true };
        const { actualCost: _cost, loggedExpenseId: _link, ...rest } = i;

        return { ...rest, paid: false };
      });
      await persistPlan({ id: plan.id, items });
    } finally {
      setItemBusy(false);
    }
  };

  /** Mark paid right away; un-marking an item with a logged cost or payment asks first. */
  const togglePaid = async (plan: CapitalPlan, item: CapitalItem) => {
    if (itemBusy) return;
    if (item.paid && (item.actualCost !== undefined || item.loggedExpenseId)) {
      openConfirm({
        title: t("plan.markUnpaid"),
        message: t("plan.markUnpaidNote"),
        confirmLabel: t("plan.markUnpaid"),
        pendingLabel: t("state.updating"),
        danger: true,
        onConfirm: () => applyPaidToggle(plan, item),
      });
      return;
    }
    setError("");
    try {
      await applyPaidToggle(plan, item);
    } catch (err) {
      setError(errorText(err, t("plan.itemUpdateFailed")));
    }
  };

  /** Open the inline cost editor for an item. */
  const startEditCost = (item: CapitalItem) => {
    setEditingCost(item.id);
    setCostDraft(String(item.estimatedCost));
    setCostError("");
  };

  /** Leave the inline cost editor without saving. */
  const cancelEditCost = () => {
    setEditingCost(null);
    setCostError("");
  };

  /** Commit the edited cost for an item and persist. Invalid text keeps the editor open. */
  const commitCost = async (plan: CapitalPlan, item: CapitalItem) => {
    if (itemBusy || editingCost !== item.id) return;

    const value = parseAmount(costDraft);
    if (value === null) {
      setCostError(t("form.amountInvalid"));
      return;
    }
    cancelEditCost();
    if (value === item.estimatedCost) return;

    const items = plan.items.map((i) => (i.id === item.id ? { ...i, estimatedCost: value } : i));
    setError("");
    setItemBusy(true);
    try {
      await persistPlan({ id: plan.id, items });
    } catch (err) {
      setError(errorText(err, t("plan.costSaveFailed")));
    } finally {
      setItemBusy(false);
    }
  };

  if (!plans.length && !editor) {
    return (
      <div className="view">
        <EmptyState title={t("plan.empty")} sub={t("plan.emptyHint")} />
      </div>
    );
  }

  return (
    <div className="view">
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="capital-grid" data-tour="tour-capitals-grid">
        {plans.map((plan) => {
          const m = planMoney(plan, savingsTxns, categoryIndex);
          const progress = planBudgetProgress(plan);
          const overbudget = planIsOverbudget(plan);
          const monthly = planMonthlyPlan(plan, new Date(), savingsTxns, categoryIndex);
          /* Three segments so the grey one is what is genuinely left to fund, not
             budget − paid: money already in the pot covers part of that. */
          const segments =
            m.budget > 0
              ? [
                  {
                    id: "paid",
                    label: t("plan.paid"),
                    value: Math.min(m.paid, m.budget),
                    color: overbudget ? "var(--danger)" : "var(--saved)",
                  },
                  {
                    id: "unspent",
                    label: t("plan.unspent"),
                    value: Math.min(m.unspent, m.outstanding),
                    color: "color-mix(in srgb, var(--saved) 45%, var(--bg))",
                  },
                  {
                    id: "remain",
                    label: t("money.remaining"),
                    value: m.remainingNeed,
                    color: "var(--hair)",
                  },
                ]
              : [];
          const segTotal = segments.reduce((s, x) => s + x.value, 0);
          const tag = [
            plan.targetDate ? t("piggy.due", { deadline: dueDateLabel(plan.targetDate) }) : null,
            progress !== null ? t("plan.paidShare", { progress: fmtNumber(progress * 100) }) : null,
          ]
            .filter(Boolean)
            .join(" · ");
          const saveValue = overbudget
            ? t("plan.overpaid")
            : monthly && m.remainingNeed > 0
              ? money(monthly.perMonth)
              : "—";
          const saveSub = overbudget
            ? t("plan.overBy", { paid: money(m.paid - m.budget) })
            : monthly
              ? m.remainingNeed === 0
                ? t("plan.funded")
                : monthly.leftThisMonth > 0
                  ? t("plan.leftThisMonth", { leftThisMonth: money(monthly.leftThisMonth) })
                  : t("plan.covered")
              : m.budget <= 0
                ? t("plan.addBudget")
                : plan.targetDate
                  ? t("plan.datePassed")
                  : t("plan.setDate");

          return (
            <div key={plan.id} className="capital-card" data-animate="fade-up">
              <div className="capital-card-head">
                <span className="capital-card-glyph">{plan.glyph}</span>
                <div className="capital-card-title">
                  <h3>{plan.name}</h3>
                  {tag ? <span className="capital-tag">{tag}</span> : null}
                </div>
                <div className="capital-card-actions">
                  <button
                    type="button"
                    onClick={() => openEditPlan(plan)}
                    aria-label={t("plan.edit")}
                  >
                    <Icon name="edit" size={15} />
                  </button>
                  <button
                    type="button"
                    className="danger"
                    disabled={busy}
                    onClick={() => setConfirmDelete({ type: "plan", id: plan.id })}
                    aria-label={t("plan.delete")}
                    title={t("plan.delete")}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              </div>

              <div className="cap-stats">
                {[
                  { label: t("plan.total"), value: m.budget },
                  { label: t("plan.setAside"), value: m.saved },
                  { label: t("plan.paid"), value: m.paid },
                  { label: t("plan.unspent"), value: m.unspent },
                ].map((s) => (
                  <div key={s.label} className="cap-stat">
                    <span className="cap-stat-label">{s.label}</span>
                    <ReadableValue as="span" className="cap-stat-value">
                      {money(s.value)}
                    </ReadableValue>
                  </div>
                ))}
              </div>

              <div className="cap-progress">
                <div
                  className="cap-bar"
                  role="img"
                  aria-label={segments
                    .map((x) => `${x.label} ${money(x.value)}`)
                    .join(t("common.listSeparator"))}
                >
                  {segTotal > 0
                    ? segments.map((x) =>
                        x.value > 0 ? (
                          <span
                            key={x.id}
                            className="cap-bar-seg"
                            style={{ width: `${(x.value / segTotal) * 100}%`, background: x.color }}
                          />
                        ) : null,
                      )
                    : null}
                </div>
                {segTotal > 0 ? (
                  <div className="cap-legend" aria-hidden="true">
                    {segments.map((x) => (
                      <span key={x.id} className="cap-legend-item">
                        <i style={{ background: x.color }} />
                        {x.label}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className={"cap-band" + (overbudget ? " is-over" : "")}>
                <div className="cap-band-cell">
                  <span className="cap-band-label">{t("plan.savePerMonth")}</span>
                  <ReadableValue as="span" className="cap-band-value">
                    {saveValue}
                  </ReadableValue>
                  <span className="cap-band-sub">{saveSub}</span>
                </div>
                <div className="cap-band-cell">
                  <span className="cap-band-label">{t("plan.toGo")}</span>
                  <ReadableValue as="span" className="cap-band-value">
                    {money(m.remainingNeed)}
                  </ReadableValue>
                  <span className="cap-band-sub">
                    {m.budget > 0
                      ? t("plan.ofBudget", { budget: money(m.budget) })
                      : t("budget.notSet")}
                  </span>
                </div>
              </div>

              <div className="capital-item-list">
                {plan.items.length ? (
                  [...plan.items]
                    .sort((a, b) => Number(a.paid) - Number(b.paid))
                    .map((item) => (
                      <Fragment key={item.id}>
                        <div
                          data-search-id={`capital-item:${item.id}`}
                          className={"capital-item-row" + (item.paid ? " capital-item-paid" : "")}
                        >
                          <button
                            type="button"
                            className={"todo-check" + (item.paid ? " checked" : "")}
                            disabled={itemBusy}
                            onClick={() => void togglePaid(plan, item)}
                            aria-label={item.paid ? t("plan.markUnpaid") : t("plan.markPaid")}
                          >
                            {item.paid ? <Icon name="check" size={12} /> : null}
                          </button>
                          <span className="capital-item-name">{item.name}</span>
                          {editingCost === item.id ? (
                            <span className="field-affix capital-item-cost-edit">
                              <input
                                autoFocus
                                className="capital-item-cost-in"
                                type="text"
                                inputMode="decimal"
                                value={costDraft}
                                aria-label={t("plan.costOf", { name: item.name })}
                                aria-invalid={!!costError || undefined}
                                onChange={(e) => {
                                  setCostDraft(e.target.value);
                                  setCostError("");
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") void commitCost(plan, item);
                                  if (e.key === "Escape") cancelEditCost();
                                }}
                                onBlur={(e) => {
                                  if (!isCalculatorFocus(e)) void commitCost(plan, item);
                                }}
                              />
                              <AmountCalculator
                                value={costDraft}
                                onUse={(value) => {
                                  setCostDraft(value);
                                  setCostError("");
                                }}
                                onLeave={() => void commitCost(plan, item)}
                              />
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="capital-item-cost"
                              onClick={() => startEditCost(item)}
                            >
                              {money(
                                item.paid
                                  ? (item.actualCost ?? item.estimatedCost)
                                  : item.estimatedCost,
                              )}
                            </button>
                          )}
                          {!item.paid ? (
                            <button
                              type="button"
                              className="ghost-btn sm"
                              onClick={() => onLogItem(plan, item)}
                            >
                              {t("plan.log")}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="capital-item-remove"
                            disabled={itemBusy}
                            onClick={() =>
                              setConfirmDelete({ type: "item", planId: plan.id, itemId: item.id })
                            }
                            aria-label={t("plan.removeItem")}
                          >
                            <Icon name="close" size={13} />
                          </button>
                        </div>
                        {editingCost === item.id && costError ? (
                          <p className="fld-error" role="alert">
                            {costError}
                          </p>
                        ) : null}
                      </Fragment>
                    ))
                ) : (
                  <p className="panel-sub">{t("plan.noItems")}</p>
                )}
              </div>

              {itemDraftFor === plan.id ? (
                <>
                  <div className="todo-add-row">
                    <input
                      className="text-in"
                      autoFocus
                      value={itemName}
                      aria-label={t("plan.itemName")}
                      onChange={(e) => setItemName(e.target.value)}
                      placeholder={t("plan.itemNameHint")}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void submitAddItem(plan);
                        if (e.key === "Escape") setItemDraftFor(null);
                      }}
                    />
                    <span className="field-affix">
                      <input
                        className="text-in capital-item-cost-in"
                        type="text"
                        inputMode="decimal"
                        value={itemCost}
                        aria-label={t("plan.estimate")}
                        aria-invalid={!!itemError || undefined}
                        onChange={(e) => {
                          setItemCost(e.target.value);
                          setItemError("");
                        }}
                        placeholder="0"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void submitAddItem(plan);
                        }}
                      />
                      <AmountCalculator
                        value={itemCost}
                        onUse={(value) => {
                          setItemCost(value);
                          setItemError("");
                        }}
                      />
                    </span>
                    <IconButton
                      icon="plus"
                      label={addingItem ? t("state.adding") : t("action.add")}
                      busy={addingItem}
                      className="primary-btn"
                      disabled={itemBusy || !itemName.trim()}
                      onClick={() => void submitAddItem(plan)}
                    />
                  </div>
                  {itemError ? (
                    <p className="fld-error" role="alert">
                      {itemError}
                    </p>
                  ) : null}
                </>
              ) : (
                <button
                  type="button"
                  className="ghost-btn full capital-add-item-btn"
                  disabled={itemBusy}
                  onClick={() => openAddItem(plan.id)}
                >
                  <Icon name="plus" size={14} /> {t("plan.addItem")}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {editor ? (
        <PlanEditor
          key={JSON.stringify(editor)}
          mode={editor}
          plans={plans}
          onSave={saveEditor}
          onClose={() => setEditor(null)}
        />
      ) : null}

      {confirmDelete ? (
        <ConfirmDialog
          title={confirmDelete.type === "plan" ? t("plan.delete") : t("plan.removeItem")}
          message={
            confirmDelete.type === "plan"
              ? (() => {
                  const plan = plans.find((p) => p.id === confirmDelete.id);
                  if (!plan) return t("plan.deletePlain");
                  const assigned = savingsTxns.filter((e) => e.capitalPlanId === plan.id).length;
                  const saved = planSavedTotal(plan, savingsTxns, categoryIndex);
                  /* Deleting releases them back to their savings envelope, so
                     say where the money goes before it moves. */
                  const released = assigned
                    ? t("plan.released", { assigned, saved: money(saved) })
                    : "";
                  return t("plan.deleteConfirm", {
                    name: plan.name,
                    count: plan.items.length,
                    released,
                  });
                })()
              : (() => {
                  const plan = plans.find((p) => p.id === confirmDelete.planId);
                  const item = plan?.items.find((i) => i.id === confirmDelete.itemId);
                  return t("plan.removeConfirm", { name: item?.name ?? "" });
                })()
          }
          /* A plan with line items is the costly one to lose: make the user type its name. */
          requireText={
            confirmDelete.type === "plan"
              ? (() => {
                  const plan = plans.find((p) => p.id === confirmDelete.id);

                  return plan?.items.length ? plan.name : undefined;
                })()
              : undefined
          }
          onCancel={() => setConfirmDelete(null)}
          onConfirm={async () => {
            if (confirmDelete.type === "plan") await removePlan(confirmDelete.id);
            else {
              const plan = plans.find((p) => p.id === confirmDelete.planId);
              if (plan) await removeItem(plan, confirmDelete.itemId);
            }
            setConfirmDelete(null);
          }}
        />
      ) : null}
    </div>
  );
});
