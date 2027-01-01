import { errorText } from "@/frontend/lib/error-text";
import { AmountCalculator } from "@/frontend/components/AmountCalculator";
import { categoryName, subcategoryName } from "@/frontend/lib/category-name";
import { rich, useT } from "@/frontend/lib/hooks/useT";
import { t } from "@/lib/i18n";
import { ReadableValue } from "@/frontend/components/ReadableValue";
import { DatePicker } from "@/frontend/components/DateTimePicker";
import { FadeIn } from "@/frontend/components/FadeIn";
import { useFadeIn, useModalMotion } from "@/frontend/lib/animate";
import { settleScroll } from "@/frontend/lib/smooth-scroll";
import { evaluateExpression, isPlainNumber } from "@/frontend/lib/arithmetic";
import { isSavingsCategory, pickerSubs } from "@/frontend/lib/categories";
import {
  CURRENT_MONTH_KEY,
  MAX_MONTH_KEY,
  MIN_MONTH_KEY,
  TODAY_ISO,
  clampMonthKey,
  fmtMoney,
  getCurrency,
  monthLabel,
  monthRangeBounds,
  pad,
} from "@/frontend/lib/data";
import type { Insight } from "@/frontend/lib/insights/types";
import {
  Archive,
  ArrowCounterClockwise,
  ArrowsClockwise,
  Barbell,
  Barcode,
  BowlFood,
  Bell,
  Calculator as CalculatorIcon,
  CalendarBlank,
  CalendarCheck,
  Car,
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  ChartBar,
  ChartLineUp,
  ChartPieSlice,
  Check,
  ChatCircle,
  Clock,
  Compass,
  Copy,
  Database,
  DotsThree,
  DownloadSimple,
  File,
  ForkKnife,
  Info,
  Key,
  ListBullets,
  ListChecks,
  Lock,
  MagnifyingGlass,
  Minus,
  Moon,
  PaperPlaneTilt,
  PencilSimple,
  PiggyBank,
  Plus,
  Repeat,
  ShieldCheck,
  SignOut,
  Sparkle,
  SquaresFour,
  Sun,
  Tag,
  Target,
  WifiHigh,
  WifiSlash,
  Trash,
  Wallet as WalletIcon,
  X,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import { isRecurring, normalizeRecurring, recurringLabel } from "@/frontend/lib/stats";
import type {
  CapitalPlan,
  CategoryIndex,
  Expense,
  FinancialWallet,
  MonthEntry,
  RecurringInterval,
} from "@/frontend/lib/types";
import { displayGlyph } from "@/lib/glyphs";
import type { DeleteScope } from "@/lib/delete-scope";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ComponentProps, ReactNode, RefObject } from "react";
import { createPortal } from "react-dom";

/*
 * Shared UI primitives
 * ────────────────────
 *   Icon, CatGlyph, glyphTint  — visual atoms
 *   Sidebar, MonthSwitcher   — navigation
 *   SummaryCard, TransactionRow — data display
 *   Segmented, EmptyState    — controls & placeholders
 *   AddExpenseModal          — add / edit transaction
 *   DeleteScopeDialog        — recurring delete scope chooser
 *   ConfirmDialog            — generic yes/no confirmation
 */

type DeleteExpenseOpts = { scope?: DeleteScope; fromDate?: string };

const DELETE_SCOPE_OPTIONS: { v: DeleteScope; label: string; note: string }[] = [
  {
    v: "this",
    get label() {
      return t("scope.this");
    },
    get note() {
      return t("scope.thisNote");
    },
  },
  {
    v: "future",
    get label() {
      return t("scope.future");
    },
    get note() {
      return t("scope.futureNote");
    },
  },
  {
    v: "all",
    get label() {
      return t("scope.all");
    },
    get note() {
      return t("scope.allNote");
    },
  },
];

/** Confirm which recurring occurrences to delete. */
function DeleteScopeDialog({
  title = t("scope.title"),
  onConfirm,
  onCancel,
}: {
  title?: string;
  onConfirm: (scope: DeleteScope) => void | Promise<void>;
  onCancel: () => void;
}) {
  const t = useT();
  const [scope, setScope] = useState<DeleteScope>("this");

  return (
    <ConfirmDialog
      title={title}
      message={t("scope.message")}
      onConfirm={() => onConfirm(scope)}
      onCancel={onCancel}
    >
      <div className="delete-scope-list" role="radiogroup" aria-label={t("scope.label")}>
        {DELETE_SCOPE_OPTIONS.map((o) => (
          <label key={o.v} className={"delete-scope-option" + (scope === o.v ? " active" : "")}>
            <input
              type="radio"
              name="delete-scope"
              value={o.v}
              checked={scope === o.v}
              onChange={() => setScope(o.v)}
            />
            <span className="delete-scope-copy">
              <span className="delete-scope-label">{o.label}</span>
              <span className="delete-scope-note">{o.note}</span>
            </span>
          </label>
        ))}
      </div>
    </ConfirmDialog>
  );
}

