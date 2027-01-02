import { useT } from "@/frontend/lib/hooks/useT";
import { AccountMenu } from "@/frontend/auth";
import { allowsEmail, verifiedEmail } from "@/lib/notify-channel";
import { AnalyticsGate } from "@/frontend/components/AnalyticsGate";
import { setConsent } from "@/frontend/auth/lib/consent";
import {
  SetupPreferencesModal,
  type SetupNeeds,
} from "@/frontend/auth/components/SetupPreferencesModal";
import { TourWelcomeModal } from "@/frontend/auth/components/TourWelcomeModal";
import { keepUnlockedChosen } from "@/frontend/lib/crypto/unlock-persist";
import { connectivity } from "@/frontend/lib/net/connectivity";

import type { LedgerBackupPlain } from "@/frontend/auth/lib/encrypted-backup";
import type { ExpenseImportRow } from "@/frontend/auth/lib/import";
import { loadEventsBackup } from "@/frontend/auth/lib/backup-history";
import type { EventImportRow } from "@/frontend/auth/lib/import-events";
import type { TodoImportList } from "@/frontend/auth/lib/import-todos";
import { restoreBackupToLedger } from "@/frontend/auth/lib/restore-backup";
import { useEnter, useRevealMotion, useStagger } from "@/frontend/lib/animate";
import { smoothScroll } from "@/frontend/lib/smooth-scroll";
import { playEntrance } from "@/lib/animation";
import { MOTION } from "@/lib/motion";
import { armSyncTriggers, drainOutbox } from "@/frontend/lib/sync/engine";
import { LoadingBloom } from "@/frontend/components/LoadingBloom";
import { OfflineBanner } from "@/frontend/components/OfflineBanner";
import { toast } from "@/frontend/lib/feedback";
import { renewPush } from "@/frontend/lib/push/subscribe";
import { useLifeScore } from "@/frontend/lib/hooks/useLifeScore";
import { BrandLink, MegaMenu, Sidebar, TabBar } from "@/frontend/components/Navigation";
import { LevelPanel } from "@/frontend/components/LevelPanel";
import { DailyHomePanel } from "@/frontend/components/DailyHomePanel";
import { SearchRevealContext } from "@/frontend/lib/search/reveal";
import type { SearchTarget } from "@/frontend/lib/search/model";
import type { SearchHistory } from "@/frontend/lib/search/documents";
import { PageSearch } from "@/frontend/components/PageSearch";
import { resolveStartView, useJournalNavigation } from "@/frontend/lib/journal-navigation";
import { ThemeToggle } from "@/frontend/components/ThemeToggle";
import { WalletManageModal, WalletSwitcher } from "@/frontend/components/Wallets";
import { AddExpenseModal, Icon, MonthSwitcher } from "@/frontend/components/ui";
import { CURRENT_MONTH_KEY, MONTHS, TODAY_ISO } from "@/frontend/lib/data";
import { VIEW_CONTROLS, navLabel, resolveNav } from "@/frontend/lib/nav";
import { releaseHoldForOccurrence, restoreHoldForOccurrence } from "@/frontend/lib/envelope-holds";
import { api, ApiError } from "@/frontend/lib/api";
import { useLedger } from "@/frontend/lib/hooks/useLedger";
import { useTheme } from "@/frontend/lib/hooks/useTheme";
import { useLedgerTour, type TourKind } from "@/frontend/lib/tour";
import type { AccentName, SurfaceName } from "@/frontend/lib/theme";
import { useWhatsNew } from "@/frontend/lib/whats-new";
import type {
  Account,
  CapitalItem,
  CapitalPlan,
  Category,
  Expense,
  FuelFill,
  LedgerEvent,
  Vehicle,
  VehicleService,
  ViewId,
} from "@/frontend/lib/types";
import { VEHICLE_TYPES } from "@/frontend/lib/fuelInsights";
import {
  Budgets as BudgetsView,
  Insights,
  Overview,
  Recurring,
  Transactions,
} from "@/frontend/views";
import type { Piggy, Piglet } from "@/frontend/lib/piggies";
/* Type-only — lets the FAB call each view's imperative "open add" handle
   without pulling either module into the eager bundle. */
import type { CapitalsHandle } from "@/frontend/views/Capitals";
import type { DailyHandle } from "@/frontend/views/Daily";
import type { ExerciseHandle } from "@/frontend/views/Exercise";
import type { FoodsHandle } from "@/frontend/views/Foods";
import type { MealsHandle } from "@/frontend/views/Meals";
import type { NudgeHandle } from "@/frontend/views/Nudge";
import { NEW_WATER_NUDGE } from "@/lib/nudge";
import { NEW_LINKED_ROUTINE } from "@/lib/workout-link";
import type { ReflectionsHandle } from "@/frontend/views/Reflections";
import type { CategoriesHandle } from "@/frontend/views/Categories";
import type { TodoListViewHandle } from "@/frontend/views/TodoList";
import { serviceName } from "@/frontend/lib/vehicle-services";
import { moveEventTo } from "@/lib/schedule";
import { VIEW_IDS } from "@/lib/views";
import type { VehiclesHandle } from "@/frontend/views/Vehicles";
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

/* Schedule and its EventModal share one file — deferring both keeps the
   calendar/reminder logic out of the initial bundle for anyone who never
   opens Schedule or adds an event straight from Overview's quick-add. */
const Schedule = lazy(() =>
  import("@/frontend/views/Schedule").then((m) => ({ default: m.Schedule })),
);
const WhatsNewModal = lazy(() =>
  import("@/frontend/auth/components/WhatsNewModal").then((m) => ({ default: m.WhatsNewModal })),
);
const EventModal = lazy(() =>
  import("@/frontend/views/Schedule").then((m) => ({ default: m.EventModal })),
);

/* Own-file views, deferred until first opened — cuts their deps (mermaid, etc) from the initial load. */
const CategoriesView = lazy(() =>
  import("@/frontend/views/Categories").then((m) => ({ default: m.Categories })),
);
const DailyView = lazy(() => import("@/frontend/views/Daily").then((m) => ({ default: m.Daily })));
const ReflectionsView = lazy(() =>
  import("@/frontend/views/Reflections").then((m) => ({ default: m.Reflections })),
);
const NudgeView = lazy(() => import("@/frontend/views/Nudge").then((m) => ({ default: m.Nudge })));
const MealsView = lazy(() => import("@/frontend/views/Meals").then((m) => ({ default: m.Meals })));
const FoodsView = lazy(() => import("@/frontend/views/Foods").then((m) => ({ default: m.Foods })));
const ExerciseView = lazy(() =>
  import("@/frontend/views/Exercise").then((m) => ({ default: m.Exercise })),
);
const ProgressView = lazy(() =>
  import("@/frontend/views/Progress").then((m) => ({ default: m.Progress })),
);
const HealthGate = lazy(() =>
  import("@/frontend/components/health/HealthGate").then((m) => ({ default: m.HealthGate })),
);
const TodoListView = lazy(() =>
  import("@/frontend/views/TodoList").then((m) => ({ default: m.TodoListView })),
);
const Calculator = lazy(() =>
  import("@/frontend/views/Calculator").then((m) => ({ default: m.Calculator })),
);
const Piggies = lazy(() =>
  import("@/frontend/views/Piggies").then((m) => ({ default: m.Piggies })),
);
const Capitals = lazy(() =>
  import("@/frontend/views/Capitals").then((m) => ({ default: m.Capitals })),
);
const Vehicles = lazy(() =>
  import("@/frontend/views/Vehicles").then((m) => ({ default: m.Vehicles })),
);
const Transparency = lazy(() =>
  import("@/frontend/views/Transparency").then((m) => ({ default: m.Transparency })),
);

