import { errorText } from "@/frontend/lib/error-text";
import { useT } from "@/frontend/lib/hooks/useT";
import { loadEventsBackup } from "@/frontend/auth/lib/backup-history";
import { loadNudgeBackup } from "@/frontend/auth/lib/nudge-backup";
import type { DailyCompletion, DailyRoutine } from "@/lib/daily";
import type { HealthRecord } from "@/lib/health";
import { dayFacts } from "@/lib/progress";
import { CsvImportPanel, type CsvImportPreview } from "@/frontend/auth/components/CsvImportPanel";
import { Icon } from "@/frontend/components/ui";
import { api } from "@/frontend/lib/api";
import { ledgerKeyStore } from "@/frontend/lib/crypto/key-store";
import { useModalMotion } from "@/frontend/lib/animate";
import { openConfirm } from "@/frontend/lib/feedback";
import type {
  Category,
  CategoryIndex,
  Expense,
  FinancialWallet,
  TodoList,
  CapitalPlan,
  Vehicle,
  FuelFill,
} from "@/frontend/lib/types";
import { DEFAULT_ACCENT_NAME } from "@/lib/accents";
import { DEFAULT_SURFACE_NAME } from "@/lib/surfaces";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  buildBackupPlain,
  decryptBackup,
  downloadEncryptedBackup,
  encryptBackup,
  parseBackupFile,
} from "../lib/encrypted-backup";
import type { LedgerBackupPlain } from "../lib/encrypted-backup";
import type { BackupRestoreResult } from "../lib/restore-backup";
import { downloadEventsCsv } from "../lib/export-events";
import { downloadTodosCsv } from "../lib/export-todos";
import { downloadExpenseCsv } from "../lib/export";
import { downloadPiggiesCsv } from "../lib/export-piggies";
import { downloadHealthCsv } from "../lib/export-health";
import { parseEventsCsv } from "../lib/import-events";
import { parseTodosCsv, type TodoImportList } from "../lib/import-todos";
import { parseExpenseCsv, type ExpenseImportRow } from "../lib/import";

type CsvKey = "txn" | "sched" | "todo";

type ImportExportModalProps = {
  accountAddress: string;
  /** Every transaction on the account; null until that and every other list has loaded. */
  expenses: Expense[] | null;
  todoLists?: TodoList[];
  wallets?: FinancialWallet[];
  categoryIndex?: CategoryIndex;
  activeWalletId?: string;
  savingsTxns?: Expense[];
  capitalPlans?: CapitalPlan[];
  vehicles?: Vehicle[];
  vehicleFills?: FuelFill[];
  dailyRoutines?: DailyRoutine[];
  dailyCompletions?: DailyCompletion[];
  /** Undefined until loaded; a backup made before that would leave health records out. */
  health?: HealthRecord[];
  /** Agreed to the current health notice. Without it the health export is not shown. */
  healthOn?: boolean;
  onImportExpenses?: (
    rows: ExpenseImportRow[],
    categories?: Category[],
  ) => Promise<{
    imported: number;
    failed: number;
    newCategories: number;
    newSubcategories: number;
  }>;
  onImportEvents?: (
    rows: ReturnType<typeof parseEventsCsv>["rows"],
  ) => Promise<{ imported: number; failed: number }>;
  onImportTodos?: (
    lists: TodoImportList[],
  ) => Promise<{ importedLists: number; importedTasks: number; failed: number }>;
  onRestoreBackup?: (plain: LedgerBackupPlain) => Promise<BackupRestoreResult>;
  onClose: () => void;
};

