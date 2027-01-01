/**
 * Apply a decrypted backup into the live ledger via existing save APIs.
 * Client-only; remaps wallets by id, then by name+currency.
 */

import { t } from "@/lib/i18n";
import type { Nudge, NudgeCheckIn } from "@/lib/nudge";
import type {
  CapitalPlan,
  Category,
  Expense,
  FinancialWallet,
  FuelFill,
  LedgerEvent,
  TodoList,
  Vehicle,
} from "@/frontend/lib/types";
import type { DailyCompletion, DailyRoutine } from "@/lib/daily";
import type { HealthRecord } from "@/lib/health";
import { DEFAULT_CATEGORIES } from "@/lib/default-categories";
import { isSavingsCategory } from "@/frontend/lib/categories";
import { TAB_SLOTS, VIEW_IDS, type ViewId } from "@/lib/views";
import type { BackupSettings, LedgerBackupPlain } from "./encrypted-backup";

type BackupRestoreApi = {
  saveNudge?: (row: Omit<Nudge, "id"> & { id?: string }) => Promise<Nudge>;
  restoreNudgeCheckIn?: (event: NudgeCheckIn) => Promise<unknown>;
  restoreHealth?: (rows: HealthRecord[]) => Promise<unknown>;
  saveCategories: (categories: Category[]) => Promise<unknown>;
  saveWallet: (wallet: Omit<FinancialWallet, "id"> & { id?: string }) => Promise<FinancialWallet>;
  /** Put the backup's income, balance and budgets into a wallet that is already here. */
  fillWallet: (wallet: FinancialWallet) => Promise<unknown>;
  saveExpense: (expense: Omit<Expense, "id"> & { id?: string }) => Promise<unknown>;
  saveEvent: (event: Omit<LedgerEvent, "id"> & { id?: string }) => Promise<unknown>;
  saveTodoList: (list: Omit<TodoList, "id"> & { id?: string }) => Promise<unknown>;
  saveCapitalPlan: (plan: Omit<CapitalPlan, "id"> & { id?: string }) => Promise<unknown>;
  saveVehicle: (vehicle: Omit<Vehicle, "id"> & { id?: string }) => Promise<Vehicle>;
  saveVehicleFill: (fill: Omit<FuelFill, "id"> & { id?: string }) => Promise<unknown>;
  /** Create a routine; resolves with its id, which its completions are attached to. */
  saveDailyRoutine?: (routine: Omit<DailyRoutine, "id"> & { id?: string }) => Promise<DailyRoutine>;
  /** Set one routine's checkbox for one period (idempotent on routine + period). */
  putDailyCompletion?: (
    completion: Pick<DailyCompletion, "routineId" | "period" | "done" | "at">,
  ) => Promise<unknown>;
  /** Account preferences — codename, notify email, timezone, reminder toggles. */
  updateUser?: (settings: BackupSettings) => Promise<unknown>;
  /** Profile preferences — tour state, accent, base color, nav layout. */
  updateProfile?: (settings: BackupSettings) => Promise<unknown>;
  /** Analytics opt-in. */
  updateConsent?: (analyticsOptedIn: boolean) => Promise<unknown>;
};

export type BackupRestoreResult = {
  wallets: number;
  categories: boolean;
  expenses: number;
  events: number;
  todos: number;
  capitalPlans: number;
  vehicles: number;
  vehicleFills: number;
  dailyRoutines: number;
  dailyCompletions: number;
  nudges: number;
  nudgeCheckIns: number;
  health: number;
  /** The file has health records, but health data is off for this account. */
  healthOff: boolean;
  settings: boolean;
  failed: number;
};

/**
 * The backup's categories, plus everything added since it was made. Without those, transactions
 * filed under a newer category would lose it.
 */
export function mergeCategories(backup: Category[], current: Category[]): Category[] {
  const backupSubs = new Set(backup.flatMap((c) => c.subs.map((s) => s.id)));
  const newSubs = (cat?: Category) => (cat?.subs ?? []).filter((s) => !backupSubs.has(s.id));

  return [
    ...backup.map((cat) => {
      const extra = newSubs(current.find((c) => c.id === cat.id));

      return {
        ...cat,
        subs: [
          ...cat.subs,
          /* Goals are only valid on savings categories. */
          ...(isSavingsCategory(cat)
            ? extra
            : extra.map(({ target: _t, deadline: _d, ...sub }) => sub)),
        ],
      };
    }),
    ...current
      .filter((cat) => !backup.some((c) => c.id === cat.id))
      .map((cat) => ({ ...cat, subs: newSubs(cat) })),
  ];
}

