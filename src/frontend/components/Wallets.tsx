import { errorText } from "@/frontend/lib/error-text";
import { AmountCalculator } from "@/frontend/components/AmountCalculator";
import { useT } from "@/frontend/lib/hooks/useT";
import { evaluateExpression, isPlainNumber } from "@/frontend/lib/arithmetic";
import { useSearchReveal } from "@/frontend/lib/search/reveal";
import { touchScreen, useModalMotion } from "@/frontend/lib/animate";
import { fmtMoney, fmtNumber, getCurrency, roundMoney } from "@/frontend/lib/data";
import type { FinancialWallet } from "@/frontend/lib/types";
import { toast } from "@/frontend/lib/feedback";
import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CurrencyPicker } from "./CurrencyPicker";
import { FadeIn } from "@/frontend/components/FadeIn";
import { ConfirmDialog, Icon, IconButton, Segmented, WalletPicker } from "./ui";

/*
 * Wallets
 * ───────
 *   WalletSwitcher    — topbar dropdown to switch the active wallet
 *   WalletManageModal — list / add / edit / delete wallets
 */

type WalletSwitcherProps = {
  wallets: FinancialWallet[];
  activeId: string;
  onChange: (id: string) => void;
  onManage: () => void;
};

export function WalletSwitcher({ wallets, activeId, onChange, onManage }: WalletSwitcherProps) {
  return (
    <WalletPicker wallets={wallets} value={activeId} onChange={onChange} onManage={onManage} />
  );
}

type WalletManageModalProps = {
  wallets: FinancialWallet[];
  activeId: string;
  onSave: (
    data: Partial<FinancialWallet> & { id?: string; name?: string; currency?: string },
  ) => Promise<unknown>;
  onDelete: (id: string) => Promise<unknown>;
  onClose: () => void;
};