/*
 * LedgerApp — authenticated app shell
 * ───────────────────────────────────
 * Journal shell: shared mega menu across screen sizes,
 * topbar + scrollable view, and each page's main action beside its title. Hosts
 * the global modals (expense, wallet management, event).
 */

type LedgerAppProps = {
  account: Account;
  onSignOut: () => void;
  signingOut?: boolean;
};

/** Animated page title; remounts when `view` changes so enter motion replays. */
function PageTitle({ view }: { view: ViewId }) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEnter(titleRef, { y: 8, duration: MOTION.page });

  return (
    <h1 ref={titleRef} className="page-title" tabIndex={-1} data-tour={`tour-nav-${view}`}>
      {navLabel(view)}
    </h1>
  );
}

/** Mount with the ready route, after any Suspense fallback has resolved. */
function JournalViewContent({
  view,
  noteLoaded,
  children,
}: {
  view: ViewId;
  noteLoaded: (id: ViewId) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    noteLoaded(view);
    if (document.documentElement.classList.contains("hushkeibo-route-transition")) return;
    return playEntrance(element, { preset: "fade-in", duration: MOTION.page, opacity: 0.84 });
  }, [noteLoaded, view]);
  useRevealMotion(ref, view);
  return <div ref={ref}>{children}</div>;
}

/** Phones, upright or sideways: the page title scrolls with the page instead of taking header height. */
const COMPACT_HEADER = "(max-width: 639px), (max-height: 480px)";