export function ImportExportModal({
  accountAddress,
  expenses: history,
  todoLists = [],
  wallets = [],
  categoryIndex,
  activeWalletId,
  savingsTxns = [],
  capitalPlans = [],
  vehicles = [],
  vehicleFills = [],
  dailyRoutines = [],
  dailyCompletions = [],
  health,
  healthOn = false,
  onImportExpenses,
  onImportEvents,
  onImportTodos,
  onRestoreBackup,
  onClose,
}: ImportExportModalProps) {
  const t = useT();
  const ready = history !== null;
  const expenses = history ?? [];
  const [txnExported, setTxnExported] = useState(false);
  const [schedExported, setSchedExported] = useState(false);
  const [todoExported, setTodoExported] = useState(false);
  const [piggiesExported, setPiggiesExported] = useState(false);
  const [healthExported, setHealthExported] = useState(false);
  const [backupExported, setBackupExported] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [schedExporting, setSchedExporting] = useState(false);
  /* "reading" while the file is decrypted, "restoring" once the user confirmed. */
  const [restorePhase, setRestorePhase] = useState<"reading" | "restoring" | null>(null);
  const backupBusy = exportBusy || restorePhase !== null;
  const [backupError, setBackupError] = useState("");
  const [backupResult, setBackupResult] = useState<BackupRestoreResult | null>(null);

  const [txnPreview, setTxnPreview] = useState<ReturnType<typeof parseExpenseCsv> | null>(null);
  const [schedPreview, setSchedPreview] = useState<ReturnType<typeof parseEventsCsv> | null>(null);
  const [todoPreview, setTodoPreview] = useState<ReturnType<typeof parseTodosCsv> | null>(null);

  const [txnBusy, setTxnBusy] = useState(false);
  const [schedBusy, setSchedBusy] = useState(false);
  const [todoBusy, setTodoBusy] = useState(false);
  const modalBusy = backupBusy || schedExporting || txnBusy || schedBusy || todoBusy;
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const { dismiss } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    onDismiss: modalBusy ? false : onClose,
  });

  const [csvErrors, setCsvErrors] = useState<Record<CsvKey, string>>({
    txn: "",
    sched: "",
    todo: "",
  });
  /** Run a CSV read/import step; a failure shows under that panel instead of vanishing. */
  const guard = async (key: CsvKey, step: () => Promise<void>, fallback: string) => {
    setCsvErrors((prev) => ({ ...prev, [key]: "" }));
    try {
      await step();
    } catch (e) {
      setCsvErrors((prev) => ({ ...prev, [key]: errorText(e, fallback) }));
    }
  };

  const [txnResult, setTxnResult] = useState<{
    imported: number;
    failed: number;
    newCategories: number;
    newSubcategories: number;
  } | null>(null);
  const [schedResult, setSchedResult] = useState<{ imported: number; failed: number } | null>(null);
  const [todoResult, setTodoResult] = useState<{
    importedLists: number;
    importedTasks: number;
    failed: number;
  } | null>(null);

  const txnCount = expenses.length;
  const healthDays = useMemo(
    () => (healthOn && health ? dayFacts(health) : null),
    [healthOn, health],
  );
  const todoTaskCount = todoLists.reduce((n, l) => n + l.tasks.length, 0);

  const flashTimers = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  useEffect(
    () => () => {
      flashTimers.current.forEach(clearTimeout);
    },
    [],
  );

  const flash = (setter: (v: boolean) => void) => {
    setter(true);
    flashTimers.current.push(setTimeout(() => setter(false), 2200));
  };

  const isCsvFile = (file: File) => {
    const lower = file.name.toLowerCase();
    return lower.endsWith(".csv") || file.type === "text/csv";
  };

  const exportTransactions = () => {
    downloadExpenseCsv(expenses, wallets, categoryIndex);
    flash(setTxnExported);
  };

  /** Export the whole schedule, not only the month being viewed. */
  const exportSchedule = async () => {
    setSchedExporting(true);
    try {
      downloadEventsCsv(await loadEventsBackup(accountAddress));
      flash(setSchedExported);
    } finally {
      setSchedExporting(false);
    }
  };

  const exportTodos = () => {
    downloadTodosCsv(todoLists);
    flash(setTodoExported);
  };

  const exportPiggies = () => {
    if (!categoryIndex) return;
    const wallet = wallets.find((w) => w.id === activeWalletId) ?? wallets[0];
    downloadPiggiesCsv(savingsTxns, categoryIndex, wallet?.currency);
    flash(setPiggiesExported);
  };

  /** Download an encrypted full-ledger backup (client-only). */
  const exportEncryptedBackup = async () => {
    setBackupError("");
    setExportBusy(true);
    try {
      const key = ledgerKeyStore.get(accountAddress);
      if (!key) throw new Error(t("backup.unlockExport"));
      if (!health) throw new Error(t("backup.healthLoading"));
      const [{ user }, { profile }, { consent }] = await Promise.all([
        api.users.me(),
        api.profile.get(),
        api.consent.get(),
      ]);
      const [nudgeBackup, scheduleEvents] = await Promise.all([
        loadNudgeBackup(accountAddress),
        loadEventsBackup(accountAddress),
      ]);
      const plain = buildBackupPlain({
        ...nudgeBackup,
        address: accountAddress,
        wallets,
        categories: categoryIndex?.allCategories ?? [],
        expenses,
        events: scheduleEvents,
        todoLists,
        capitalPlans,
        vehicles,
        vehicleFills,
        dailyRoutines,
        dailyCompletions,
        health,
        settings: {
          codename: user.codename,
          notifyEmail: user.notifyEmail,
          timezone: user.timezone,
          emailRemindersEnabled: user.emailRemindersEnabled,
          budgetAlertsEnabled: user.budgetAlertsEnabled,
          notifyChannel: user.notifyChannel,
          reflectTimes: user.reflectTimes,
          tourPreference: profile.tourPreference,
          toursSeen: profile.toursSeen,
          /* An unset color means the default; name it so a restore brings it back. */
          accent: profile.accent ?? DEFAULT_ACCENT_NAME,
          surface: profile.surface ?? DEFAULT_SURFACE_NAME,
          navTabs: profile.navTabs,
          navOrder: profile.navOrder,
          startView: profile.startView,
          analyticsOptedIn: consent.analyticsOptedIn === true,
        },
      });
      const file = await encryptBackup(key, plain);
      downloadEncryptedBackup(file);
      flash(setBackupExported);
    } catch (e) {
      setBackupError(errorText(e, t("backup.exportFailed")));
    }
    setExportBusy(false);
  };

  /** Decrypt a backup file, then ask before restoring it into the ledger. */
  const readBackupFile = async (file: File) => {
    if (!onRestoreBackup) return;
    setBackupError("");
    setBackupResult(null);
    setRestorePhase("reading");
    let plain: LedgerBackupPlain;
    try {
      const key = ledgerKeyStore.get(accountAddress);
      if (!key) throw new Error(t("backup.unlockRestore"));
      plain = await decryptBackup(key, parseBackupFile(await file.text()));
    } catch (e) {
      setBackupError(errorText(e, t("backup.readFailed")));
      setRestorePhase(null);
      return;
    }
    setRestorePhase(null);
    /* restoreBackupToLedger: account settings are overwritten, and categories too, except
       ones added since; every other record is skipped when its id already exists, else added. */
    openConfirm({
      title: t("backup.restoreTitle"),
      message: t("backup.restoreConfirm"),
      confirmLabel: t("action.restore"),
      pendingLabel: t("state.restoring"),
      danger: true,
      onConfirm: async () => {
        setBackupError("");
        setRestorePhase("restoring");
        try {
          setBackupResult(await onRestoreBackup(plain));
        } catch (e) {
          setBackupError(errorText(e, t("backup.restoreFailed")));
          throw e;
        } finally {
          setRestorePhase(null);
        }
      },
    });
  };

  /** Lowercase IDs, for finding what a file's links point at. */
  const idSet = (rows: { id: string }[]) => new Set(rows.map((row) => row.id.toLowerCase()));

  const readTxnFile = async (file: File) => {
    if (!categoryIndex || !onImportExpenses) return;
    if (!isCsvFile(file)) {
      setTxnPreview({
        rows: [],
        errors: [{ row: 0, message: t("csv.chooseFile") }],
        notices: [],
        categories: categoryIndex.allCategories,
        stats: { newCategories: 0, newSubcategories: 0, walletRemapped: 0 },
      });
      setTxnResult(null);
      return;
    }
    const text = await file.text();
    const parsed = parseExpenseCsv(
      text,
      wallets,
      categoryIndex.allCategories,
      activeWalletId,
      expenses.map((e) => e.id),
      {
        address: accountAddress,
        /* Only files exported since event links were added need the schedule. */
        eventIds: /eventid/i.test(text) ? idSet(await loadEventsBackup(accountAddress)) : undefined,
        planIds: idSet(capitalPlans),
      },
    );
    setTxnPreview(parsed);
    setTxnResult(null);
  };

  const readSchedFile = async (file: File) => {
    if (!onImportEvents) return;
    if (!isCsvFile(file)) {
      setSchedPreview({
        rows: [],
        errors: [{ row: 0, message: t("csv.chooseFile") }],
        notices: [],
        stats: { skipped: 0 },
      });
      setSchedResult(null);
      return;
    }
    const existing = await loadEventsBackup(accountAddress);
    setSchedPreview(
      parseEventsCsv(
        await file.text(),
        existing.map((e) => e.id),
        { address: accountAddress, expenseIds: idSet(expenses) },
      ),
    );
    setSchedResult(null);
  };

  const readTodoFile = async (file: File) => {
    if (!onImportTodos) return;
    if (!isCsvFile(file)) {
      setTodoPreview({
        lists: [],
        errors: [{ row: 0, message: t("csv.chooseFile") }],
        notices: [],
        stats: { newLists: 0, newTasks: 0 },
      });
      setTodoResult(null);
      return;
    }
    setTodoPreview(parseTodosCsv(await file.text(), todoLists, accountAddress));
    setTodoResult(null);
  };

  const runTxnImport = async () => {
    if (!txnPreview?.rows.length || !onImportExpenses || txnBusy) return;
    setTxnBusy(true);
    try {
      const { stats, categories } = txnPreview;
      const taxonomyChanged = stats.newCategories > 0 || stats.newSubcategories > 0;
      setTxnResult(
        await onImportExpenses(txnPreview.rows, taxonomyChanged ? categories : undefined),
      );
      setTxnPreview(null);
    } finally {
      setTxnBusy(false);
    }
  };

  const runSchedImport = async () => {
    if (!schedPreview?.rows.length || !onImportEvents || schedBusy) return;
    setSchedBusy(true);
    try {
      setSchedResult(await onImportEvents(schedPreview.rows));
      setSchedPreview(null);
    } finally {
      setSchedBusy(false);
    }
  };

  const runTodoImport = async () => {
    if (!todoPreview?.lists.length || !onImportTodos || todoBusy) return;
    setTodoBusy(true);
    try {
      setTodoResult(await onImportTodos(todoPreview.lists));
      setTodoPreview(null);
    } finally {
      setTodoBusy(false);
    }
  };

  const txnExtraStats = txnPreview
    ? [
        txnPreview.stats.newCategories > 0
          ? t("csv.newCategories", { newCategories: txnPreview.stats.newCategories })
          : "",
        txnPreview.stats.newSubcategories > 0
          ? t("csv.newSubcategories", { newSubcategories: txnPreview.stats.newSubcategories })
          : "",
        txnPreview.stats.walletRemapped > 0
          ? t("csv.walletRemapped", { walletRemapped: txnPreview.stats.walletRemapped })
          : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  const txnPanelPreview: CsvImportPreview | null = txnPreview
    ? {
        countLabel: txnPreview.rows.length
          ? t("csv.txnReady", { count: txnPreview.rows.length })
          : t("csv.txnNone"),
        extraStats: txnExtraStats || undefined,
        errors: txnPreview.errors,
        notices: txnPreview.notices,
        canImport: txnPreview.rows.length > 0,
        importButtonLabel: t("csv.txnImport", { count: txnPreview.rows.length }),
      }
    : null;

  const schedPanelPreview: CsvImportPreview | null = schedPreview
    ? {
        countLabel: schedPreview.rows.length
          ? t("csv.eventReady", { count: schedPreview.rows.length })
          : t("csv.eventNone"),
        errors: schedPreview.errors,
        notices: schedPreview.notices,
        canImport: schedPreview.rows.length > 0,
        importButtonLabel: t("csv.eventImport", { count: schedPreview.rows.length }),
      }
    : null;

  const todoTaskReady = todoPreview?.lists.reduce((n, l) => n + l.tasks.length, 0) ?? 0;
  const todoExtraStats = todoPreview
    ? [
        todoPreview.stats.newLists > 0
          ? t("csv.newLists", { newLists: todoPreview.stats.newLists })
          : "",
        todoPreview.stats.newTasks > 0
          ? t("csv.newTasks", { newTasks: todoPreview.stats.newTasks })
          : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  const todoPanelPreview: CsvImportPreview | null = todoPreview
    ? {
        countLabel: todoTaskReady
          ? t("csv.taskReady", { todoTaskReady, count: todoPreview.lists.length })
          : t("csv.taskNone"),
        extraStats: todoExtraStats || undefined,
        errors: todoPreview.errors,
        notices: todoPreview.notices,
        canImport: todoTaskReady > 0 || todoPreview.stats.newLists > 0,
        importButtonLabel: todoTaskReady
          ? t("csv.taskImport", { todoTaskReady })
          : t("csv.listImport", { count: todoPreview.stats.newLists }),
      }
    : null;

  return createPortal(
    <div
      ref={scrimRef}
      className="modal-scrim center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div
        ref={panelRef}
        className="modal sm modal--wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ie-modal-title"
      >
        <div className="modal-head">
          <h3 id="ie-modal-title">{t("backup.title")}</h3>
          <button
            className="icon-btn"
            type="button"
            onClick={dismiss}
            aria-label={t("action.close")}
            disabled={modalBusy}
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="modal-body modal-scroll">
          <div className="dm-sec">
            <p className="dm-lead">{t("backup.lead")}</p>
            {!ready ? (
              <p className="dm-note" role="status">
                {t("backup.historyLoading")}
              </p>
            ) : null}

            <p className="dm-subhead">{t("backup.encrypted")}</p>
            <p className="dm-note">{t("backup.encryptedHint")}</p>
            <button
              className="primary-btn full"
              type="button"
              disabled={backupBusy || !ready}
              onClick={() => void exportEncryptedBackup()}
            >
              <Icon name={backupExported ? "check" : "download"} size={17} />
              {exportBusy
                ? t("state.working")
                : backupExported
                  ? t("state.downloaded")
                  : t("backup.download")}
            </button>
            {onRestoreBackup ? (
              <label className="ghost-btn full u-gap-top ie-file-label">
                <Icon name="download" size={17} />
                {restorePhase === "restoring"
                  ? t("state.restoring")
                  : restorePhase === "reading"
                    ? t("backup.reading")
                    : t("backup.restore")}
                <input
                  type="file"
                  accept="application/json,.json"
                  hidden
                  disabled={backupBusy || !ready}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void readBackupFile(file);
                  }}
                />
              </label>
            ) : null}
            {backupError ? (
              <p className="auth-error auth-error--gap" role="alert">
                {backupError}
              </p>
            ) : null}
            {backupResult ? (
              <p className="dm-note">
                {t("backup.restored")}{" "}
                {[
                  t("backup.part.expenses", { n: backupResult.expenses }),
                  t("backup.part.events", { n: backupResult.events }),
                  t("backup.part.todos", { n: backupResult.todos }),
                  ...(
                    [
                      "capitalPlans",
                      "vehicles",
                      "vehicleFills",
                      "nudges",
                      "nudgeCheckIns",
                      "dailyRoutines",
                      "health",
                      "wallets",
                    ] as const
                  ).map((part) =>
                    backupResult[part] ? t(`backup.part.${part}`, { n: backupResult[part] }) : "",
                  ),
                  backupResult.categories ? t("nav.categories") : "",
                  backupResult.failed ? t("csv.failed", { n: backupResult.failed }) : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
                {backupResult.healthOff ? <> {t("backup.healthOff")}</> : null}
              </p>
            ) : null}

            <div className="dm-div" />

            <p className="dm-subhead">{t("csv.transactions")}</p>
            {onImportExpenses && categoryIndex ? (
              <CsvImportPanel
                importLead={t("csv.txnLead")}
                disabled={!ready}
                exported={txnExported}
                exportLabel={t("csv.txnExport")}
                onExport={exportTransactions}
                countNote={t("csv.txnCount", { txnCount })}
                onReadFile={(file) => guard("txn", () => readTxnFile(file), t("csv.readFailed"))}
                error={csvErrors.txn}
                preview={txnPanelPreview}
                importBusy={txnBusy}
                onImport={() => void guard("txn", runTxnImport, t("csv.importFailed"))}
                onClear={() => {
                  setCsvErrors((prev) => ({ ...prev, txn: "" }));
                  setTxnPreview(null);
                  setTxnResult(null);
                }}
                resultSummary={
                  txnResult
                    ? [
                        t("csv.txnDone", { n: txnResult.imported }),
                        txnResult.newCategories > 0 &&
                          t("csv.newCategories", { newCategories: txnResult.newCategories }),
                        txnResult.newSubcategories > 0 &&
                          t("csv.newSubcategories", {
                            newSubcategories: txnResult.newSubcategories,
                          }),
                        txnResult.failed && t("csv.failed", { n: txnResult.failed }),
                        txnResult.imported > 0 && t("csv.refresh"),
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : null
                }
                resultPartial={!!txnResult?.failed}
                footnote={t("csv.txnFoot")}
              />
            ) : (
              <>
                <button
                  className="primary-btn full"
                  type="button"
                  disabled={!ready}
                  onClick={exportTransactions}
                >
                  <Icon name={txnExported ? "check" : "download"} size={17} />
                  {txnExported ? t("state.downloaded") : t("csv.txnExport")}
                </button>
                <p className="dm-note">{t("csv.txnCount", { txnCount })}</p>
              </>
            )}

            <div className="dm-div" />

            <p className="dm-subhead">{t("nav.schedule")}</p>
            {onImportEvents ? (
              <CsvImportPanel
                importLead={t("csv.eventLead")}
                disabled={schedExporting || !ready}
                exported={schedExported}
                exportLabel={t("csv.eventExport")}
                onExport={() => void guard("sched", exportSchedule, t("csv.exportFailed"))}
                countNote={t("csv.eventScope")}
                onReadFile={(file) =>
                  guard("sched", () => readSchedFile(file), t("csv.readFailed"))
                }
                error={csvErrors.sched}
                preview={schedPanelPreview}
                importBusy={schedBusy}
                onImport={() => void guard("sched", runSchedImport, t("csv.importFailed"))}
                onClear={() => {
                  setCsvErrors((prev) => ({ ...prev, sched: "" }));
                  setSchedPreview(null);
                  setSchedResult(null);
                }}
                resultSummary={
                  schedResult
                    ? [
                        t("csv.eventDone", { n: schedResult.imported }),
                        schedResult.failed && t("csv.failed", { n: schedResult.failed }),
                        schedResult.imported > 0 && t("csv.refresh"),
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : null
                }
                resultPartial={!!schedResult?.failed}
                footnote={t("csv.eventFoot")}
              />
            ) : (
              <>
                <button
                  className="primary-btn full"
                  type="button"
                  disabled={schedExporting || !ready}
                  onClick={() => void guard("sched", exportSchedule, t("csv.exportFailed"))}
                >
                  <Icon name={schedExported ? "check" : "download"} size={17} />
                  {schedExported ? t("state.downloaded") : t("csv.eventExport")}
                </button>
                <p className="dm-note">{t("csv.eventScope")}</p>
              </>
            )}

            <div className="dm-div" />

            <p className="dm-subhead">{t("csv.todos")}</p>
            {onImportTodos ? (
              <CsvImportPanel
                importLead={t("csv.taskLead")}
                disabled={!ready}
                exported={todoExported}
                exportLabel={t("csv.todoExport")}
                onExport={exportTodos}
                countNote={t("csv.taskCount", { count: todoLists.length, todoTaskCount })}
                onReadFile={(file) => guard("todo", () => readTodoFile(file), t("csv.readFailed"))}
                error={csvErrors.todo}
                preview={todoPanelPreview}
                importBusy={todoBusy}
                onImport={() => void guard("todo", runTodoImport, t("csv.importFailed"))}
                onClear={() => {
                  setCsvErrors((prev) => ({ ...prev, todo: "" }));
                  setTodoPreview(null);
                  setTodoResult(null);
                }}
                resultSummary={
                  todoResult
                    ? [
                        t("csv.taskDone", { n: todoResult.importedTasks }),
                        todoResult.importedLists > 0 &&
                          t("csv.newLists", { newLists: todoResult.importedLists }),
                        todoResult.failed && t("csv.failed", { n: todoResult.failed }),
                        todoResult.importedTasks > 0 && t("csv.refresh"),
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : null
                }
                resultPartial={!!todoResult?.failed}
                footnote={t("csv.taskFoot")}
              />
            ) : (
              <>
                <button
                  className="primary-btn full"
                  type="button"
                  disabled={!ready}
                  onClick={exportTodos}
                >
                  <Icon name={todoExported ? "check" : "download"} size={17} />
                  {todoExported ? t("state.downloaded") : t("csv.todoExport")}
                </button>
                <p className="dm-note">
                  {t("csv.taskCount", { count: todoLists.length, todoTaskCount })}
                </p>
              </>
            )}

            {categoryIndex ? (
              <>
                <div className="dm-div" />

                <p className="dm-subhead">{t("nav.piggies")}</p>
                <button
                  className="primary-btn full"
                  type="button"
                  disabled={!ready}
                  onClick={exportPiggies}
                >
                  <Icon name={piggiesExported ? "check" : "download"} size={17} />
                  {piggiesExported ? t("state.downloaded") : t("csv.savingsExport")}
                </button>
                <p className="dm-note">{t("csv.savingsHint")}</p>
              </>
            ) : null}

            {healthDays ? (
              <>
                <div className="dm-div" />

                <p className="dm-subhead">{t("nav.group.health")}</p>
                <button
                  className="primary-btn full"
                  type="button"
                  disabled={!healthDays.length}
                  onClick={() => {
                    downloadHealthCsv(healthDays);
                    flash(setHealthExported);
                  }}
                >
                  <Icon name={healthExported ? "check" : "download"} size={17} />
                  {healthExported ? t("state.downloaded") : t("csv.healthExport")}
                </button>
                <p className="dm-note">{t("csv.healthHint", { count: healthDays.length })}</p>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