/**
 * A wallet already here, with what it lacks from the backup. A wallet nobody has set up takes the
 * backup's figures; one in use keeps its own and gains only the budgets it does not have.
 */
export function fillFromBackup(wallet: FinancialWallet, backup: FinancialWallet): FinancialWallet {
  const unused =
    !wallet.income &&
    !wallet.startingBalance &&
    !Object.values(wallet.budgets).some((amount) => amount > 0);
  if (unused) {
    const { income, startingBalance, fundingMode, budgets, subcategoryBudgets } = backup;

    return { ...wallet, income, startingBalance, fundingMode, budgets, subcategoryBudgets };
  }

  return {
    ...wallet,
    budgets: { ...backup.budgets, ...wallet.budgets },
    subcategoryBudgets: { ...backup.subcategoryBudgets, ...wallet.subcategoryBudgets },
  };
}

/** Restore backup rows into the unlocked ledger (batched sequential writes). */
export async function restoreBackupToLedger(
  plain: LedgerBackupPlain,
  current: {
    address: string;
    wallets: FinancialWallet[];
    categories: Category[];
    expenses: Expense[];
    events: LedgerEvent[];
    todoLists: TodoList[];
    capitalPlans: CapitalPlan[];
    vehicles: Vehicle[];
    vehicleFills: FuelFill[];
    dailyRoutines?: DailyRoutine[];
    dailyCompletions?: DailyCompletion[];
    nudges?: Nudge[];
    nudgesLoaded?: boolean;
    health?: HealthRecord[];
    healthLoaded?: boolean;
    healthConsented?: boolean;
    /** False while Daily has not loaded; restoring Daily rows then could duplicate routines and points. */
    dailyLoaded?: boolean;
  },
  api: BackupRestoreApi,
): Promise<BackupRestoreResult> {
  if (plain.address.toLowerCase() !== current.address.toLowerCase()) {
    throw new Error(t("backup.otherWallet"));
  }
  if (
    current.dailyLoaded === false &&
    (plain.dailyRoutines?.length || plain.dailyCompletions?.length)
  ) {
    throw new Error(t("backup.dailyLoading"));
  }

  if (current.nudgesLoaded === false && (plain.nudges?.length || plain.nudgeCheckIns?.length))
    throw new Error(t("backup.nudgeLoading"));
  if (current.healthLoaded === false && plain.health?.length)
    throw new Error(t("backup.healthLoading"));

  const result: BackupRestoreResult = {
    nudges: 0,
    nudgeCheckIns: 0,
    health: 0,
    healthOff: false,
    wallets: 0,
    categories: false,
    expenses: 0,
    events: 0,
    todos: 0,
    capitalPlans: 0,
    vehicles: 0,
    vehicleFills: 0,
    dailyRoutines: 0,
    dailyCompletions: 0,
    settings: false,
    failed: 0,
  };

  if (plain.categories?.length) {
    /* A new account still has the starter categories; mixing those in would bring back ones
       the person had deleted. */
    const starter =
      !current.expenses.length &&
      JSON.stringify(current.categories) === JSON.stringify(DEFAULT_CATEGORIES);
    await api.saveCategories(
      starter ? plain.categories : mergeCategories(plain.categories, current.categories),
    );
    result.categories = true;
  }

  const walletIdMap = new Map<string, string>();
  for (const w of current.wallets) {
    walletIdMap.set(w.id, w.id);
  }
  /* A wallet keeps its ID when renamed, so an ID match always wins over a name match. */
  const backupWalletIds = new Set((plain.wallets ?? []).map((w) => w.id));
  const failedWallets = new Set<string>();

  for (const bw of plain.wallets ?? []) {
    const match =
      current.wallets.find((w) => w.id === bw.id) ??
      current.wallets.find(
        (w) =>
          !backupWalletIds.has(w.id) &&
          w.name.toLowerCase() === bw.name.toLowerCase() &&
          w.currency === bw.currency,
      );
    if (match) {
      walletIdMap.set(bw.id, match.id);
      const filled = fillFromBackup(match, bw);
      if (JSON.stringify(filled) === JSON.stringify(match)) continue;
      try {
        await api.fillWallet(filled);
      } catch {
        result.failed++;
      }
      continue;
    }
    try {
      const { id: _ignore, ...rest } = bw;
      const created = await api.saveWallet({ ...rest, isDefault: false });
      walletIdMap.set(bw.id, created.id);
      result.wallets++;
    } catch {
      failedWallets.add(bw.id);
      result.failed++;
    }
  }

  const defaultWalletId = current.wallets.find((w) => w.isDefault)?.id ?? current.wallets[0]?.id;

  const existingExpenseIds = new Set(current.expenses.map((e) => e.id));
  for (const row of plain.expenses ?? []) {
    if (existingExpenseIds.has(row.id)) continue;
    const walletId = walletIdMap.get(row.walletId) ?? defaultWalletId;
    /* Its wallet could not be made: leave it for the next try, not in a wallet it never was in. */
    if (!walletId || failedWallets.has(row.walletId)) {
      result.failed++;
      continue;
    }
    try {
      await api.saveExpense({ ...row, walletId });
      result.expenses++;
    } catch {
      result.failed++;
    }
  }

  const existingEventIds = new Set(current.events.map((e) => e.id));
  for (const row of plain.events ?? []) {
    if (existingEventIds.has(row.id)) continue;
    try {
      await api.saveEvent(row);
      result.events++;
    } catch {
      result.failed++;
    }
  }

  const existingTodoIds = new Set(current.todoLists.map((t) => t.id));
  for (const row of plain.todoLists ?? []) {
    if (existingTodoIds.has(row.id)) continue;
    /* List names are unique, so a list made again under the same name takes the backup's tasks. */
    const same = current.todoLists.find((l) => l.name.toLowerCase() === row.name.toLowerCase());
    const have = new Set(same?.tasks.map((task) => task.id));
    const missing = row.tasks.filter((task) => !have.has(task.id));
    if (same && !missing.length) continue;
    try {
      await api.saveTodoList(same ? { ...same, tasks: [...same.tasks, ...missing] } : row);
      result.todos++;
    } catch {
      result.failed++;
    }
  }

  const existingPlanIds = new Set(current.capitalPlans.map((p) => p.id));
  for (const row of plain.capitalPlans ?? []) {
    if (existingPlanIds.has(row.id)) continue;
    try {
      await api.saveCapitalPlan(row);
      result.capitalPlans++;
    } catch {
      result.failed++;
    }
  }

  const vehicleIdMap = new Map<string, string>();
  for (const v of current.vehicles) {
    vehicleIdMap.set(v.id, v.id);
  }

  const existingVehicleIds = new Set(current.vehicles.map((v) => v.id));
  for (const row of plain.vehicles ?? []) {
    if (existingVehicleIds.has(row.id)) {
      vehicleIdMap.set(row.id, row.id);
      continue;
    }
    try {
      const created = await api.saveVehicle(row);
      vehicleIdMap.set(row.id, created.id);
      result.vehicles++;
    } catch {
      result.failed++;
    }
  }

  const existingFillIds = new Set(current.vehicleFills.map((f) => f.id));
  for (const row of plain.vehicleFills ?? []) {
    if (existingFillIds.has(row.id)) continue;
    const vehicleId = vehicleIdMap.get(row.vehicleId);
    if (!vehicleId) {
      result.failed++;
      continue;
    }
    try {
      await api.saveVehicleFill({ ...row, vehicleId });
      result.vehicleFills++;
    } catch {
      result.failed++;
    }
  }

  /* Prefer the backup id so completions keep their links. A repeat restore also
     recognises a routine by when it was created and what it is called, in case an
     older restore reminted the id. */
  const routineIdMap = new Map<string, string>();
  const existingRoutines = current.dailyRoutines ?? [];
  for (const r of existingRoutines) routineIdMap.set(r.id, r.id);
  for (const row of plain.dailyRoutines ?? []) {
    const same = existingRoutines.find(
      (r) => r.id === row.id || (r.createdAt === row.createdAt && r.title === row.title),
    );
    if (same) {
      routineIdMap.set(row.id, same.id);
      continue;
    }
    try {
      if (!api.saveDailyRoutine) throw new Error(t("backup.dailyUnavailable"));
      const created = await api.saveDailyRoutine(row);
      routineIdMap.set(row.id, created.id);
      result.dailyRoutines++;
    } catch {
      result.failed++;
    }
  }

  const existingCompletionIds = new Set((current.dailyCompletions ?? []).map((c) => c.id));
  for (const row of plain.dailyCompletions ?? []) {
    const routineId = routineIdMap.get(row.routineId);
    if (!routineId) {
      result.failed++;
      continue;
    }
    if (existingCompletionIds.has(`${routineId}:${row.period}`)) continue;
    try {
      if (!api.putDailyCompletion) throw new Error(t("backup.dailyUnavailable"));
      await api.putDailyCompletion({ routineId, period: row.period, done: row.done, at: row.at });
      result.dailyCompletions++;
    } catch {
      result.failed++;
    }
  }

  const nudgeIds = new Map<string, string>();
  /* A nudge linked to Water holds health data, so it needs the same consent as health records. */
  const unwanted = new Set(
    (plain.nudges ?? []).flatMap((row) => (row.water && !current.healthConsented ? row.id : [])),
  );
  if (unwanted.size) result.healthOff = true;
  for (const row of plain.nudges ?? []) {
    if (unwanted.has(row.id)) continue;
    const same = current.nudges?.find(
      (n) => n.id === row.id || (n.createdAt === row.createdAt && n.title === row.title),
    );
    if (same) {
      nudgeIds.set(row.id, same.id);
      continue;
    }
    try {
      if (!api.saveNudge) throw new Error(t("backup.nudgeUnavailable"));
      const saved = await api.saveNudge(row);
      nudgeIds.set(row.id, saved.id);
      result.nudges++;
    } catch {
      result.failed++;
    }
  }
  for (const event of plain.nudgeCheckIns ?? []) {
    if (unwanted.has(event.nudgeId)) continue;
    const nudgeId = nudgeIds.get(event.nudgeId);
    try {
      if (!nudgeId || !api.restoreNudgeCheckIn) throw new Error(t("backup.nudgeUnavailable"));
      await api.restoreNudgeCheckIn({ ...event, nudgeId });
      result.nudgeCheckIns++;
    } catch {
      result.failed++;
    }
  }

  /* Consent is asked for on the page, never taken from a file. An account has one body profile,
     so the backup's is used only when there is none yet. */
  const existingHealth = new Set((current.health ?? []).map((r) => r.id));
  const hasProfile = (current.health ?? []).some((r) => r.data.k === "profile");
  const health = (plain.health ?? []).filter(
    (r) => !existingHealth.has(r.id) && !(hasProfile && r.data.k === "profile"),
  );
  if (health.length && !current.healthConsented) result.healthOff = true;
  else if (health.length) {
    try {
      if (!api.restoreHealth) throw new Error(t("backup.healthLoading"));
      await api.restoreHealth(health);
      result.health = health.length;
    } catch {
      result.failed += health.length;
    }
  }

  if (plain.settings) {
    try {
      await restoreSettings(plain.settings, api);
      result.settings = true;
    } catch {
      result.failed++;
    }
  }

  return result;
}