export function LedgerApp({ account, onSignOut, signingOut = false }: LedgerAppProps) {
  const t = useT();
  const [compactHeader, setCompactHeader] = useState(
    () => typeof window !== "undefined" && window.matchMedia(COMPACT_HEADER).matches,
  );
  useEffect(() => {
    const media = window.matchMedia(COMPACT_HEADER);
    const update = () => setCompactHeader(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    void renewPush();
  }, [account.address]);

  const ledger = useLedger(account.address);
  const lifeScore = useLifeScore(
    account.address,
    ledger.daily,
    ledger.nudges,
    ledger.health,
    ledger.isLoading || ledger.usedSubIds === null ? null : ledger.allExpenses,
    ledger.categoryIndex,
  );
  const liveExpenseIds = useMemo(
    () => new Set(ledger.allExpenses.map((e) => e.id)),
    [ledger.allExpenses],
  );
  const { view, setView, noteLoaded } = useJournalNavigation();
  const masthead = useRef<HTMLDivElement>(null);
  useStagger(masthead, ".tb-actions > .icon-btn", {
    duration: MOTION.page,
    y: -6,
  });
  const [modal, setModal] = useState<
    | Expense
    | {
        add: true;
        eventId?: string;
        date?: string;
        note?: string;
        sub?: string;
        kind?: "expense" | "income";
        amount?: number;
        /** Piggy-withdraw mode: subId → balance, locks the form to withdrawing from these. */
        withdrawFrom?: Record<string, number>;
        title?: string;
        /** Vehicle service this payment is for, linked once saved. */
        serviceId?: string;
      }
    | null
  >(null);
  /** Set while the AddExpenseModal is open to log a capital plan item's payment. */
  const [capitalLogTarget, setCapitalLogTarget] = useState<{
    plan: CapitalPlan;
    item: CapitalItem;
  } | null>(null);
  /** Set while the AddExpenseModal is open to log a fuel fill's payment. */
  const [fillLogTarget, setFillLogTarget] = useState<{ vehicle: Vehicle; fill: FuelFill } | null>(
    null,
  );
  const [evModal, setEvModal] = useState<
    | LedgerEvent
    | {
        add: true;
        date: string;
        /** Vehicle service being booked: prefills the event, then links to it. */
        service?: { id: string; title: string };
      }
    | null
  >(null);
  const [evOccurrenceIso, setEvOccurrenceIso] = useState<string | undefined>(undefined);
  const [walletModal, setWalletModal] = useState(false);
  const monthInitialized = useRef(false);
  const vehiclesRef = useRef<VehiclesHandle>(null);
  const capitalsRef = useRef<CapitalsHandle>(null);
  const todoListRef = useRef<TodoListViewHandle>(null);
  const dailyRef = useRef<DailyHandle>(null);
  const nudgeRef = useRef<NudgeHandle>(null);
  const reflectionsRef = useRef<ReflectionsHandle>(null);
  const mealsRef = useRef<MealsHandle>(null);
  const foodsRef = useRef<FoodsHandle>(null);
  const exerciseRef = useRef<ExerciseHandle>(null);
  /** The day clicked in Schedule, so the page's Add event action opens on it instead of today. */
  const scheduleDayRef = useRef<string | null>(null);
  const categoriesRef = useRef<CategoriesHandle>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTarget, setSearchTarget] = useState<SearchTarget | null>(null);
  const [searchFill, setSearchFill] = useState<FuelFill | null>(null);
  /** Latched once the start page has been applied, so views never flash the wrong page first. */
  const [landed, setLanded] = useState(false);
  const tourReady = !ledger.isLoading && !ledger.error && !!ledger.profile && landed;
  const { setTourState, tourPreference, toursSeen } = ledger;
  const {
    isLoading: ledgerIsLoading,
    error: ledgerError,
    profile: ledgerProfile,
    setMonth: syncLedgerMonth,
  } = ledger;

  /* Latched so the modal survives its own exit animation: answering flips
     tourPreference off "pending", which would otherwise unmount it mid-fade. */
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const welcomeDue = tourReady && tourPreference === "pending";

  useEffect(() => {
    if (welcomeDue) setWelcomeOpen(true);
  }, [welcomeDue]);

  /* Preferences never set on this account or device, asked once per launch and after the
     welcome. "checking" and an open popup both hold back tours and What's New. */
  const [setup, setSetup] = useState<"checking" | "done" | SetupNeeds>("checking");
  const setupDue = tourReady && !welcomeDue && !welcomeOpen && setup === "checking";

  useEffect(() => {
    if (!setupDue) return;
    /* Nothing can be saved offline, so wait for the next launch. */
    if (!connectivity.isOnline()) {
      setSetup("done");
      return;
    }

    let live = true;
    api.users
      .me()
      .then(({ user }) => {
        if (!live) return;
        /* An address that was never confirmed gets no mail, so ask for its code here too. */
        const unconfirmed =
          allowsEmail(user.notifyChannel) && !!user.notifyEmail?.trim() && !verifiedEmail(user);
        const needs = {
          channel: !user.notifyChannel || unconfirmed,
          login: !keepUnlockedChosen(account.address),
        };
        setSetup(needs.channel || needs.login ? needs : "done");
      })
      .catch(() => {
        if (live) setSetup("done");
      });

    return () => {
      live = false;
    };
  }, [setupDue, account.address]);

  /* Arm the offline write queue's drain triggers once, then try an
     immediate drain on mount (covers "reopened the app while online with
     something still queued from last time"). */
  useEffect(() => {
    armSyncTriggers(() => account.address);
    void drainOutbox(account.address);
  }, [account.address]);

  /* Server profile is the cross-device source of truth for the accent choice;
     mirror it into the ThemeProvider (which also writes the localStorage
     cache the pre-paint bootstrap script reads) whenever it loads or changes
     on another device. */
  const { setAccentName, setSurfaceName } = useTheme();
  const profileAccent = ledgerProfile?.accent as AccentName | undefined;
  useEffect(() => {
    if (profileAccent) setAccentName(profileAccent);
  }, [profileAccent, setAccentName]);

  const profileSurface = ledgerProfile?.surface as SurfaceName | undefined;
  useEffect(() => {
    if (profileSurface) setSurfaceName(profileSurface);
  }, [profileSurface, setSurfaceName]);

  /* Custom nav layout, also account-wide. Undefined fields (never customized)
     fall back to the built-in defaults inside resolveNav. */
  const { sidebarItems, tabItems, moreGroups } = useMemo(
    () => resolveNav(ledgerProfile?.navOrder, ledgerProfile?.navTabs),
    [ledgerProfile?.navOrder, ledgerProfile?.navTabs],
  );

  /* Land on the start page once, before first paint, so the wrong page never
     flashes. A URL hash (links, Back/Forward) always wins; later preference
     changes apply on the next launch and never navigate away from here. */
  useLayoutEffect(() => {
    if (landed || ledgerIsLoading || ledgerError) return;
    const target = resolveStartView(
      window.location.hash,
      ledgerProfile?.startView,
      tabItems[0]![0],
      window.matchMedia("(max-width: 639px)").matches,
    );
    if (target) setView(target, true);
    setLanded(true);
  }, [landed, ledgerIsLoading, ledgerError, ledgerProfile?.startView, tabItems, setView]);

  /* A 401/403 mid-session (expired cookie, revoked session) used to render
     the same "API is down" screen with no way out but a manual reload —
     route it to sign-out instead so the user lands back on AuthScreen. */
  const authErrorStatus = ledgerError instanceof ApiError ? ledgerError.status : undefined;
  useEffect(() => {
    if (authErrorStatus === 401 || authErrorStatus === 403) onSignOut();
  }, [authErrorStatus, onSignOut]);

  /* Accumulates locally as tours finish. Two tours can end back to back —
     the shell tour hands straight off to the current view's — and reading
     `toursSeen` alone would let the second PATCH overwrite the first before
     it had landed. */
  const seenRef = useRef<string[]>(toursSeen);
  if (toursSeen.length > seenRef.current.length) seenRef.current = toursSeen;

  /** Record a tour as shown for this user, on their profile. */
  const markTourSeen = useCallback(
    (kind: TourKind) => {
      if (seenRef.current.includes(kind)) return;

      seenRef.current = [...seenRef.current, kind];
      void setTourState({ toursSeen: seenRef.current }).catch(() => {
        /* A failed write just means the tour is offered again next visit. */
      });
    },
    [setTourState],
  );

  /** The Health pages show only the notice until it is agreed to: no tour, no add button. */
  const healthView = ["meals", "foods", "exercise", "progress"].includes(view);
  const healthOpen = ledger.health.ready && ledger.health.allowed;
  const { startViewTour } = useLedgerTour({
    view,
    ready: tourReady && setup === "done" && (healthOpen || !healthView),
    preference: tourPreference,
    seen: toursSeen,
    onSeen: markTourSeen,
  });

  const {
    open: whatsNewOpen,
    openWhatsNew,
    closeWhatsNew,
  } = useWhatsNew({
    ready: tourReady,
    /* welcomeDue blocks from frame 0 before welcomeOpen latches; welcomeOpen
       keeps the gate closed through the exit animation after the choice. */
    blocked: welcomeOpen || welcomeDue || setup !== "done",
  });

  /** Take the guided walkthrough; the shell tour starts once this lands. */
  const chooseGuidedTour = useCallback(
    () => setTourState({ tourPreference: "guided" }),
    [setTourState],
  );

  /** Explore alone: bank every tour as seen so none of them auto-open. */
  const chooseExploreAlone = useCallback(
    () =>
      setTourState({
        tourPreference: "explore",
        toursSeen: ["shell", ...VIEW_IDS],
      }),
    [setTourState],
  );

  useEffect(() => {
    if (ledgerIsLoading || ledgerError || monthInitialized.current || !ledgerProfile) return;
    monthInitialized.current = true;
    if (ledgerProfile.currentMonth !== CURRENT_MONTH_KEY) {
      syncLedgerMonth(CURRENT_MONTH_KEY);
    }
  }, [ledgerIsLoading, ledgerError, ledgerProfile, syncLedgerMonth]);

  if (ledger.isLoading) {
    return (
      <div className="app app--loading">
        <LoadingBloom />
      </div>
    );
  }

  if (ledger.error) {
    if (authErrorStatus === 401 || authErrorStatus === 403) {
      /* onSignOut() already fired above; this only covers the brief render
         before Root swaps back to AuthScreen. */
      return (
        <div className="app app--loading">
          <LoadingBloom label={t("shell.sessionExpired")} />
        </div>
      );
    }

    const message =
      authErrorStatus === 429
        ? t("shell.rateLimited")
        : authErrorStatus !== undefined && authErrorStatus >= 500
          ? t("shell.serverError")
          : t("shell.unreachable");

    return (
      <div className="app app--loading">
        <div className="loading-state loading-state--error">{message}</div>
      </div>
    );
  }

  const {
    expenses,
    allExpenses,
    budgets,
    wallet,
    currency,
    events,
    month,
    wallets,
    activeWallet,
    setMonth,
    setBudgets,
    isBudgetsPending,
    isMonthPending,
    isSaving,
    setActiveWalletId,
  } = ledger;

  /**
   * Change the links on matching vehicle services. They sit inside the vehicle's encrypted
   * payload, so the server cannot do it. Best-effort: the linked record is already saved.
   */
  const patchServices = async (
    match: (service: VehicleService) => boolean,
    patch: Partial<Pick<VehicleService, "name" | "date" | "eventId" | "expenseId">>,
  ) => {
    for (const vehicle of ledger.vehicles) {
      if (!vehicle.services?.some(match)) continue;
      try {
        await ledger.saveVehicle({
          ...vehicle,
          services: vehicle.services.map((s) => (match(s) ? { ...s, ...patch } : s)),
        });
      } catch {
        /* The service can be linked again from its row. */
      }
    }
  };

  /**
   * Give services' appointments the same name and date as the services. An appointment that
   * already repeats keeps its dates: moving it would shift the whole series.
   * Throws before changing anything when the schedule cannot be read.
   */
  const syncServiceEvents = async (changes: { eventId: string; title: string; date: string }[]) => {
    let known = [...events, ...ledger.homeEvents];
    if (changes.some((change) => !known.some((ev) => ev.id === change.eventId))) {
      try {
        known = [...known, ...(await loadEventsBackup(account.address))];
      } catch {
        throw new Error(t("vehicle.serviceMoveFailed"));
      }
    }
    for (const { eventId, title, date } of changes) {
      const ev = known.find((row) => row.id === eventId);
      if (!ev) continue;
      const moved = ev.repeat === "once" ? moveEventTo(ev, date) : ev;
      if (ev.title === title && ev.date === moved.date) continue;
      await ledger.saveEvent({ ...moved, title, known: true });
    }
  };

  /** The payment for an event: its own link, or the one on the vehicle service it was booked from. */
  const eventExpenseId = (ev: { id: string; expenseId?: string }) =>
    ev.expenseId ??
    ledger.vehicles.flatMap((v) => v.services ?? []).find((s) => s.eventId === ev.id)?.expenseId;

  const saveExpense = async (data: Omit<Expense, "id"> & { id?: string }) => {
    const walletId = data.walletId || activeWallet?.id;
    if (!walletId) return;
    const saved = await ledger.saveExpense({ ...data, walletId });
    if (data.eventId) {
      const ev = events.find((e) => e.id === data.eventId);
      if (ev) {
        try {
          /* Release the occurrence Log Payment was opened for, not the (editable) payment date. */
          const occurrenceIso =
            modal && "add" in modal && modal.eventId === data.eventId && modal.date
              ? modal.date
              : data.date;
          let patch = releaseHoldForOccurrence(ev, occurrenceIso);
          if (!data.id && saved?.expense?.id) {
            patch = { ...patch, expenseId: saved.expense.id };
          }
          await ledger.saveEvent(patch);
        } catch {
          /* Link-back / hold release is best-effort; expense already saved. */
        }
      }
    }
    if (capitalLogTarget && saved?.expense) {
      const { plan, item } = capitalLogTarget;
      setCapitalLogTarget(null);
      try {
        const items = plan.items.map((i) =>
          i.id === item.id
            ? {
                ...i,
                paid: true,
                actualCost: saved.expense.amount,
                loggedExpenseId: saved.expense.id,
              }
            : i,
        );
        await ledger.saveCapitalPlan({ id: plan.id, items });
      } catch {
        /* Expense already saved; the plan can be marked paid manually if this fails. */
      }
    }
    if (fillLogTarget && saved?.expense) {
      const { fill } = fillLogTarget;
      setFillLogTarget(null);
      try {
        await ledger.saveVehicleFill({ ...fill, expenseId: saved.expense.id });
      } catch {
        /* Expense already saved; the fill stays unlinked if this fails. */
      }
    }
    /* A service is paid from its own row or from its calendar event; either way it is one payment. */
    if (!data.id && saved?.expense) {
      const serviceId = modal && "add" in modal ? modal.serviceId : undefined;
      if (serviceId || data.eventId)
        await patchServices(
          /* A repeating appointment's later payments must not replace the service's own. */
          (s) =>
            s.id === serviceId ||
            (!!data.eventId &&
              s.eventId === data.eventId &&
              !(s.expenseId && liveExpenseIds.has(s.expenseId))),
          { expenseId: saved.expense.id },
        );
    }
    setModal(null);
    toast(data.id ? t("transaction.updated") : t("transaction.added"));
  };

  /** Open the transaction modal prefilled to log a capital plan item's payment. */
  const logCapitalItem = (plan: CapitalPlan, item: CapitalItem) => {
    setCapitalLogTarget({ plan, item });
    setModal({
      add: true,
      kind: "expense",
      note: item.name,
      amount: item.estimatedCost || undefined,
      title: t("event.logPayment", { name: item.name }),
    });
  };

  /** Open the transaction modal prefilled to log a fuel fill's payment. */
  const logFuelFill = (vehicle: Vehicle, fill: FuelFill) => {
    const meta = VEHICLE_TYPES[vehicle.type];
    setFillLogTarget({ vehicle, fill });
    setModal({
      add: true,
      kind: "expense",
      date: fill.date,
      note: `${t(`vehicle.verb.${meta.mode}`)} · ${vehicle.name}`,
      amount: fill.price,
      title: t(`vehicle.log.${meta.mode}`, { name: vehicle.name }),
    });
  };

  /** Open the transaction modal prefilled to log a vehicle service's payment. */
  const logService = (vehicle: Vehicle, service: VehicleService) => {
    const title = serviceName(vehicle, service);
    setModal({
      add: true,
      kind: "expense",
      serviceId: service.id,
      eventId: service.eventId,
      date: service.date,
      note: title,
      amount: service.fee,
      title: t("event.logPayment", { name: title }),
    });
  };

  /** Open expense modal prefilled from a schedule event. */
  const logPaymentFromEvent = (ev: {
    id: string;
    title: string;
    date: string;
    expenseId?: string;
  }) => {
    const expenseId = eventExpenseId(ev);
    if (expenseId) {
      const linked = allExpenses.find((e) => e.id === expenseId);
      if (linked) {
        setEvModal(null);
        setModal(linked);
        return;
      }
    }
    setEvModal(null);
    setModal({
      add: true,
      eventId: ev.id,
      date: ev.date,
      note: ev.title,
    });
  };

  const importExpenses = async (rows: ExpenseImportRow[], categories?: Category[]) => {
    let newCategories = 0;
    let newSubcategories = 0;
    if (categories) {
      const before = new Set(ledger.categoryIndex.allCategories.map((c) => c.id));
      const beforeSubs = new Set(
        ledger.categoryIndex.allCategories.flatMap((c) => c.subs.map((s) => s.id)),
      );
      await ledger.saveCategories(categories);
      newCategories = categories.filter((c) => !before.has(c.id)).length;
      newSubcategories = categories
        .flatMap((c) => c.subs)
        .filter((s) => !beforeSubs.has(s.id)).length;
    }

    let imported = 0;
    let failed = 0;
    for (const row of rows) {
      try {
        const walletId = row.walletId || activeWallet?.id;
        if (!walletId) {
          failed++;
          continue;
        }
        await ledger.saveExpense({ ...row, walletId });
        imported++;
      } catch {
        failed++;
      }
    }
    return { imported, failed, newCategories, newSubcategories };
  };

  const importEvents = async (rows: EventImportRow[]) => {
    let imported = 0;
    let failed = 0;
    for (const row of rows) {
      try {
        await ledger.saveEvent(row);
        imported++;
      } catch {
        failed++;
      }
    }
    return { imported, failed };
  };

  const importTodos = async (lists: TodoImportList[]) => {
    let importedLists = 0;
    let importedTasks = 0;
    let failed = 0;

    for (const listData of lists) {
      try {
        const existing =
          (listData.listId && ledger.todoLists.find((l) => l.id === listData.listId)) ||
          ledger.todoLists.find((l) => l.name.toLowerCase() === listData.name.toLowerCase());

        if (existing) {
          const existingIds = new Set(existing.tasks.map((t) => t.id));
          const merged = [...existing.tasks];
          for (const task of listData.tasks) {
            if (existingIds.has(task.id)) continue;
            merged.push(task);
            importedTasks++;
          }
          if (merged.length > existing.tasks.length) {
            await ledger.saveTodoList({ id: existing.id, tasks: merged });
          }
        } else {
          /* One write: a second one for the tasks would not see the list yet and be dropped. */
          const { listId: id, name, icon, tasks } = listData;
          await ledger.saveTodoList({ id, name, icon, tasks });
          importedLists++;
          importedTasks += tasks.length;
        }
      } catch {
        failed++;
      }
    }

    return { importedLists, importedTasks, failed };
  };

  /** Restore an encrypted backup snapshot into the unlocked ledger. */
  const restoreBackup = async (plain: LedgerBackupPlain) => {
    /* Full history on both sides: a row older than the loaded window, or an event
       outside the viewed month, must be recognized as already here. */
    if (!ledger.offlineDataReady) throw new Error(t("backup.historyLoading"));
    const scheduleEvents = plain.events?.length ? await loadEventsBackup(account.address) : [];

    return restoreBackupToLedger(
      plain,
      {
        address: account.address,
        wallets,
        categories: ledger.categoryIndex.allCategories,
        expenses: ledger.allExpenses,
        events: scheduleEvents,
        todoLists: ledger.todoLists,
        capitalPlans: ledger.capitalPlans,
        vehicles: ledger.vehicles,
        vehicleFills: ledger.vehicleFills,
        dailyRoutines: ledger.daily.stored.routines,
        dailyCompletions: ledger.daily.stored.completions,
        dailyLoaded: ledger.daily.query.data !== undefined,
        nudges: ledger.nudges.nudges,
        nudgesLoaded: ledger.nudges.ready,
        health: ledger.health.records,
        healthLoaded: ledger.health.ready,
        healthConsented: ledger.health.consented,
      },
      {
        saveCategories: ledger.saveCategories,
        saveWallet: async (w) => ledger.saveWallet(w),
        fillWallet: async (w) => {
          const { fundingMode } = w;
          if (wallets.find((own) => own.id === w.id)?.fundingMode !== fundingMode) {
            await ledger.saveWallet({ id: w.id, fundingMode });
          }
          await ledger.setBudgets(w.budgets, w.subcategoryBudgets, w);
        },
        saveExpense: async (e) => {
          await ledger.saveExpense(e);
        },
        saveEvent: async (e) => {
          await ledger.saveEvent(e);
        },
        saveTodoList: async (t) => {
          await ledger.saveTodoList(t);
        },
        saveCapitalPlan: async (p) => {
          await ledger.saveCapitalPlan(p);
        },
        saveVehicle: async (v) => ledger.saveVehicle(v),
        saveVehicleFill: async (f) => {
          await ledger.saveVehicleFill(f);
        },
        saveDailyRoutine: async (r) => ledger.daily.saveRoutine(r),
        putDailyCompletion: async (c) => ledger.daily.restoreCompletion(c),
        saveNudge: async (row) => ledger.nudges.saveNudge(row),
        restoreNudgeCheckIn: (event) => ledger.nudges.restoreCheckIn(event),
        restoreHealth: (rows) => ledger.health.restore(rows),
        updateUser: (settings) => api.users.updateMe(settings),
        updateProfile: async (settings) => {
          const { profile } = await api.profile.update(settings);
          if (profile.accent) setAccentName(profile.accent as AccentName);
          if (profile.surface) setSurfaceName(profile.surface as SurfaceName);
        },
        updateConsent: async (on) => {
          await api.consent.update(on);
          setConsent(account.address, on);
        },
      },
    );
  };

  /**
   * Drop a Capital item's link to an expense that no longer exists.
   *
   * The checkbox stands — deleting the ledger row does not un-pay the venue —
   * but `actualCost` claimed a figure the ledger no longer has, so the item
   * falls back to its estimate (`planPaidTotal` already does that when
   * `actualCost` is unset). The plan is E2EE, so no server cascade can reach it.
   */
  const unlinkCapitalItems = async (deletedIds: string[]) => {
    const gone = new Set(deletedIds);

    for (const plan of ledger.capitalPlans) {
      if (!plan.items.some((i) => i.loggedExpenseId && gone.has(i.loggedExpenseId))) continue;

      const items = plan.items.map((i) => {
        if (!i.loggedExpenseId || !gone.has(i.loggedExpenseId)) return i;
        const { loggedExpenseId: _dropped, actualCost: _stale, ...rest } = i;

        return rest;
      });

      try {
        await ledger.saveCapitalPlan({ id: plan.id, items });
      } catch {
        /* Best-effort: the expense is already deleted. */
      }
    }
  };

  /* A fill whose logged expense was deleted must offer "Log" again. Same
     resolution the event modal does before showing "View Linked Payment". */

  const deleteExpense = async (
    id: string,
    opts?: { scope?: "this" | "future" | "all"; fromDate?: string },
  ) => {
    /* Snapshot the dates before the delete — the rows are gone afterwards. */
    const datesById = new Map(allExpenses.map((e) => [e.id, e.date]));

    const res = await ledger.deleteExpense(id, opts);
    /* A skipped occurrence is gone from every read path too, so its links are
       dead as well — and the server unlinks it for the same reason. */
    const affected = [...(res?.deletedIds ?? []), ...(res?.skippedId ? [res.skippedId] : [])];
    const deletedIds = affected.length ? affected : [id];

    /*
     * The server clears events.expenseId and vehicleFills.expenseId for every
     * deleted row. Repeating events also track release in
     * `budgetHoldReleasedDates`, which lives inside the encrypted payload, so
     * only the client can restore those — do it for every deleted id, not just
     * the one clicked, or a "delete all" leaves the rest of the series' holds
     * released forever. An event outside the month currently loaded is still
     * missed; the server-side unlink covers the once-event case, which is the
     * only one `isHoldReleased` reads expenseId for.
     */
    for (const deletedId of deletedIds) {
      const linkedEvent = events.find((ev) => ev.expenseId === deletedId);
      if (!linkedEvent) continue;
      const occurrenceIso = datesById.get(deletedId) ?? linkedEvent.date;
      try {
        await ledger.saveEvent(restoreHoldForOccurrence(linkedEvent, occurrenceIso));
      } catch {
        /* Best-effort: the expense is already deleted. */
      }
    }

    await unlinkCapitalItems(deletedIds);

    setModal(null);
    toast(t("transaction.deleted"));
  };

  const saveEvent = async (data: LedgerEvent & { id?: string }) => {
    const saved = await ledger.saveEvent(data);
    const service = evModal && "add" in evModal ? evModal.service : undefined;
    if (service)
      await patchServices((s) => s.id === service.id, {
        eventId: saved.id,
        name: saved.title,
        date: saved.date,
      });
    else {
      const patch = {
        name: saved.title,
        ...(saved.repeat === "once" ? { date: saved.date } : {}),
      };
      await patchServices(
        (s) =>
          s.eventId === saved.id && (s.name !== patch.name || (patch.date ?? s.date) !== s.date),
        patch,
      );
    }
    setEvModal(null);
    setEvOccurrenceIso(undefined);
    toast(data.id ? t("event.updated") : t("event.added"));
  };

  const deleteEvent = async (
    id: string,
    opts?: { scope?: "this" | "future" | "all"; fromDate?: string },
  ) => {
    const res = await ledger.deleteEvent(id, opts);
    /* A trimmed repeating event still exists, so only a removed one is unlinked. */
    if (res.deleted || !res.event)
      await patchServices((s) => s.eventId === id, { eventId: undefined });
    setEvModal(null);
    setEvOccurrenceIso(undefined);
    toast(t("event.deleted"));
  };

  /** Open an event for edit with the calendar occurrence under the cursor. */
  const openEvent = (ev: LedgerEvent, occurrenceIso?: string) => {
    setEvOccurrenceIso(occurrenceIso ?? ev.date);
    setEvModal(ev);
  };

  /** Open the transaction modal prefilled to deposit into a piggy's subcategory. */
  const addPiggyDeposit = (_piggy: Piggy, sub: Piglet) => {
    setModal({ add: true, kind: "expense", sub: sub.subId });
  };

  /** Open the transaction modal locked to withdraw from one of a piggy's funded subcategories. */
  const withdrawFromPiggy = (piggy: Piggy) => {
    const funded = piggy.piglets.filter((p) => p.balance > 0);
    if (!funded.length) return;
    setModal({
      add: true,
      kind: "income",
      sub: funded[0]!.subId,
      withdrawFrom: Object.fromEntries(funded.map((p) => [p.subId, p.balance])),
      title: t("piggy.withdrawFrom", { name: piggy.name }),
    });
  };

  const viewProps = {
    expenses,
    budgets,
    wallet,
    month,
    currency,
    categoryIndex: ledger.categoryIndex,
  };

  const tools = VIEW_CONTROLS[view] ?? "";
  const addTxn = { label: t("transaction.add"), run: () => setModal({ add: true }) };
  const PAGE_ACTIONS: Partial<
    Record<ViewId, { label: string; run: () => void; disabled?: boolean }>
  > = {
    overview: addTxn,
    transactions: addTxn,
    schedule: {
      label: t("event.add"),
      run: () => {
        setEvOccurrenceIso(undefined);
        setEvModal({ add: true, date: scheduleDayRef.current ?? TODAY_ISO });
      },
    },
    daily: {
      label: t("routine.add"),
      run: () => dailyRef.current?.openAdd(),
      disabled: !ledger.daily.ready,
    },
    nudge: {
      label: t("nudge.add"),
      run: () => nudgeRef.current?.openAdd(),
      disabled: !ledger.nudges.ready,
    },
    reflections: {
      label: t("quest.add"),
      run: () => reflectionsRef.current?.openAdd(),
      disabled: !ledger.daily.ready,
    },
    meals: {
      label: t("meals.log"),
      run: () => mealsRef.current?.openAdd(),
      disabled: !healthOpen,
    },
    foods: {
      label: t("food.newTitle"),
      run: () => foodsRef.current?.openAdd(),
      disabled: !healthOpen,
    },
    exercise: {
      label: t("ex.log"),
      run: () => exerciseRef.current?.openAdd(),
      disabled: !healthOpen,
    },
    todos: { label: t("todo.addList"), run: () => todoListRef.current?.openAdd() },
    capitals: { label: t("plan.add"), run: () => capitalsRef.current?.openAdd() },
    categories: { label: t("category.add"), run: () => categoriesRef.current?.openAdd() },
    ...(ledger.vehicles.length
      ? { vehicles: { label: t("vehicle.addFill"), run: () => vehiclesRef.current?.openAddFill() } }
      : {}),
  };
  const pageAction = PAGE_ACTIONS[view];

  /* Built once; the phone layout shows it in the page, larger screens in the topbar. */
  const titleRow = (
    <div className="page-title-row" data-tour="tour-page-action">
      <PageTitle key={view} view={view} />
      <button
        type="button"
        className="tour-help-btn"
        aria-label={t("shell.tour", { view: navLabel(view) })}
        onClick={() => startViewTour(view)}
      >
        <Icon name="info" size={17} />
      </button>
      {pageAction && (
        <button
          type="button"
          className="primary-btn page-action"
          data-tour={`tour-${view}-add`}
          disabled={isSaving || pageAction.disabled}
          onClick={pageAction.run}
        >
          <Icon name="plus" size={16} /> {pageAction.label}
        </button>
      )}
    </div>
  );

  /** Resolve records across wallets before handing off to an existing editor. */
  const selectSearchResult = (target: SearchTarget, history: SearchHistory) => {
    if (target.walletId && !wallets.some((row) => row.id === target.walletId)) {
      toast(t("search.walletGone"));
      return;
    }
    if (target.walletId) setActiveWalletId(target.walletId);
    if (target.date) setMonth(target.date.slice(0, 7));
    setSearchTarget(null);
    if (target.kind === "setting") {
      if (target.id === "whats-new") {
        openWhatsNew();
        return;
      }
      setSearchTarget(target);
      return;
    }
    setView(target.view, false, false);
    if (target.kind === "expense") {
      const row = history.expenses.find((row) => row.id === target.id);
      if (row) setModal(row);
      else toast(t("search.transactionGone"));
    } else if (target.kind === "event") {
      const row = history.events.find((row) => row.id === target.id);
      if (row) openEvent(row, target.date);
      else toast(t("search.eventGone"));
    } else if (target.kind !== "page") {
      if (target.kind === "fill")
        setSearchFill(history.fills.find((row) => row.id === target.id) ?? null);
      if (target.kind === "wallet") setWalletModal(true);
      setSearchTarget(target);
    }
  };

  return (
    <SearchRevealContext.Provider
      value={{ target: searchTarget, handled: () => setSearchTarget(null) }}
    >
      <div className="app journal-app">
        <Sidebar view={view} favorites={tabItems} groups={moreGroups} setView={setView} />
        <main className="main">
          <header className="topbar">
            <div ref={masthead} className="journal-masthead">
              <BrandLink size={28} />
              <div className="tb-actions">
                <button
                  type="button"
                  className="icon-btn masthead-search"
                  aria-label={t("shell.search")}
                  aria-haspopup="dialog"
                  onClick={() => setSearchOpen(true)}
                >
                  <Icon name="search" size={20} />
                  <span>{t("shell.searchHint")}</span>
                </button>
                <button
                  type="button"
                  className="icon-btn page-refresh-btn page-refresh-btn--main"
                  aria-label={t("shell.refresh", { view: navLabel(view) })}
                  aria-busy={ledger.refreshingView !== null}
                  disabled={ledger.refreshingView !== null || isSaving || isMonthPending}
                  onClick={() => void ledger.refreshPage(view)}
                >
                  <span className={ledger.refreshingView ? "refresh-spinning" : undefined}>
                    <Icon name="recurring" size={20} />
                  </span>
                </button>
                <ThemeToggle />
                <AccountMenu
                  account={account}
                  onSignOut={onSignOut}
                  signingOut={signingOut}
                  expenses={ledger.offlineDataReady ? ledger.allExpenses : null}
                  todoLists={ledger.todoLists}
                  wallets={wallets}
                  categoryIndex={ledger.categoryIndex}
                  activeWalletId={activeWallet?.id}
                  savingsTxns={ledger.savingsTxns}
                  capitalPlans={ledger.capitalPlans}
                  vehicles={ledger.vehicles}
                  vehicleFills={ledger.vehicleFills}
                  dailyRoutines={ledger.daily.stored.routines}
                  dailyCompletions={ledger.daily.stored.completions}
                  health={ledger.health.ready ? ledger.health.records : undefined}
                  healthOn={healthOpen}
                  onImportExpenses={importExpenses}
                  onImportEvents={importEvents}
                  onImportTodos={importTodos}
                  onRestoreBackup={restoreBackup}
                  onTakeTour={() => startViewTour(view)}
                  onWhatsNew={openWhatsNew}
                  navSidebarItems={sidebarItems}
                  navTabItems={tabItems}
                  startView={ledgerProfile?.startView}
                  onSaveNavPrefs={ledger.setNavPrefs}
                />
              </div>
            </div>
            <div className="tb-row tb-row--context">
              {!compactHeader && titleRow}
              {tools && (
                <div className="tb-context-tools">
                  {tools.includes("w") && activeWallet && wallets.length ? (
                    <WalletSwitcher
                      wallets={wallets}
                      activeId={activeWallet.id}
                      onChange={setActiveWalletId}
                      onManage={() => setWalletModal(true)}
                    />
                  ) : null}
                  {tools.includes("m") && (
                    <MonthSwitcher
                      months={MONTHS}
                      current={month}
                      onChange={setMonth}
                      changing={isMonthPending}
                    />
                  )}
                </div>
              )}
            </div>
          </header>

          <div className="scroll" ref={smoothScroll}>
            {compactHeader && <div className="journal-page-heading">{titleRow}</div>}
            <div className="journal-status">
              {activeWallet && tools.includes("w") && (
                <p className="journal-active-wallet">
                  {activeWallet.name} &middot; {activeWallet.currency}
                </p>
              )}
              <OfflineBanner
                address={account.address}
                month={ledger.month}
                dataReady={ledger.offlineDataReady}
                saving={ledger.isSaving}
              />
              {(ledger.refreshingView === view ||
                (ledger.refreshMessageView === view && ledger.refreshMessage)) && (
                <span className="page-refresh-status" role="status" aria-live="polite">
                  {ledger.refreshingView === view
                    ? t("shell.refreshing", { view: navLabel(view) })
                    : ledger.refreshMessage}
                </span>
              )}
            </div>

            {ledger.unavailableResources.length > 0 && (
              <p className="journal-data-notice" role="status">
                {t("shell.unavailable", {
                  value: ledger.unavailableResources.join(t("common.listSeparator")),
                })}
              </p>
            )}
            {view === "recurring" && (
              <p className="journal-data-notice">{t("recurring.needsConnection")}</p>
            )}
            <Suspense
              fallback={
                <div className="view-loading">
                  <LoadingBloom />
                </div>
              }
            >
              <JournalViewContent view={view} noteLoaded={noteLoaded}>
                {landed && view === "daily" && (
                  <DailyView ref={dailyRef} daily={ledger.daily} health={ledger.health} />
                )}
                {landed && view === "nudge" && (
                  <NudgeView
                    ref={nudgeRef}
                    nudge={ledger.nudges}
                    water={ledger.water}
                    month={month}
                  />
                )}
                {landed && view === "reflections" && (
                  <ReflectionsView
                    ref={reflectionsRef}
                    address={account.address}
                    daily={ledger.daily}
                  />
                )}
                {landed && healthView && (
                  <HealthGate health={ledger.health} onDecline={() => setView("overview")}>
                    {view === "meals" ? (
                      <MealsView
                        ref={mealsRef}
                        health={ledger.health}
                        water={ledger.water}
                        onWaterNudge={() => {
                          setView("nudge");
                          setSearchTarget({
                            kind: "nudge",
                            view: "nudge",
                            id: ledger.water.nudge?.id ?? NEW_WATER_NUDGE,
                          });
                        }}
                      />
                    ) : view === "foods" ? (
                      <FoodsView ref={foodsRef} health={ledger.health} />
                    ) : view === "exercise" ? (
                      <ExerciseView
                        ref={exerciseRef}
                        health={ledger.health}
                        routines={ledger.daily.routines}
                        onAddRoutine={(templateId) => {
                          setView("daily");
                          setSearchTarget({
                            kind: "daily",
                            view: "daily",
                            id: NEW_LINKED_ROUTINE + templateId,
                          });
                        }}
                      />
                    ) : (
                      <ProgressView health={ledger.health} />
                    )}
                  </HealthGate>
                )}
                {landed && view === "overview" && (
                  <Overview
                    {...viewProps}
                    refreshedAt={ledger.refreshedAt}
                    todoLists={ledger.todoLists}
                    events={ledger.homeEvents}
                    level={
                      <LevelPanel
                        score={lifeScore}
                        loading={
                          ledger.daily.loading ||
                          ledger.nudges.loading ||
                          ledger.health.loading ||
                          ledger.savingsLoading
                        }
                        healthOn={ledger.health.allowed}
                        setView={setView}
                      />
                    }
                    daily={<DailyHomePanel daily={ledger.daily} setView={setView} />}
                    setView={setView}
                    onEdit={setModal}
                    onEditEvent={(ev: LedgerEvent) => openEvent(ev, TODAY_ISO)}
                  />
                )}
                {view === "schedule" && (
                  <Schedule
                    events={events}
                    month={month}
                    currency={currency}
                    onAddEvent={(iso: string) => {
                      setEvOccurrenceIso(undefined);
                      setEvModal({ add: true, date: iso });
                    }}
                    onEditEvent={openEvent}
                    onSelectedDayChange={(iso) => {
                      scheduleDayRef.current = iso;
                    }}
                  />
                )}
                {view === "todos" && (
                  <TodoListView
                    ref={todoListRef}
                    todoLists={ledger.todoLists}
                    onSave={ledger.saveTodoList}
                    onDelete={ledger.deleteTodoList}
                  />
                )}
                {view === "transactions" && (
                  <Transactions {...viewProps} onEdit={setModal} onDelete={deleteExpense} />
                )}
                {view === "budgets" && (
                  <BudgetsView
                    {...viewProps}
                    events={events}
                    setBudgets={setBudgets}
                    budgetsSaving={isBudgetsPending}
                    setView={setView}
                  />
                )}
                {view === "calculator" && (
                  <Calculator
                    wallet={wallet}
                    budgets={budgets}
                    setBudgets={setBudgets}
                    budgetsSaving={isBudgetsPending}
                    currency={currency}
                    categoryIndex={ledger.categoryIndex}
                  />
                )}
                {view === "categories" && (
                  <CategoriesView
                    ref={categoriesRef}
                    categoryIndex={ledger.categoryIndex}
                    onSave={ledger.saveCategories}
                    usedSubIds={ledger.usedSubIds}
                    expenses={ledger.usedSubIds === null ? null : ledger.allExpenses}
                    onTransfer={ledger.transferHistory}
                  />
                )}
                {view === "recurring" && <Recurring {...viewProps} onEdit={setModal} />}
                {view === "piggies" && (
                  <Piggies
                    savingsTxns={ledger.savingsTxns}
                    savingsLoading={ledger.savingsLoading}
                    allExpenses={allExpenses}
                    categoryIndex={ledger.categoryIndex}
                    currency={currency}
                    month={month}
                    onAddDeposit={addPiggyDeposit}
                    onWithdraw={withdrawFromPiggy}
                  />
                )}
                {view === "capitals" && (
                  <Capitals
                    ref={capitalsRef}
                    capitalPlans={ledger.capitalPlans}
                    savingsTxns={ledger.savingsTxns}
                    categoryIndex={ledger.categoryIndex}
                    currency={currency}
                    onSavePlan={ledger.saveCapitalPlan}
                    onDeletePlan={ledger.deleteCapitalPlan}
                    onLogItem={logCapitalItem}
                  />
                )}
                {view === "vehicles" && (
                  <Vehicles
                    ref={vehiclesRef}
                    vehicles={ledger.vehicles}
                    fills={
                      searchFill && !ledger.vehicleFills.some((row) => row.id === searchFill.id)
                        ? [...ledger.vehicleFills, searchFill]
                        : ledger.vehicleFills
                    }
                    month={month}
                    currency={currency}
                    onSaveVehicle={ledger.saveVehicle}
                    onDeleteVehicle={ledger.deleteVehicle}
                    onSaveFill={ledger.saveVehicleFill}
                    onDeleteFill={ledger.deleteVehicleFill}
                    onLogFill={logFuelFill}
                    onScheduleService={(vehicle, service) => {
                      setEvOccurrenceIso(undefined);
                      setEvModal({
                        add: true,
                        date: service.date,
                        service: {
                          id: service.id,
                          title: serviceName(vehicle, service),
                        },
                      });
                    }}
                    onSyncServiceEvents={syncServiceEvents}
                    onViewService={(service) => {
                      setMonth(service.date.slice(0, 7));
                      setView("schedule");
                    }}
                    onLogService={logService}
                    linkedExpenseIds={liveExpenseIds}
                  />
                )}
                {view === "insights" && (
                  <Insights {...viewProps} capitalPlans={ledger.capitalPlans} setMonth={setMonth} />
                )}
                {view === "transparency" && <Transparency />}
              </JournalViewContent>
            </Suspense>
          </div>
        </main>
        <TabBar view={view} favorites={tabItems} setView={setView}>
          <MegaMenu view={view} favorites={tabItems} groups={moreGroups} setView={setView} />
        </TabBar>

        <PageSearch
          address={account.address}
          ledger={ledger}
          onSelect={selectSearchResult}
          open={searchOpen}
          setOpen={setSearchOpen}
        />

        {modal && activeWallet ? (
          <AddExpenseModal
            initial={
              "add" in modal
                ? modal.eventId ||
                  modal.date ||
                  modal.note ||
                  modal.sub ||
                  modal.kind ||
                  modal.amount
                  ? {
                      eventId: modal.eventId,
                      date: modal.date,
                      note: modal.note,
                      sub: modal.sub,
                      kind: modal.kind,
                      amount: modal.amount,
                    }
                  : null
                : modal
            }
            wallets={wallets}
            defaultWalletId={activeWallet.id}
            categoryIndex={ledger.categoryIndex}
            capitalPlans={ledger.capitalPlans}
            onSave={saveExpense}
            onClose={() => {
              setCapitalLogTarget(null);
              setFillLogTarget(null);
              setModal(null);
            }}
            onDelete={deleteExpense}
            title={"add" in modal ? modal.title : undefined}
            withdrawFrom={"add" in modal ? modal.withdrawFrom : undefined}
          />
        ) : null}
        {walletModal ? (
          <WalletManageModal
            wallets={wallets}
            activeId={activeWallet?.id ?? ""}
            onSave={ledger.saveWallet}
            onDelete={ledger.deleteWallet}
            onClose={() => setWalletModal(false)}
          />
        ) : null}
        {evModal && (
          <Suspense fallback={null}>
            <EventModal
              initial={
                !("add" in evModal)
                  ? evModal
                  : evModal.service
                    ? {
                        id: "",
                        title: evModal.service.title,
                        catId: "appointment",
                        date: evModal.date,
                        allDay: true,
                        time: null,
                        repeat: "once",
                        notify: false,
                        lead: "1d",
                        email: "",
                        comments: [],
                      }
                    : null
              }
              defaultDate={"add" in evModal ? evModal.date : undefined}
              occurrenceIso={"add" in evModal ? undefined : evOccurrenceIso}
              hasLinkedPayment={
                !("add" in evModal) &&
                allExpenses.some((expense) => expense.id === eventExpenseId(evModal))
              }
              serviceLinked={
                "add" in evModal
                  ? !!evModal.service
                  : ledger.vehicles.some((v) => v.services?.some((s) => s.eventId === evModal.id))
              }
              categoryIndex={ledger.categoryIndex}
              currency={currency}
              onSave={saveEvent}
              onLogPayment={logPaymentFromEvent}
              onClose={() => {
                setEvModal(null);
                setEvOccurrenceIso(undefined);
              }}
              onDelete={deleteEvent}
            />
          </Suspense>
        )}
        {welcomeOpen ? (
          <TourWelcomeModal
            onGuided={chooseGuidedTour}
            onExplore={chooseExploreAlone}
            onStartView={(startView) => ledger.setNavPrefs({ startView })}
            onClosed={() => setWelcomeOpen(false)}
          />
        ) : null}
        <AnalyticsGate address={account.address} />
        {typeof setup === "object" ? (
          <SetupPreferencesModal
            address={account.address}
            needs={setup}
            onClosed={() => setSetup("done")}
          />
        ) : null}
        {whatsNewOpen ? (
          <Suspense fallback={null}>
            <WhatsNewModal onClose={closeWhatsNew} />
          </Suspense>
        ) : null}
      </div>
    </SearchRevealContext.Provider>
  );
}