/** Ignore a second press this soon after arming, so a double-click can't confirm. */
const ARM_GUARD_MS = 400;
/** An armed button relaxes back if left alone this long. */
const ARM_TIMEOUT_MS = 5000;

/** Two-step confirm button: the first press arms it, the second performs the action. */
function ArmedButton({
  label,
  pendingLabel,
  danger,
  arm,
  busy,
  disabled,
  onPress,
}: {
  label: string;
  pendingLabel: string;
  danger: boolean;
  arm: boolean;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const t = useT();
  const [armedAt, setArmedAt] = useState(0);
  const armed = arm && armedAt > 0 && !disabled && !busy;

  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmedAt(0), ARM_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [armed]);

  const press = () => {
    if (!arm) return onPress();
    if (!armed) return setArmedAt(Date.now());
    if (Date.now() - armedAt >= ARM_GUARD_MS) onPress();
  };

  return (
    <button
      className={"ghost-btn" + (danger ? " danger" : "") + (armed ? " armed" : "")}
      type="button"
      onClick={press}
      disabled={busy || disabled}
    >
      {busy ? pendingLabel : armed ? t("confirm.armed", { label }) : label}
    </button>
  );
}

/**
 * Confirmation before a destructive action. The button is two-step by
 * default (`arm`), and `requireText` makes the user type a name first.
 * `children` render under the message (e.g. the recurring scope picker).
 * `safeCancel` is for deleting an account only: a plain confirm on the left, a red Cancel on
 * the right, so the habitual press backs out.
 */