/** Apply the backup's account/profile preferences via the update APIs. */
async function restoreSettings(settings: BackupSettings, api: BackupRestoreApi): Promise<void> {
  const userPatch = {
    codename: settings.codename,
    notifyEmail: settings.notifyEmail,
    timezone: settings.timezone,
    emailRemindersEnabled: settings.emailRemindersEnabled,
    budgetAlertsEnabled: settings.budgetAlertsEnabled,
    notifyChannel: settings.notifyChannel,
    reflectTimes: settings.reflectTimes,
  };
  if (api.updateUser && Object.values(userPatch).some((v) => v !== undefined)) {
    await api.updateUser(userPatch);
  }

  const { tourPreference, toursSeen, accent, surface } = settings;
  /* Older backups can name retired views (7.0.0 "suggestions"); the profile
     schema rejects unknown ids, which would drop the whole patch. */
  const isView = (id: string): id is ViewId => VIEW_IDS.includes(id as ViewId);
  const navTabs = settings.navTabs?.filter(isView);
  const profilePatch = {
    tourPreference,
    toursSeen,
    accent,
    surface,
    navTabs: navTabs?.length === TAB_SLOTS ? navTabs : undefined,
    navOrder: settings.navOrder?.filter(isView),
    startView: settings.startView && isView(settings.startView) ? settings.startView : undefined,
  };
  if (api.updateProfile && Object.values(profilePatch).some((v) => v !== undefined)) {
    await api.updateProfile(profilePatch);
  }

  if (api.updateConsent && settings.analyticsOptedIn !== undefined) {
    await api.updateConsent(settings.analyticsOptedIn);
  }
}
