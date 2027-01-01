import { AUTH_BRAND } from "@/lib/auth-message";
import { apiErrorText } from "@/lib/i18n";
import { HEALTH_NOTICE_VERSION } from "@/lib/legal";
import type { Account, FinancialWallet, ViewId } from "./types";
import type {
  CapitalPlanWire,
  CategoriesWire,
  DailyCompletionWire,
  DailyRoutineWire,
  EventWire,
  ExpenseWire,
  HealthRecordWire,
  NudgeBody,
  NudgeCheckInWire,
  NudgeWire,
  TodoListWire,
  VehicleFillWire,
  VehicleWire,
  WalletWire,
} from "@/frontend/lib/crypto/codec";
import { getCipherCache, putCipherCache } from "@/frontend/lib/pwa/cipher-cache";
import { identityStorage } from "@/frontend/auth/lib/identity-storage";
import type { ReflectTimes } from "@/lib/daily";
import type { NotifyChannel } from "@/lib/notify-channel";
import type { TourPreference } from "@/schemas/profile";
import { ApiError } from "@/frontend/lib/net/api-error";
import { isOfflineFailure } from "@/frontend/lib/net/offline-failure";
import { connectivity } from "@/frontend/lib/net/connectivity";

export { ApiError };

type ApiProfile = {
  id: string;
  currentMonth: string;
  /* Onboarding answer and the tours already shown. Server-side so the choice
     follows the user across devices instead of dying with localStorage. */
  tourPreference: TourPreference;
  toursSeen: string[];
  /* Version of the Terms this account has accepted; undefined = never. */
  termsVersion?: string;
  /* Accent color pick; undefined = default "azure". */
  accent?: string;
  /* Base surface pick; undefined = default "bone". */
  surface?: string;
  /* Custom nav layout; undefined = never customized, use the built-in defaults. */
  navTabs?: ViewId[];
  navOrder?: ViewId[];
  /* Page Hushkeibo opens on; undefined = never chose (phones: first favorite, else Home). */
  startView?: ViewId;
  /* ISO timestamp of profile creation. */
  createdAt: string;
};

export type ApiSession = {
  id: string;
  device: string;
  ip?: string;
  current: boolean;
  createdAt: string;
  lastSeenAt: string;
};

type ApiUser = {
  id: string;
  address: string;
  codename: string;
  notifyEmail?: string;
  /* The last address confirmed with a code; mail goes out only while it equals notifyEmail. */
  verifiedEmail?: string;
  timezone?: string;
  emailRemindersEnabled?: boolean;
  budgetAlertsEnabled?: boolean;
  /* Reminder and alert delivery; undefined = never asked. */
  notifyChannel?: NotifyChannel;
  /* When Reflections pushes a quest; undefined = the default times. */
  reflectTimes?: ReflectTimes;
  /* ISO timestamp set only by the manual grant script; undefined = not a supporter. */
  supporterSince?: string;
};

type ApiConsent = {
  id: string;
  analyticsOptedIn?: boolean;
  /** Version of the health notice agreed to; undefined = health data is off. */
  healthVersion?: string;
  updatedAt: string;
};

export type ReadOptions = { fresh?: boolean };

function readOptions(options?: ReadOptions): RequestInit {
  return options?.fresh ? { cache: "no-store" } : {};
}

type RequestOptions = Omit<RequestInit, "body"> & { body?: unknown };

/** Paths safe to serve from the IndexedDB ciphertext read cache when offline. */
const CACHEABLE_GET_PREFIXES = [
  "/wallets",
  "/categories",
  "/expenses",
  "/events",
  "/todo-lists",
  "/profile",
  "/vehicles",
  "/users",
  "/capital-plans",
  "/daily",
  "/nudges",
  "/consent",
  "/health-records",
];

/** Whether a GET path may fall back to the local ciphertext cache. */
function isCacheableGet(path: string, method: string): boolean {
  if (method !== "GET") return false;
  return CACHEABLE_GET_PREFIXES.some(
    (p) => path === p || path.startsWith(`${p}?`) || path.startsWith(`${p}/`),
  );
}