function ConfirmDialog({
  title,
  message,
  confirmLabel = t("action.delete"),
  pendingLabel = t("state.deleting"),
  danger = true,
  arm = true,
  requireText,
  safeCancel = false,
  children,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  pendingLabel?: string;
  danger?: boolean;
  arm?: boolean;
  requireText?: string;
  safeCancel?: boolean;
  children?: ReactNode;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const { dismiss } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    onDismiss: busy ? false : onCancel,
  });

  /** Run the pending action; a failure stays visible instead of vanishing. */
  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onConfirm();
    } catch (e) {
      setError(errorText(e, t("error.generic")));
    } finally {
      setBusy(false);
    }
  };

  const cancel = (
    <button
      className={"ghost-btn" + (safeCancel ? " danger armed" : "")}
      type="button"
      onClick={dismiss}
      disabled={busy}
    >
      {t("action.cancel")}
    </button>
  );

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
        className="modal sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
      >
        <div className="modal-head">
          <h3 id="confirm-dialog-title">{title}</h3>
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
        <div className="modal-body">
          <p className="dm-lead">{message}</p>
          {children}
          {requireText ? (
            <label className="fld-label confirm-type">
              <span>
                {rich(t("confirm.type", { requireText }), {
                  strong: (text) => <strong>{text}</strong>,
                })}
              </span>
              <input
                className="text-in"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                disabled={busy}
              />
            </label>
          ) : null}
          {error ? (
            <p className="auth-error auth-error--gap" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <div className="modal-foot">
          {safeCancel ? null : cancel}
          <ArmedButton
            label={confirmLabel}
            pendingLabel={pendingLabel}
            danger={danger && !safeCancel}
            arm={arm}
            busy={busy}
            disabled={
              requireText !== undefined && typed.trim().toLowerCase() !== requireText.toLowerCase()
            }
            onPress={confirm}
          />
          {safeCancel ? cancel : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Inline style for a category glyph badge: colored icon on a translucent
 * tint of the same color. Category colors are user data, so this is the
 * one sanctioned use of inline styles in the app.
 */
function glyphTint(color: string) {
  return { color, background: color + "1f" };
}

// ── Icon: Phosphor icon set, looked up by name ───────────────────────
const ICON_MAP: Record<string, PhosphorIcon> = {
  overview: SquaresFour,
  list: ListBullets,
  budget: ChartPieSlice,
  calculator: CalculatorIcon,
  insights: ChartBar,
  recurring: ArrowsClockwise,
  plus: Plus,
  minus: Minus,
  restore: ArrowCounterClockwise,
  close: X,
  chevL: CaretLeft,
  chevR: CaretRight,
  edit: PencilSimple,
  trash: Trash,
  archive: Archive,
  search: MagnifyingGlass,
  barcode: Barcode,
  repeat: Repeat,
  shield: ShieldCheck,
  key: Key,
  copy: Copy,
  check: Check,
  wallet: WalletIcon,
  logout: SignOut,
  chevD: CaretDown,
  chevU: CaretUp,
  download: DownloadSimple,
  database: Database,
  more: DotsThree,
  calendar: CalendarBlank,
  daily: CalendarCheck,
  clock: Clock,
  bell: Bell,
  quest: Compass,
  comment: ChatCircle,
  send: PaperPlaneTilt,
  checklist: ListChecks,
  tags: Tag,
  moon: Moon,
  sun: Sun,
  file: File,
  info: Info,
  lock: Lock,
  sparkle: Sparkle,
  piggy: PiggyBank,
  capital: Target,
  car: Car,
  meals: ForkKnife,
  foods: BowlFood,
  exercise: Barbell,
  progress: ChartLineUp,
  "wifi-on": WifiHigh,
  "wifi-off": WifiSlash,
};

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const Glyph = ICON_MAP[name];
  if (!Glyph) return null;
  return <Glyph size={size} />;
}

/**
 * A familiar action shown as its icon alone. The label is still read aloud and shows on hover.
 * While busy the icon turns and the label says what is happening.
 */
function IconButton({
  icon,
  label,
  busy = false,
  className = "ghost-btn",
  ...props
}: Omit<ComponentProps<"button">, "children"> & { icon: string; label: string; busy?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={className + " icon-only"}
      aria-label={label}
      aria-busy={busy || undefined}
      title={label}
    >
      <span className={busy ? "refresh-spinning" : undefined} aria-hidden="true">
        <Icon name={busy ? "recurring" : icon} size={18} />
      </span>
    </button>
  );
}

// ── CatGlyph: category / type emoji marker ──────────────────────────
function CatGlyph({ glyph, id }: { glyph?: string; id?: string }) {
  return (
    <span className="cat-glyph-inline" aria-hidden>
      {displayGlyph(glyph, id)}
    </span>
  );
}

// ── Sidebar (desktop navigation) ────────────────────────────────────

/** Place a fixed dropdown below its trigger, or above it when there is more room there. */
function dropdownPlacement(anchor: DOMRect) {
  const below = window.innerHeight - anchor.bottom - 24;
  const above = anchor.top - 24;

  return below >= 320 || below >= above
    ? { top: anchor.bottom + 8, bottom: "auto", maxHeight: Math.max(140, Math.round(below)) }
    : {
        top: "auto",
        bottom: window.innerHeight - anchor.top + 8,
        maxHeight: Math.max(140, Math.round(above)),
      };
}

/** True when a scroll started inside the open dropdown (do not dismiss). */
function scrollIsInsideMenu(menu: HTMLElement | null, target: EventTarget | null) {
  return !!(menu && target instanceof Node && (target === menu || menu.contains(target)));
}

/** Position a fixed dropdown while open; dismiss it on Escape, outside click or outer scroll. */
function useAnchoredMenu(
  open: boolean,
  setOpen: (open: boolean) => void,
  rootRef: RefObject<HTMLElement | null>,
  menuRef: RefObject<HTMLDivElement | null>,
  placeMenu: () => void,
) {
  useEffect(() => {
    if (!open) return;
    /* A page still easing from the wheel would close the menu as a scroll. */
    settleScroll();
    placeMenu();
    const onScroll = (e: Event) => {
      if (scrollIsInsideMenu(menuRef.current, e.target)) return;
      setOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      rootRef.current?.querySelector<HTMLElement>("[aria-expanded]")?.focus();
    };
    window.addEventListener("resize", placeMenu);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("scroll", onScroll, true);
    document.addEventListener("mousedown", onMouseDown);
    return () => {
      window.removeEventListener("resize", placeMenu);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("mousedown", onMouseDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- placeMenu is rebuilt every render; re-subscribing on it would churn listeners
  }, [open]);

  useFadeIn(menuRef, { active: open });
}

function MonthSwitcher({
  months,
  current,
  onChange,
  changing = false,
}: {
  months: MonthEntry[];
  current: string;
  onChange: (key: string) => void;
  /** True while the month PATCH is in flight, from the profile mutation. */
  changing?: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<Record<string, string | number>>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pickY, setPickY] = useState(() => Number(current.split("-")[0]));
  // Bounds come from parsing fixed MIN/MAX_MONTH_KEY constants — always well-formed,
  // but the split/map gives numbers TS can't prove are present without a fallback.
  const { minY = 0, maxY = 9999 } = monthRangeBounds();

  useEffect(() => {
    setPickY(Number(current.split("-")[0]));
  }, [current]);

  /** Fire onChange, ignoring clicks while a month PATCH is still in flight. */
  const requestChange = (key: string) => {
    if (changing) return;
    onChange(key);
  };

  const idx = months.findIndex((m) => m.key === current);
  const go = (d: number) => {
    const n = idx + d;
    const next = n >= 0 && n < months.length ? months[n] : undefined;
    if (next) requestChange(next.key);
  };

  const placeMenu = () => {
    const el = labelRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const menuW = 280;
    let left = r.left + r.width / 2 - menuW / 2;
    if (left + menuW > window.innerWidth - 12) left = window.innerWidth - menuW - 12;
    if (left < 12) left = 12;

    setMenuStyle({
      position: "fixed",
      ...dropdownPlacement(r),
      left,
      width: menuW,
      zIndex: 60,
    });
  };

  useAnchoredMenu(open, setOpen, rootRef, menuRef, placeMenu);

  const pickMonth = (month: number) => {
    requestChange(clampMonthKey(`${pickY}-${pad(month)}`));
    setOpen(false);
  };

  const goYear = (delta: number) => {
    const nextY = pickY + delta;
    if (nextY < minY || nextY > maxY) return;
    setPickY(nextY);
  };

  const canPrevYear = pickY > minY;
  const canNextYear = pickY < maxY;

  const picker = open ? (
    <div
      ref={menuRef}
      className="month-pick-menu"
      style={menuStyle}
      role="dialog"
      aria-modal="true"
    >
      <div className="picker-cal-head">
        <button
          type="button"
          className="picker-nav-btn"
          disabled={!canPrevYear}
          onClick={() => goYear(-1)}
          aria-label={t("date.prevYear")}
        >
          <Icon name="chevL" size={16} />
        </button>
        <span className="picker-cal-title">{pickY}</span>
        <button
          type="button"
          className="picker-nav-btn"
          disabled={!canNextYear}
          onClick={() => goYear(1)}
          aria-label={t("date.nextYear")}
        >
          <Icon name="chevR" size={16} />
        </button>
      </div>
      <div className="month-pick-grid">
        {Array.from({ length: 12 }, (_, i) => {
          const label = monthLabel(`2000-${pad(i + 1)}`, false);
          const month = i + 1;
          const key = `${pickY}-${pad(month)}`;
          const enabled = key >= MIN_MONTH_KEY && key <= MAX_MONTH_KEY;
          const active = key === current;
          const today = key === CURRENT_MONTH_KEY;
          return (
            <button
              key={label}
              type="button"
              className={
                "month-pick-cell" + (active ? " active" : "") + (today && !active ? " today" : "")
              }
              disabled={!enabled || changing}
              onClick={() => pickMonth(month)}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  return (
    <div className="month-switch" data-tour="tour-month" ref={rootRef}>
      <button
        type="button"
        className="msbtn"
        disabled={idx <= 0 || changing}
        onClick={() => go(-1)}
        aria-label={t("date.prevMonth")}
      >
        <Icon name="chevL" size={18} />
      </button>
      <button
        ref={labelRef}
        className="ms-label-btn"
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="calendar" size={15} />
        <span>{monthLabel(current, true)}</span>
        <Icon name="chevD" size={14} />
      </button>
      <button
        type="button"
        className="msbtn"
        disabled={idx >= months.length - 1 || changing}
        onClick={() => go(1)}
        aria-label={t("date.nextMonth")}
      >
        <Icon name="chevR" size={18} />
      </button>
      {picker ? createPortal(picker, document.body) : null}
    </div>
  );
}

// ── SummaryCard: labeled stat with optional tone accent ─────────────
function SummaryCard({
  label,
  value,
  sub,
  tone,
  foot,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  tone?: string;
  foot?: ReactNode;
}) {
  return (
    <div className={"summary-card" + (tone ? " tone-" + tone : "")} data-animate="fade-up">
      <div className="sc-label">{label}</div>
      <ReadableValue as="div" className="sc-value">
        {value}
      </ReadableValue>
      {sub ? <div className="sc-sub">{sub}</div> : null}
      {foot ? <div className="sc-foot">{foot}</div> : null}
    </div>
  );
}

// ── TransactionRow: single expense/income line item ─────────────────
function TransactionRow({
  exp,
  onEdit,
  onDelete,
  currency,
  walletName,
  categoryIndex,
}: {
  exp: Expense;
  onEdit: (exp: Expense) => void;
  onDelete: (id: string, opts?: DeleteExpenseOpts) => void | Promise<void>;
  currency?: string;
  walletName?: string;
  categoryIndex: CategoryIndex;
}) {
  const t = useT();
  const [scopeOpen, setScopeOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const sub = categoryIndex.subById[exp.sub];
  const cat = sub ? categoryIndex.catById[sub.catId] : null;
  if (!sub || !cat) return null;

  /** Start delete — ask for scope when recurring, otherwise confirm once. */
  const requestDelete = () => {
    if (isRecurring(exp)) {
      setScopeOpen(true);
      return;
    }
    setConfirmOpen(true);
  };

  return (
    <div className="txn" data-animate="fade-up" data-animate-key={`transaction:${exp.id}`}>
      <div className="txn-glyph" style={glyphTint(cat.color)}>
        {displayGlyph(cat.glyph, cat.id)}
      </div>
      <div className="txn-main">
        <div className="txn-note">
          {exp.note}
          {isRecurring(exp) ? (
            <span className="txn-rep" title={recurringLabel(exp.recurring)}>
              <Icon name="repeat" size={13} />
            </span>
          ) : null}
        </div>
        <div className="txn-cat">
          {categoryName(cat)} · {subcategoryName(sub)}
          {walletName ? <span className="txn-wallet"> · {walletName}</span> : null}
        </div>
      </div>
      <ReadableValue
        as="div"
        className={"txn-amt" + (exp.kind === "income" ? " income" : " expense")}
      >
        {exp.kind === "income" ? "+" : "−"}
        {fmtMoney(exp.amount, { currency })}
      </ReadableValue>
      <div className="txn-actions">
        <button type="button" onClick={() => onEdit(exp)} aria-label={t("action.edit")}>
          <Icon name="edit" size={16} />
        </button>
        <button
          type="button"
          onClick={requestDelete}
          aria-label={t("action.delete")}
          disabled={deleting}
        >
          <Icon name="trash" size={16} />
        </button>
      </div>
      {scopeOpen ? (
        <DeleteScopeDialog
          title={t("scope.titleTransaction")}
          onCancel={() => setScopeOpen(false)}
          onConfirm={async (scope) => {
            setDeleting(true);
            try {
              await onDelete(exp.id, { scope, fromDate: exp.date });
            } finally {
              setDeleting(false);
            }
            setScopeOpen(false);
          }}
        />
      ) : null}
      {confirmOpen ? (
        <ConfirmDialog
          title={t("transaction.deleteTitle")}
          message={t("transaction.deleteConfirm", { note: exp.note })}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={async () => {
            setDeleting(true);
            try {
              await onDelete(exp.id);
            } finally {
              setDeleting(false);
            }
            setConfirmOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

// ── Segmented: one choice from a few words, the chosen one underlined ──
function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { v: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          type="button"
          key={o.v}
          className={"seg-btn" + (value === o.v ? " active" : "")}
          aria-pressed={value === o.v}
          onClick={() => onChange(o.v)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ── SearchField: the one search box ──────────────────────────────────
/** A search box with its icon, and a button that empties it once something is typed. */
function SearchField({
  value,
  onChange,
  ...input
}: Omit<ComponentProps<"input">, "value" | "onChange" | "type" | "className" | "ref"> & {
  value: string;
  onChange: (value: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="search-field">
      <Icon name="search" size={18} />
      <input
        ref={inputRef}
        type="search"
        autoComplete="off"
        {...input}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value ? (
        <IconButton
          icon="close"
          label={t("search.clear")}
          className="icon-btn"
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
        />
      ) : null}
    </div>
  );
}

// ── EmptyState: centered placeholder for empty lists ────────────────
function EmptyState({ title, sub }: { title: ReactNode; sub?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-mark">◌</div>
      <div className="empty-title">{title}</div>
      {sub ? <div className="empty-sub">{sub}</div> : null}
    </div>
  );
}

// ── InsightFeed: ranked findings, shared by Transaction and Fuel Insights ──
/** One ranked finding card — tone stripe, optional metric chip, confidence pill. */
function InsightCard({ insight }: { insight: Insight }) {
  return (
    <article className={"insight-card tone-" + insight.tone}>
      <div className="insight-card-head">
        <span className="insight-card-title">{insight.title}</span>
        <span className={"profile-confidence conf-" + insight.confidence.level}>
          {t(`level.${insight.confidence.level}`)}
        </span>
      </div>
      {insight.metric ? (
        <div className="insight-card-metric">
          <span className="insight-card-metric-label">{insight.metric.label}</span>
          <ReadableValue className="insight-card-metric-value">
            {insight.metric.value}
          </ReadableValue>
        </div>
      ) : null}
      <p className="insight-card-body">{insight.body}</p>
    </article>
  );
}

/** Render a ranked insight feed, or a quiet empty state when nothing stands out. */
function InsightFeed({
  insights,
  emptyLabel = t("insights.nothing"),
}: {
  insights: Insight[];
  emptyLabel?: string;
}) {
  if (!insights.length) {
    return <p className="panel-sub insight-feed-empty">{emptyLabel}</p>;
  }

  return (
    <div className="insight-feed">
      {insights.map((insight) => (
        <InsightCard key={insight.id} insight={insight} />
      ))}
    </div>
  );
}

type WalletPickerProps = {
  wallets: FinancialWallet[];
  value: string;
  onChange: (id: string) => void;
  onManage?: () => void;
  className?: string;
};

function WalletPicker({ wallets, value, onChange, onManage, className }: WalletPickerProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<Record<string, string | number>>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const chipRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const selected = wallets.find((w) => w.id === value) ?? wallets[0];

  const placeMenu = () => {
    const chip = chipRef.current;
    if (!chip) return;
    const r = chip.getBoundingClientRect();

    setMenuStyle({
      position: "fixed",
      ...dropdownPlacement(r),
      left: Math.max(
        12,
        Math.min(r.left, window.innerWidth - Math.min(320, window.innerWidth - 24) - 12),
      ),
      right: "auto",
      width: Math.min(320, window.innerWidth - 24),
      minWidth: Math.min(220, window.innerWidth - 24),
      zIndex: 60,
    });
  };

  useAnchoredMenu(open, setOpen, rootRef, menuRef, placeMenu);

  if (!selected) return null;

  const menu = open ? (
    <div ref={menuRef} className="wallet-menu" style={menuStyle}>
      {wallets.map((w) => {
        const cur = getCurrency(w.currency);
        return (
          <button
            key={w.id}
            type="button"
            className={"wallet-menu-item" + (w.id === selected.id ? " active" : "")}
            onClick={() => {
              onChange(w.id);
              setOpen(false);
            }}
          >
            <span className="wmi-name">{w.name}</span>
            <span className="wmi-cur num">
              {cur.code} · {cur.symbol}
            </span>
          </button>
        );
      })}
      {onManage ? (
        <>
          <div className="am-div" />
          <button
            type="button"
            className="wallet-menu-item manage"
            onClick={() => {
              onManage();
              setOpen(false);
            }}
          >
            <Icon name="edit" size={15} /> {t("wallet.manage")}
          </button>
        </>
      ) : null}
    </div>
  ) : null;

  return (
    <div
      className={"wallet-switch" + (className ? ` ${className}` : "")}
      data-tour="tour-wallet"
      ref={rootRef}
    >
      <button
        ref={chipRef}
        className="wallet-chip"
        aria-label={t("wallet.current", { name: selected.name, currency: selected.currency })}
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="wallet" size={16} />
        <span className="wallet-chip-name">{selected.name}</span>
        <span className="wallet-chip-compact" aria-hidden="true">
          {t("wallet.short")}
        </span>
        <span className="wallet-chip-cur num">{selected.currency}</span>
        <Icon name="chevD" size={14} />
      </button>
      {menu ? createPortal(menu, document.body) : null}
    </div>
  );
}

// ── Add / edit expense modal ────────────────────────────────────────
/**
 * `withdrawFrom` (subId → available balance) puts the modal into piggy-withdraw
 * mode: kind, wallet, category and recurrence stay fixed to what the caller
 * prefilled in `initial`. With several subcategories the user picks which one
 * to withdraw from, and the amount cannot exceed that subcategory's balance.
 * Used by the Piggies view's "Withdraw" action so a withdrawal can only ever
 * land back in the envelope it came from.
 *
 * On savings deposits (`kind === "expense"` + savings category), an optional
 * Capital picker adds the amount to a plan's pot; default is Piggies.
 */
/** Draft payload for creating (`id` absent) or updating (`id` set) an expense. */
type ExpenseDraft = Omit<Expense, "id"> & { id?: string };

function AddExpenseModal({
  initial,
  wallets,
  defaultWalletId,
  categoryIndex,
  capitalPlans = [],
  onSave,
  onClose,
  onDelete,
  title,
  withdrawFrom,
}: {
  initial?: Partial<Expense> | null;
  wallets: FinancialWallet[];
  defaultWalletId: string;
  categoryIndex: CategoryIndex;
  capitalPlans?: CapitalPlan[];
  onSave: (payload: ExpenseDraft) => void | Promise<void>;
  onClose: () => void;
  onDelete: (id: string, opts?: DeleteExpenseOpts) => void | Promise<void>;
  title?: string;
  withdrawFrom?: Record<string, number>;
}) {
  const t = useT();
  const editing = !!(initial && initial.id);
  const initialId = initial?.id;
  const initialDate = initial?.date;
  const locked = !!withdrawFrom;
  const initKind = initial?.kind ?? "expense";
  const { expenseCategories, incomeCategories, subById, catById } = categoryIndex;
  const firstSub = (id: string) => pickerSubs(catById[id])[0]?.id ?? id;
  const defaultExpenseCat = expenseCategories[0]?.id ?? "";
  const initSub = initial?.sub ? subById[initial.sub] : undefined;
  const initCat = initSub ? initSub.catId : defaultExpenseCat;
  const [kind, setKind] = useState(initKind);
  const [walletId, setWalletId] = useState(initial?.walletId ?? defaultWalletId);
  const [catId, setCatId] = useState(
    initKind === "income" ? (incomeCategories[0]?.id ?? "income") : initCat,
  );
  const [sub, setSub] = useState(
    initial?.sub
      ? initial.sub
      : firstSub(initKind === "income" ? (incomeCategories[0]?.id ?? "income") : defaultExpenseCat),
  );
  const [amount, setAmount] = useState(initial?.amount != null ? String(initial.amount) : "");
  const amountEvaluated = useMemo(() => evaluateExpression(amount), [amount]);
  const amountIsExpression = amountEvaluated !== null && !isPlainNumber(amount);
  const [date, setDate] = useState(initial?.date ? initial.date : TODAY_ISO);
  const [note, setNote] = useState(initial?.note ? initial.note : "");
  const initRecurring = normalizeRecurring(initial?.recurring);
  const [recurringOn, setRecurringOn] = useState(initRecurring !== false);
  const [recurringFreq, setRecurringFreq] = useState<RecurringInterval>(
    initRecurring !== false ? initRecurring : "monthly",
  );
  const [scopeOpen, setScopeOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [capitalPlanId, setCapitalPlanId] = useState(initial?.capitalPlanId ?? "");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const busy = saving || deleting;
  const fields = JSON.stringify([
    kind,
    walletId,
    catId,
    sub,
    amount,
    date,
    note,
    recurringOn,
    recurringFreq,
    capitalPlanId,
  ]);
  const [baseline] = useState(fields);
  /* `saving` state alone isn't enough — two clicks landing in the same task
     (a touch device's synthesized click racing the real one, or a fast
     double-tap) can both read `busy === false` before React commits the
     first `setSaving(true)`, minting two `clientObjectId()`s and queuing two
     creates. A ref flips synchronously, so the second call always sees it. */
  const savingRef = useRef(false);
  const selectedWallet = wallets.find((w) => w.id === walletId) ?? wallets[0];
  const cur = getCurrency(selectedWallet?.currency);
  const visibleCategories = kind === "income" ? incomeCategories : expenseCategories;
  const showCapitalPicker =
    !locked && kind === "expense" && isSavingsCategory(catById[catId]) && capitalPlans.length > 0;
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLFormElement>(null);
  const { dismiss } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    onDismiss: busy ? false : onClose,
    dirty: fields !== baseline,
  });

  const switchKind = (next: "expense" | "income") => {
    setKind(next);
    setCapitalPlanId("");
    if (next === "income") {
      const first = incomeCategories[0];
      setCatId(first?.id ?? "income");
      setSub(firstSub(first?.id ?? "income"));
    } else {
      const first = expenseCategories[0];
      setCatId(first?.id ?? "");
      setSub(firstSub(first?.id ?? ""));
    }
  };

  const chooseCat = (id: string) => {
    setCatId(id);
    setSub(firstSub(id));
    if (!isSavingsCategory(catById[id])) setCapitalPlanId("");
  };
  const maxAmount = withdrawFrom?.[sub];
  const overMax = maxAmount != null && amountEvaluated != null && amountEvaluated > maxAmount;
  const valid = amountEvaluated != null && amountEvaluated > 0 && date && !overMax;
  const submit = async () => {
    if (!valid || !walletId || busy || savingRef.current) return;
    savingRef.current = true;
    const payload: ExpenseDraft = {
      id: initial?.id,
      walletId,
      kind,
      date,
      sub,
      amount: Math.round(amountEvaluated * 100) / 100,
      note:
        note.trim() || (subById[sub] ? subcategoryName(subById[sub]) : t("transaction.untitled")),
      recurring: recurringOn ? recurringFreq : false,
      ...(initial?.eventId ? { eventId: initial.eventId } : {}),
    };
    if (showCapitalPicker) {
      if (capitalPlanId) payload.capitalPlanId = capitalPlanId;
      else if (editing) payload.capitalPlanId = "";
    }
    setSaving(true);
    setError("");
    try {
      await onSave(payload);
    } catch (e) {
      setError(errorText(e, t("transaction.saveFailed")));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  /** Start delete — ask for scope when recurring, otherwise confirm once. */
  const requestDelete = () => {
    if (!initial?.id || busy) return;
    if (isRecurring({ recurring: initial.recurring ?? false })) {
      setScopeOpen(true);
      return;
    }
    setConfirmOpen(true);
  };

  return (
    <div
      ref={scrimRef}
      className="modal-scrim center journal-detail-scrim"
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
          submit();
        }}
      >
        <div className="modal-head">
          <h3>{title ?? (editing ? t("transaction.edit") : t("transaction.add"))}</h3>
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
          {!locked ? (
            <>
              <label className="fld-label">{t("transaction.type")}</label>
              <Segmented
                label={t("transaction.typeLabel")}
                options={[
                  { v: "expense", label: t("money.expense") },
                  { v: "income", label: t("money.income") },
                ]}
                value={kind}
                onChange={switchKind}
              />
            </>
          ) : null}

          {!locked && wallets.length > 1 ? (
            <div className="txn-wallet-field">
              <label className="fld-label">{t("wallet.one")}</label>
              <WalletPicker
                wallets={wallets}
                value={walletId}
                onChange={setWalletId}
                className="wallet-switch--block"
              />
            </div>
          ) : null}

          {withdrawFrom && Object.keys(withdrawFrom).length > 1 ? (
            <>
              <label className="fld-label">{t("piggy.withdrawSource")}</label>
              <div className="sub-row">
                {Object.keys(withdrawFrom).map((id) => (
                  <button
                    key={id}
                    type="button"
                    className={"sub-chip" + (sub === id ? " active" : "")}
                    onClick={() => setSub(id)}
                  >
                    {subById[id] ? subcategoryName(subById[id]) : id}
                  </button>
                ))}
              </div>
              <div className="event-div" />
            </>
          ) : null}

          {amountIsExpression ? (
            <FadeIn className="amount-live-total">
              = {fmtMoney(amountEvaluated, { currency: selectedWallet?.currency })}
            </FadeIn>
          ) : null}
          {overMax ? (
            <FadeIn className="amount-live-total is-down">
              {t("piggy.max", {
                maxAmount: fmtMoney(maxAmount, { currency: selectedWallet?.currency }),
              })}
            </FadeIn>
          ) : null}
          <div className={"amount-field" + (kind === "income" ? " amount-field--income" : "")}>
            <span className="amount-cur">
              {kind === "income" ? "+" : ""}
              {cur.symbol}
            </span>
            <input
              type="text"
              inputMode="text"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              onBlur={() => {
                if (amountIsExpression) setAmount(String(amountEvaluated));
              }}
            />
            <AmountCalculator value={amount} onUse={setAmount} />
          </div>

          {!locked ? (
            <>
              <div className="event-div" />
              <label className="fld-label">
                {kind === "income" ? t("transaction.source") : t("category.one")}
              </label>
              <div className="cat-grid">
                {visibleCategories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={"cat-chip" + (catId === c.id ? " active" : "")}
                    style={
                      catId === c.id
                        ? { borderColor: c.color, background: c.color + "16" }
                        : undefined
                    }
                    onClick={() => chooseCat(c.id)}
                  >
                    <span className="cc-glyph" style={{ color: c.color }}>
                      {displayGlyph(c.glyph, c.id)}
                    </span>
                    <span className="cc-label">{categoryName(c)}</span>
                  </button>
                ))}
              </div>

              <div className="event-div" />
              <label className="fld-label">{t("category.sub")}</label>
              <div className="sub-row">
                {pickerSubs(catById[catId], sub).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={"sub-chip" + (sub === s.id ? " active" : "")}
                    onClick={() => setSub(s.id)}
                  >
                    {subcategoryName(s)}
                  </button>
                ))}
              </div>
              <div className="event-div" />
            </>
          ) : null}

          {showCapitalPicker ? (
            <>
              <label className="fld-label">{t("piggy.allocateTo")}</label>
              <div className="sub-row">
                <button
                  type="button"
                  className={"sub-chip" + (!capitalPlanId ? " active" : "")}
                  onClick={() => setCapitalPlanId("")}
                >
                  {t("piggy.plain")}
                </button>
                {capitalPlans.map((plan: CapitalPlan) => (
                  <button
                    key={plan.id}
                    type="button"
                    className={"sub-chip" + (capitalPlanId === plan.id ? " active" : "")}
                    onClick={() => setCapitalPlanId(plan.id)}
                  >
                    {plan.glyph} {plan.name}
                  </button>
                ))}
              </div>
              <div className="event-div" />
            </>
          ) : null}

          <div className="fld-2col">
            <div>
              <label className="fld-label">{t("date.label")}</label>
              <DatePicker value={date} onChange={setDate} />
            </div>
            <div>
              <label className="fld-label">{t("transaction.note")}</label>
              <input
                className="text-in"
                type="text"
                placeholder={t("state.optional")}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </div>

          {!locked ? (
            <>
              <label className="toggle-line tight">
                <input
                  type="checkbox"
                  checked={recurringOn}
                  onChange={(e) => setRecurringOn(e.target.checked)}
                />
                <span className="toggle-ui" /> <span>{t("nav.recurring")}</span>
              </label>
              {recurringOn ? (
                <div className="wallet-seg">
                  <Segmented
                    label={t("recurring.interval")}
                    options={[
                      { v: "monthly", label: t("repeat.monthly") },
                      { v: "quarterly", label: t("repeat.quarterly") },
                      { v: "yearly", label: t("repeat.yearly") },
                    ]}
                    value={recurringFreq}
                    onChange={setRecurringFreq}
                  />
                </div>
              ) : null}
            </>
          ) : null}
          {error ? (
            <p className="auth-error auth-error--gap" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="modal-foot">
          {editing ? (
            <IconButton
              icon="trash"
              label={deleting ? t("state.deleting") : t("action.delete")}
              busy={deleting}
              className="ghost-btn danger"
              onClick={requestDelete}
              disabled={busy}
            />
          ) : (
            <span />
          )}
          <div className="mf-right">
            <IconButton icon="close" label={t("action.cancel")} onClick={dismiss} disabled={busy} />
            <button className="primary-btn" type="submit" disabled={!valid || busy}>
              {saving
                ? t("state.saving")
                : locked
                  ? t("piggy.withdraw")
                  : editing
                    ? t("action.saveChanges")
                    : kind === "income"
                      ? t("transaction.addIncome")
                      : t("transaction.addExpense")}
            </button>
          </div>
        </div>
      </form>
      {scopeOpen && initialId ? (
        <DeleteScopeDialog
          title={t("scope.titleTransaction")}
          onCancel={() => setScopeOpen(false)}
          onConfirm={async (scope) => {
            setDeleting(true);
            try {
              await onDelete(initialId, { scope, fromDate: initialDate });
            } finally {
              setDeleting(false);
            }
            setScopeOpen(false);
          }}
        />
      ) : null}
      {confirmOpen && initialId ? (
        <ConfirmDialog
          title={t("transaction.deleteTitle")}
          message={
            initial?.note
              ? t("transaction.deleteConfirm", { note: initial.note })
              : t("transaction.deleteThis")
          }
          onCancel={() => setConfirmOpen(false)}
          onConfirm={async () => {
            setDeleting(true);
            try {
              await onDelete(initialId);
            } finally {
              setDeleting(false);
            }
            setConfirmOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

export {
  AddExpenseModal,
  CatGlyph,
  ConfirmDialog,
  DeleteScopeDialog,
  EmptyState,
  Icon,
  IconButton,
  InsightFeed,
  MonthSwitcher,
  SearchField,
  Segmented,
  SummaryCard,
  TransactionRow,
  WalletPicker,
  glyphTint,
};