export function WalletManageModal({ wallets, onSave, onDelete, onClose }: WalletManageModalProps) {
  const t = useT();
  const [mode, setMode] = useState<"list" | "add" | "edit">("list");
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("MYR");
  const [fundingMode, setFundingMode] = useState<"monthly" | "starting">("monthly");
  const [income, setIncome] = useState("");
  const [startingBalance, setStartingBalance] = useState("");
  const incomeEvaluated = useMemo(() => evaluateExpression(income), [income]);
  const incomeIsExpression = incomeEvaluated !== null && !isPlainNumber(income);
  const startingBalanceEvaluated = useMemo(
    () => evaluateExpression(startingBalance),
    [startingBalance],
  );
  const startingBalanceIsExpression =
    startingBalanceEvaluated !== null && !isPlainNumber(startingBalance);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const busy = saving || deleting;
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  /* Dirty baseline for the add/edit form, re-taken whenever the form opens. */
  const [baseline, setBaseline] = useState("");
  const fields = JSON.stringify([name, currency, fundingMode, income, startingBalance]);
  /* `saving` state can't stop two clicks landing in the same task from both
     calling submit before either's setSaving(true) commits — a ref flips
     synchronously, so the second call always sees it. */
  const submittingRef = useRef(false);
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLFormElement>(null);
  const { dismiss } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    onDismiss: busy ? false : onClose,
    dirty: mode !== "list" && fields !== baseline,
  });

  const startAdd = () => {
    setMode("add");
    setEditId(null);
    setName("");
    setCurrency("MYR");
    setFundingMode("monthly");
    setIncome("0");
    setStartingBalance("0");
    setBaseline(JSON.stringify(["", "MYR", "monthly", "0", "0"]));
    setError("");
  };

  const startEdit = (w: FinancialWallet) => {
    setMode("edit");
    setEditId(w.id);
    setName(w.name);
    setCurrency(w.currency);
    setFundingMode(w.fundingMode);
    setIncome(String(w.income));
    setStartingBalance(String(w.startingBalance));
    setBaseline(
      JSON.stringify([
        w.name,
        w.currency,
        w.fundingMode,
        String(w.income),
        String(w.startingBalance),
      ]),
    );
    setError("");
  };

  useSearchReveal(["wallet"], (target) => {
    const wallet = wallets.find((row) => row.id === target.id);
    if (!wallet) return false;
    startEdit(wallet);
    return true;
  });

  const backToList = () => {
    setMode("list");
    setError("");
  };

  /* Only the active funding field counts; the other is zeroed on save. */
  const amountText = fundingMode === "monthly" ? income : startingBalance;
  const amountValue = fundingMode === "monthly" ? incomeEvaluated : startingBalanceEvaluated;
  const amountError =
    amountValue === null
      ? amountText.trim()
        ? t("wallet.expressionInvalid")
        : t("wallet.amountRequired")
      : amountValue < 0
        ? t("wallet.amountNegative")
        : "";

  const submit = async () => {
    if (!name.trim()) {
      setError(t("wallet.nameRequired"));
      return;
    }
    if (amountError || amountValue === null) {
      setError(amountError);
      return;
    }
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSaving(true);
    setError("");
    try {
      await onSave({
        id: editId ?? undefined,
        name: name.trim(),
        currency,
        fundingMode,
        income: fundingMode === "monthly" ? roundMoney(amountValue) : 0,
        startingBalance: fundingMode === "starting" ? roundMoney(amountValue) : 0,
      });
      toast(mode === "add" ? t("wallet.added") : t("wallet.updated"));
      setMode("list");
    } catch (err) {
      setError(errorText(err, t("wallet.saveFailed")));
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  /** Errors propagate to the ConfirmDialog, which shows them inline. */
  const remove = async (id: string) => {
    setDeleting(true);
    try {
      await onDelete(id);
      toast(t("wallet.deleted"));
      setConfirmDelete(false);
      setMode("list");
    } finally {
      setDeleting(false);
    }
  };

  const editingWallet = editId ? wallets.find((w) => w.id === editId) : undefined;
  const canDelete = mode === "edit" && !!editingWallet && wallets.length > 1;

  const title =
    mode === "list" ? t("wallet.title") : mode === "add" ? t("wallet.add") : t("wallet.edit");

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
          if (mode !== "list") void submit();
        }}
      >
        <div className="modal-head">
          <h3>{title}</h3>
          <button
            className="icon-btn"
            type="button"
            onClick={dismiss}
            aria-label={t("action.close")}
            disabled={busy}
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="modal-body modal-scroll">
          <p className="journal-note">{t("wallet.offlineNote")}</p>
          {mode === "list" ? (
            <div className="dm-sec">
              <span className="fld-label">{t("wallet.yours")}</span>
              <div className="session-list">
                {wallets.map((w) => {
                  const cur = getCurrency(w.currency);
                  return (
                    <div key={w.id} className="session-row">
                      <div className="session-main">
                        <div className="session-device">
                          {w.name}
                          {w.isDefault ? (
                            <span className="wallet-badge">{t("wallet.default")}</span>
                          ) : null}
                        </div>
                        <div className="session-meta num">
                          {cur.code} · {cur.symbol} ·{" "}
                          {w.fundingMode === "starting"
                            ? t("wallet.starting", {
                                symbol: cur.symbol,
                                startingBalance: fmtNumber(w.startingBalance),
                              })
                            : t("wallet.monthly", {
                                symbol: cur.symbol,
                                income: fmtNumber(w.income),
                              })}
                        </div>
                      </div>
                      <IconButton
                        icon="edit"
                        label={t("common.editNamed", { title: w.name })}
                        onClick={() => startEdit(w)}
                      />
                    </div>
                  );
                })}
              </div>
              <button className="primary-btn full u-gap-top" type="button" onClick={startAdd}>
                <Icon name="plus" size={17} /> {t("wallet.add")}
              </button>
              <p className="dm-note">{t("wallet.count", { count: wallets.length })}</p>
            </div>
          ) : (
            <div className="dm-sec">
              <span className="fld-label">{t("wallet.details")}</span>
              <label className="fld-label" htmlFor="wallet-name">
                {t("wallet.name")}
              </label>
              <input
                id="wallet-name"
                className="text-in wallet-field"
                type="text"
                placeholder={t("wallet.nameHint")}
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus={!touchScreen()}
              />

              <label className="fld-label" htmlFor="wallet-currency">
                {t("wallet.currency")}
              </label>
              <CurrencyPicker
                id="wallet-currency"
                className="wallet-field"
                value={currency}
                onChange={setCurrency}
                disabled={mode === "edit"}
              />
              {mode === "edit" ? (
                <p className="dm-note dm-note--pull">{t("wallet.currencyFixed")}</p>
              ) : null}

              <label className="fld-label">{t("wallet.funding")}</label>
              <div className="wallet-seg">
                <Segmented
                  label={t("wallet.fundingLabel")}
                  options={[
                    { v: "monthly", label: t("wallet.monthlyIncome") },
                    { v: "starting", label: t("wallet.startingBalance") },
                  ]}
                  value={fundingMode}
                  onChange={setFundingMode}
                />
              </div>
              <p className="dm-note dm-note--pull">
                {fundingMode === "monthly"
                  ? t("wallet.monthlyIncomeHint")
                  : t("wallet.startingHint")}
              </p>

              {fundingMode === "monthly" ? (
                <>
                  <label className="fld-label">{t("wallet.monthlyIncome")}</label>
                  {incomeIsExpression ? (
                    <FadeIn className="amount-live-total" as="div">
                      = {fmtMoney(incomeEvaluated, { currency })}
                    </FadeIn>
                  ) : null}
                  <div className="amount-field compact wallet-amount">
                    <span className="amount-cur">{getCurrency(currency).symbol}</span>
                    <input
                      type="text"
                      inputMode="text"
                      placeholder="0"
                      value={income}
                      onChange={(e) => setIncome(e.target.value)}
                      onBlur={() => {
                        if (incomeIsExpression) setIncome(String(incomeEvaluated));
                      }}
                    />
                    <AmountCalculator value={income} onUse={setIncome} />
                  </div>
                  {amountError ? <p className="fld-error">{amountError}</p> : null}
                </>
              ) : (
                <>
                  <label className="fld-label">{t("wallet.startingBalance")}</label>
                  {startingBalanceIsExpression ? (
                    <FadeIn className="amount-live-total" as="div">
                      = {fmtMoney(startingBalanceEvaluated, { currency })}
                    </FadeIn>
                  ) : null}
                  <div className="amount-field compact wallet-amount">
                    <span className="amount-cur">{getCurrency(currency).symbol}</span>
                    <input
                      type="text"
                      inputMode="text"
                      placeholder="0"
                      value={startingBalance}
                      onChange={(e) => setStartingBalance(e.target.value)}
                      onBlur={() => {
                        if (startingBalanceIsExpression)
                          setStartingBalance(String(startingBalanceEvaluated));
                      }}
                    />
                    <AmountCalculator value={startingBalance} onUse={setStartingBalance} />
                  </div>
                  {amountError ? <p className="fld-error">{amountError}</p> : null}
                </>
              )}

              {error ? (
                <p className="auth-error auth-error--gap" role="alert">
                  {error}
                </p>
              ) : null}
            </div>
          )}
        </div>

        {mode !== "list" ? (
          <div className="modal-foot">
            {canDelete ? (
              <IconButton
                icon="trash"
                label={deleting ? t("state.deleting") : t("action.delete")}
                busy={deleting}
                className="ghost-btn danger"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
              />
            ) : (
              <span />
            )}
            <div className="mf-right">
              <IconButton
                icon="chevL"
                label={t("action.back")}
                onClick={backToList}
                disabled={busy}
              />
              <button
                className="primary-btn"
                type="submit"
                disabled={busy || !name.trim() || !!amountError}
              >
                {saving
                  ? t("state.saving")
                  : mode === "add"
                    ? t("wallet.add")
                    : t("action.saveChanges")}
              </button>
            </div>
          </div>
        ) : null}
      </form>
      {confirmDelete && editingWallet ? (
        <ConfirmDialog
          title={t("wallet.deleteTitle")}
          message={t("wallet.deleteConfirm", { name: editingWallet.name })}
          requireText={editingWallet.name.trim()}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => remove(editingWallet.id)}
        />
      ) : null}
    </div>,
    document.body,
  );
}