/* A stuck request used to hang the UI on the loading spinner indefinitely —
   no timeout anywhere in this file. */
const REQUEST_TIMEOUT_MS = 20_000;

/**
 * Low-level fetch/timeout/ApiError plumbing, with no cache fallback — shared
 * by `request()` below and the offline write queue's drain loop
 * (`@/frontend/lib/sync/engine.ts`), so the queue doesn't duplicate this and
 * inherits the same connectivity observation for free.
 */
export async function apiFetch<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { body, headers, signal, ...rest } = opts;
  const method = (rest.method ?? (body !== undefined ? "POST" : "GET")).toUpperCase();

  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...rest,
      method,
      credentials: "include",
      signal: signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if (
      err instanceof TypeError ||
      (err instanceof DOMException && (err.name === "AbortError" || err.name === "TimeoutError"))
    ) {
      connectivity.observe("network-failure");
    }
    throw err;
  }
  /* Any response at all — even a non-2xx one — proves the network reached
     the server, which is worth more than the stale `navigator.onLine`. */
  connectivity.observe("reached-server");

  if (!res.ok) {
    const payload = (await res.json().catch(() => ({}))) as { error?: string };
    const retryHeader = res.headers.get("Retry-After");
    const retryAfterMs = retryHeader ? Number(retryHeader) * 1000 : undefined;
    throw new ApiError(
      res.status,
      apiErrorText(payload.error ?? res.statusText),
      Number.isFinite(retryAfterMs) && retryAfterMs! > 0 ? retryAfterMs : undefined,
    );
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** `fetcher` replaces the single call for a list that is cached whole but fetched in pages. */
async function request<T>(
  path: string,
  opts: RequestOptions = {},
  fetcher: () => Promise<T> = () => apiFetch<T>(path, opts),
): Promise<T> {
  const { body } = opts;
  const method = (opts.method ?? (body !== undefined ? "POST" : "GET")).toUpperCase();
  const address = identityStorage.session();

  // A known offline read should not spend twenty seconds waiting for a failed fetch.
  if (
    !connectivity.isOnline() &&
    opts.cache !== "no-store" &&
    address &&
    isCacheableGet(path, method)
  ) {
    const cached = await getCipherCache<T>(address, path);
    if (cached != null) return cached;
  }

  try {
    const json = await fetcher();
    if (address && isCacheableGet(path, method)) {
      void putCipherCache(address, path, json);
    }
    return json;
  } catch (err) {
    /* Serve a warm ciphertext copy for: real network failure, offline, a
       timed-out/aborted request, a rate limit, or a server error — none of
       those mean the data changed, so a stale read beats blanking the whole
       app. A 401/403/404 means the request itself is wrong and must not be
       papered over with cache. */
    if (
      opts.cache !== "no-store" &&
      address &&
      isCacheableGet(path, method) &&
      isOfflineFailure(err)
    ) {
      const cached = await getCipherCache<T>(address, path);
      if (cached != null) return cached;
    }
    throw err;
  }
}

export const api = {
  auth: {
    challenge(address: string) {
      return request<{ message: string; nonce: string; expiresAt: string; uri: string }>(
        "/auth/challenge",
        { method: "POST", body: { address, brand: AUTH_BRAND } },
      );
    },
    verify(body: { address: string; message: string; signature: string }) {
      return request<{ account: Account; session: ApiSession }>("/auth/verify", {
        method: "POST",
        body,
      });
    },
    deleteAccount(body: { address: string; message: string; signature: string }) {
      return request<{ ok: boolean }>("/auth/delete-account", { method: "POST", body });
    },
    me() {
      return request<{ account: Account; session: ApiSession | null }>("/auth/me");
    },
    logout() {
      return request<{ ok: boolean }>("/auth/logout", { method: "POST" });
    },
    sessions() {
      return request<{ sessions: ApiSession[] }>("/auth/sessions");
    },
    revokeSession(id: string) {
      return request<{ ok: boolean }>(`/auth/sessions/${id}`, { method: "DELETE" });
    },
    revokeOtherSessions() {
      return request<{ ok: boolean }>("/auth/sessions", { method: "DELETE" });
    },
    clearAll() {
      return request<{ ok: boolean; cleared: string[] }>("/auth/clear", { method: "POST" });
    },
  },

  users: {
    upsert(body: { address: string; codename: string }) {
      return request<{ user: ApiUser }>("/users", {
        method: "POST",
        body,
      });
    },
    me() {
      return request<{ user: ApiUser }>("/users/me");
    },
    updateMe(body: {
      codename?: string;
      notifyEmail?: string;
      timezone?: string;
      emailRemindersEnabled?: boolean;
      budgetAlertsEnabled?: boolean;
      notifyChannel?: NotifyChannel;
      reflectTimes?: ReflectTimes;
    }) {
      return request<{ user: ApiUser }>("/users/me", { method: "PATCH", body });
    },
    sendEmailCode() {
      return request<{ ok: boolean }>("/users/me/email-code", { method: "POST" });
    },
    verifyEmail(code: string) {
      return request<{ ok: boolean }>("/users/me/email-verify", { method: "POST", body: { code } });
    },
  },

  push: {
    publicKey() {
      return request<{ key: string | null }>("/push/public-key");
    },
    subscribe(body: { endpoint: string; keys: { p256dh: string; auth: string } }) {
      return request<{ ok: boolean }>("/push/subscribe", { method: "POST", body });
    },
    unsubscribe(endpoint: string) {
      return request<{ ok: boolean; removed: number }>("/push/subscribe", {
        method: "DELETE",
        body: { endpoint },
      });
    },
  },

  consent: {
    get(options?: ReadOptions) {
      return request<{ consent: ApiConsent }>("/consent", readOptions(options));
    },
    update(analyticsOptedIn: boolean) {
      return request<{ consent: ApiConsent }>("/consent", {
        method: "PATCH",
        body: { analyticsOptedIn },
      });
    },
    agreeHealth() {
      return request<{ consent: ApiConsent }>("/consent/health", {
        method: "PUT",
        body: { version: HEALTH_NOTICE_VERSION, adult: true },
      });
    },
    /** Also deletes every health record on the server. */
    withdrawHealth() {
      return request<{ consent: ApiConsent }>("/consent/health", { method: "DELETE" });
    },
  },

  profile: {
    get() {
      return request<{ profile: ApiProfile }>("/profile");
    },
    update(
      body: Partial<
        Pick<
          ApiProfile,
          | "currentMonth"
          | "tourPreference"
          | "toursSeen"
          | "termsVersion"
          | "accent"
          | "surface"
          | "navTabs"
          | "navOrder"
          | "startView"
        >
      >,
    ) {
      return request<{ profile: ApiProfile }>("/profile", { method: "PATCH", body });
    },
  },

  wallets: {
    list(options?: ReadOptions) {
      return request<{ wallets: WalletWire[] }>(
        options?.fresh ? "/wallets?readOnly=true" : "/wallets",
        readOptions(options),
      );
    },
    create(
      body:
        | { currency: string; fundingMode?: string; enc: 1; payload: string }
        | Record<string, unknown>,
    ) {
      return request<{ wallet: WalletWire }>("/wallets", { method: "POST", body });
    },
    update(
      id: string,
      body:
        | Partial<Pick<FinancialWallet, "currency" | "fundingMode" | "isDefault">>
        | Record<string, unknown>,
    ) {
      return request<{ wallet: WalletWire }>(`/wallets/${id}`, { method: "PATCH", body });
    },
    updateBudgets(id: string, body: { enc: 1; payload: string }) {
      return request<{ wallet: WalletWire }>(`/wallets/${id}/budgets`, {
        method: "PUT",
        body,
      });
    },
    remove(id: string) {
      return request<{ ok: boolean }>(`/wallets/${id}`, { method: "DELETE" });
    },
  },

  categories: {
    list(options?: ReadOptions) {
      return request<CategoriesWire>("/categories", readOptions(options));
    },
    update(body: { enc: 1; payload: string }) {
      return request<{ enc: 1; payload: string }>("/categories", {
        method: "PUT",
        body,
      });
    },
  },

  expenses: {
    list(
      query?: {
        month?: string;
        from?: string;
        to?: string;
        limit?: number;
        before?: string;
        beforeId?: string;
        recurring?: boolean;
        walletId?: string;
        kind?: "expense" | "income";
      },
      options?: ReadOptions,
    ) {
      const params = new URLSearchParams();
      if (query?.month) params.set("month", query.month);
      if (query?.from) params.set("from", query.from);
      if (query?.to) params.set("to", query.to);
      if (query?.limit != null) params.set("limit", String(query.limit));
      if (query?.before) params.set("before", query.before);
      if (query?.beforeId) params.set("beforeId", query.beforeId);
      if (query?.recurring !== undefined) params.set("recurring", String(query.recurring));
      if (query?.walletId) params.set("walletId", query.walletId);
      if (query?.kind) params.set("kind", query.kind);
      const qs = params.toString();
      return request<{
        expenses: ExpenseWire[];
        hasMore?: boolean;
        nextBefore?: string | null;
        nextBeforeId?: string | null;
      }>(`/expenses${qs ? `?${qs}` : ""}`, readOptions(options));
    },
    create(body: Record<string, unknown>) {
      return request<{ expense: ExpenseWire }>("/expenses", { method: "POST", body });
    },
    update(id: string, body: Record<string, unknown>) {
      return request<{
        expense: ExpenseWire;
        deletedIds?: string[];
        endedIds?: string[];
      }>(`/expenses/${id}`, { method: "PATCH", body });
    },
    remove(id: string, opts?: { scope?: "this" | "future" | "all"; fromDate?: string }) {
      const params = new URLSearchParams();
      if (opts?.scope) params.set("scope", opts.scope);
      if (opts?.fromDate) params.set("fromDate", opts.fromDate);
      const qs = params.toString();
      return request<{ ok: boolean; deletedIds?: string[]; skippedId?: string }>(
        `/expenses/${id}${qs ? `?${qs}` : ""}`,
        { method: "DELETE" },
      );
    },
  },

  events: {
    list(
      query?: {
        month?: string;
        from?: string;
        to?: string;
        limit?: number;
        before?: string;
        beforeId?: string;
      },
      options?: ReadOptions,
    ) {
      const params = new URLSearchParams();
      if (query?.month) params.set("month", query.month);
      if (query?.from) params.set("from", query.from);
      if (query?.to) params.set("to", query.to);
      if (query?.limit != null) params.set("limit", String(query.limit));
      if (query?.before) params.set("before", query.before);
      if (query?.beforeId) params.set("beforeId", query.beforeId);
      const qs = params.toString();
      return request<{
        events: EventWire[];
        hasMore?: boolean;
        nextBefore?: string | null;
        nextBeforeId?: string | null;
      }>(`/events${qs ? `?${qs}` : ""}`, readOptions(options));
    },
    create(body: Record<string, unknown>) {
      return request<{ event: EventWire }>("/events", { method: "POST", body });
    },
    update(id: string, body: Record<string, unknown>) {
      return request<{ event: EventWire }>(`/events/${id}`, { method: "PATCH", body });
    },
    remove(id: string, opts?: { scope?: "this" | "future" | "all"; fromDate?: string }) {
      const params = new URLSearchParams();
      if (opts?.scope) params.set("scope", opts.scope);
      if (opts?.fromDate) params.set("fromDate", opts.fromDate);
      const qs = params.toString();
      return request<{ ok: boolean; deleted?: boolean; event?: EventWire }>(
        `/events/${id}${qs ? `?${qs}` : ""}`,
        { method: "DELETE" },
      );
    },
  },

  todoLists: {
    list(options?: ReadOptions) {
      return request<{ todoLists: TodoListWire[] }>("/todo-lists", readOptions(options));
    },
    create(body: { enc: 1; payload: string }) {
      return request<{ todoList: TodoListWire }>("/todo-lists", { method: "POST", body });
    },
    update(id: string, body: { enc: 1; payload: string }) {
      return request<{ todoList: TodoListWire }>(`/todo-lists/${id}`, { method: "PATCH", body });
    },
    remove(id: string) {
      return request<{ ok: boolean }>(`/todo-lists/${id}`, { method: "DELETE" });
    },
  },

  daily: {
    routines: {
      list(options?: ReadOptions) {
        return request<{ routines: DailyRoutineWire[] }>("/daily/routines", readOptions(options));
      },
      create(body: { id?: string; enc: 1; payload: string }) {
        return request<{ routine: DailyRoutineWire }>("/daily/routines", { method: "POST", body });
      },
      update(
        id: string,
        body: {
          enc: 1;
          payload: string;
          reminder?: import("@/lib/daily-reminder").DailyReminder | null;
          quest?: DailyRoutineWire["quest"];
        },
      ) {
        return request<{ routine: DailyRoutineWire }>(`/daily/routines/${id}`, {
          method: "PATCH",
          body,
        });
      },
    },
    completions: {
      list(options?: ReadOptions) {
        return request<{ completions: DailyCompletionWire[] }>(
          "/daily/completions",
          readOptions(options),
          async () => {
            const completions: DailyCompletionWire[] = [];
            let after: string | null | undefined;
            do {
              const page: { completions: DailyCompletionWire[]; after?: string | null } =
                await apiFetch(
                  `/daily/completions?paged=1${after ? `&after=${after}` : ""}`,
                  readOptions(options),
                );
              completions.push(...page.completions);
              after = page.after;
            } while (after);

            return { completions };
          },
        );
      },
      put(body: {
        routineId: string;
        period: string;
        enc: 1;
        payload: string;
        reminderDone?: boolean;
      }) {
        return request<{ completion: DailyCompletionWire }>("/daily/completions", {
          method: "PUT",
          body,
        });
      },
    },
  },

  nudges: {
    get(id: string, options?: ReadOptions) {
      return request<{ nudge: NudgeWire }>(`/nudges/${id}`, readOptions(options));
    },
    /** One nudge's history, in pages as large as the server gives. */
    checkIns(
      id: string,
      filters: { month?: string; day?: string; cursor?: string } = {},
      options?: ReadOptions,
    ) {
      const query = new URLSearchParams(
        Object.entries({ limit: "500", ...filters }).filter(
          (entry): entry is [string, string] => entry[1] !== undefined,
        ),
      );
      return request<{ events: NudgeCheckInWire[]; cursor: string | null }>(
        `/nudges/${id}/check-ins?${query}`,
        readOptions(options),
      );
    },
    restoreCheckIn(event: NudgeCheckInWire) {
      return request(`/nudges/${event.nudgeId}/check-ins/${event.id}`, {
        method: "PUT",
        body: event,
      });
    },
    rekeyCheckIn(event: NudgeCheckInWire) {
      return request(`/nudges/${event.nudgeId}/check-ins/${event.id}`, {
        method: "PATCH",
        body: { enc: event.enc, payload: event.payload },
      });
    },
    list(options?: ReadOptions) {
      return request<{ nudges: NudgeWire[] }>("/nudges", readOptions(options));
    },
    update(id: string, body: NudgeBody) {
      return request<{ nudge: NudgeWire }>(`/nudges/${id}`, { method: "PATCH", body });
    },
    remove(id: string) {
      return request(`/nudges/${id}`, { method: "DELETE" });
    },
  },

  health: {
    /** Every record, in one cached answer. The cursor is an id, so a page can never skip a row. */
    list(options?: ReadOptions) {
      return request<{ records: HealthRecordWire[] }>(
        "/health-records",
        readOptions(options),
        async () => {
          const records: HealthRecordWire[] = [];
          let after: string | null = null;
          do {
            const page: { records: HealthRecordWire[]; after: string | null } = await apiFetch(
              `/health-records${after ? `?after=${after}` : ""}`,
              readOptions(options),
            );
            records.push(...page.records);
            after = page.after;
          } while (after);

          return { records };
        },
      );
    },
    /** Write many records, in requests small enough for the server's body limit. */
    async putAll(records: HealthRecordWire[]) {
      let batch: HealthRecordWire[] = [];
      let size = 0;
      for (const [i, record] of records.entries()) {
        batch.push(record);
        size += record.payload.length;
        if (batch.length < 200 && size < 1_000_000 && i < records.length - 1) continue;
        await request<{ ok: boolean }>("/health-records", {
          method: "PUT",
          body: { records: batch },
        });
        batch = [];
        size = 0;
      }
    },
  },

  capitalPlans: {
    list(options?: ReadOptions) {
      return request<{ capitalPlans: CapitalPlanWire[] }>("/capital-plans", readOptions(options));
    },
    create(body: { enc: 1; payload: string }) {
      return request<{ capitalPlan: CapitalPlanWire }>("/capital-plans", { method: "POST", body });
    },
    update(id: string, body: { enc: 1; payload: string }) {
      return request<{ capitalPlan: CapitalPlanWire }>(`/capital-plans/${id}`, {
        method: "PATCH",
        body,
      });
    },
    remove(id: string) {
      return request<{ ok: boolean }>(`/capital-plans/${id}`, { method: "DELETE" });
    },
  },

  vehicles: {
    list(options?: ReadOptions) {
      return request<{ vehicles: VehicleWire[] }>("/vehicles", readOptions(options));
    },
    create(body: { type: string; enc: 1; payload: string }) {
      return request<{ vehicle: VehicleWire }>("/vehicles", { method: "POST", body });
    },
    update(id: string, body: { type?: string; enc: 1; payload: string }) {
      return request<{ vehicle: VehicleWire }>(`/vehicles/${id}`, { method: "PATCH", body });
    },
    remove(id: string) {
      return request<{ ok: boolean }>(`/vehicles/${id}`, { method: "DELETE" });
    },
    fills: {
      list(
        params: { vehicleId?: string; limit?: number; before?: string; beforeId?: string } = {},
        options?: ReadOptions,
      ) {
        const qs = new URLSearchParams();
        if (params.vehicleId) qs.set("vehicleId", params.vehicleId);
        if (params.limit) qs.set("limit", String(params.limit));
        if (params.before) qs.set("before", params.before);
        if (params.beforeId) qs.set("beforeId", params.beforeId);
        const suffix = qs.toString() ? `?${qs.toString()}` : "";
        return request<{
          fills: VehicleFillWire[];
          hasMore: boolean;
          nextBefore: string | null;
          nextBeforeId: string | null;
        }>(`/vehicles/fills${suffix}`, readOptions(options));
      },
      create(body: {
        vehicleId: string;
        date: string;
        partial: boolean;
        expenseId?: string;
        enc: 1;
        payload: string;
      }) {
        return request<{ fill: VehicleFillWire }>("/vehicles/fills", { method: "POST", body });
      },
      update(
        id: string,
        body: {
          vehicleId?: string;
          date?: string;
          partial?: boolean;
          expenseId?: string | null;
          enc: 1;
          payload: string;
        },
      ) {
        return request<{ fill: VehicleFillWire }>(`/vehicles/fills/${id}`, {
          method: "PATCH",
          body,
        });
      },
      remove(id: string) {
        return request<{ ok: boolean }>(`/vehicles/fills/${id}`, { method: "DELETE" });
      },
    },
  },

  fx: {
    latest(base: string, options?: ReadOptions) {
      return request<{
        base: string;
        rates: Record<string, number>;
        fetchedAt: number;
        cached: boolean;
      }>(`/fx/latest/${encodeURIComponent(base)}`, readOptions(options));
    },
  },

  budgetAlerts: {
    notify(body: {
      walletId: string;
      walletName?: string;
      month: string;
      alerts: Array<{
        categoryId: string;
        categoryName: string;
        spent: number;
        budget: number;
        level: "warning" | "exceeded";
        currency?: string;
      }>;
    }) {
      return request<{ ok: boolean; sent: number; skipped: number; errors: string[] }>(
        "/budget-alerts",
        { method: "POST", body },
      );
    },
  },
};
