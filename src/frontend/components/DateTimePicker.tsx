import { useT } from "@/frontend/lib/hooks/useT";
import { t } from "@/lib/i18n";
import { Segmented } from "@/frontend/components/ui";
import { useModalMotion } from "@/frontend/lib/animate";
import {
  MAX_MONTH_KEY,
  MIN_MONTH_KEY,
  TODAY_ISO,
  dayLabel,
  fmtTime,
  weekdayLabels,
  monthLabel,
  pad,
} from "@/frontend/lib/data";
import { PRESETS, rangeDays, type Range } from "@/lib/progress";
import { spanDays } from "@/lib/schedule";
import { CalendarBlank, CaretDown, CaretLeft, CaretRight, Clock } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const PICKER_ICONS = {
  calendar: CalendarBlank,
  clock: Clock,
  chevL: CaretLeft,
  chevR: CaretRight,
  chevD: CaretDown,
};

function PickerIcon({
  name,
  size = 16,
}: {
  name: "calendar" | "clock" | "chevL" | "chevR" | "chevD";
  size?: number;
}) {
  const Glyph = PICKER_ICONS[name];
  return <Glyph size={size} />;
}

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

function usePickerPortal() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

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

  return { open, setOpen, rootRef, triggerRef, menuRef };
}

function getCalendarLayout(year: number, month: number) {
  const daysInMonth = new Date(year, month, 0).getDate();
  const startOffset = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  return { daysInMonth, startOffset };
}

/** A picked date in words, or a placeholder when there is none. */
function datePickerLabel(iso: string) {
  return iso ? dayLabel(iso, true) : t("state.optional");
}

/** Split HH:MM into 12-hour parts; an unset or malformed value opens the menu at 9:00 AM. */
function parseTime24(t: string) {
  const [hRaw, mRaw] = (t || "09:00").split(":").map(Number);
  const h = hRaw ?? 9;
  const m = mRaw ?? 0;
  const ap = h < 12 ? "AM" : "PM";
  const h12 = ((h + 11) % 12) + 1;
  return { h12, m, ap: ap as "AM" | "PM" };
}

function toTime24(h12: number, m: number, ap: "AM" | "PM") {
  let h = h12 % 12;
  if (ap === "PM") h += 12;
  return `${pad(h)}:${pad(m)}`;
}

function monthKey(y: number, m: number) {
  return `${y}-${pad(m)}`;
}

/** Split a "YYYY-MM-DD" (or "YYYY-MM") string into its year/month parts. */
function parseYearMonth(iso: string) {
  const [y, m] = iso.split("-").map(Number);

  return { y: y ?? new Date().getFullYear(), m: m ?? 1 };
}

/** One month of days to choose from, opening on the month of `start`. */
function MonthGrid({
  start,
  dayClass,
  earliest = "",
  latest,
  onPick,
}: {
  start: string;
  /** Extra class of a day: `active` when chosen. */
  dayClass: (iso: string) => string;
  /** First day that can be chosen, where earlier ones hold nothing. */
  earliest?: string;
  /** Last day that can be chosen, where later ones make no sense. */
  latest?: string;
  onPick: (iso: string) => void;
}) {
  const t = useT();
  const [{ y: viewY, m: viewM }, setView] = useState(() => parseYearMonth(start));
  const viewKey = monthKey(viewY, viewM);
  const firstKey = earliest ? earliest.slice(0, 7) : MIN_MONTH_KEY;
  const lastKey = latest ? latest.slice(0, 7) : MAX_MONTH_KEY;

  /** Show the month before or after. */
  const goMonth = (delta: number) => {
    const d = new Date(viewY, viewM - 1 + delta, 1);
    const key = monthKey(d.getFullYear(), d.getMonth() + 1);
    if (key < firstKey || key > lastKey) return;
    setView({ y: d.getFullYear(), m: d.getMonth() + 1 });
  };

  const { daysInMonth, startOffset } = getCalendarLayout(viewY, viewM);

  return (
    <>
      <div className="picker-cal-head">
        <button
          type="button"
          className="picker-nav-btn"
          disabled={viewKey <= firstKey}
          onClick={() => goMonth(-1)}
          aria-label={t("date.prevMonth")}
        >
          <PickerIcon name="chevL" />
        </button>
        <span className="picker-cal-title">{monthLabel(viewKey, true)}</span>
        <button
          type="button"
          className="picker-nav-btn"
          disabled={viewKey >= lastKey}
          onClick={() => goMonth(1)}
          aria-label={t("date.nextMonth")}
        >
          <PickerIcon name="chevR" />
        </button>
      </div>
      <div className="picker-cal-wd">
        {weekdayLabels().map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="picker-cal-grid">
        {Array.from({ length: daysInMonth }, (_, i) => {
          const day = i + 1;
          const pos = startOffset + i;
          const iso = `${viewKey}-${pad(day)}`;
          const extra = dayClass(iso);

          return (
            <button
              key={day}
              type="button"
              className={
                "picker-cal-day" + (extra ? ` ${extra}` : "") + (iso === TODAY_ISO ? " today" : "")
              }
              style={{ gridColumn: (pos % 7) + 1, gridRow: Math.floor(pos / 7) + 1 }}
              aria-pressed={extra ? true : undefined}
              disabled={iso < earliest || (latest ? iso > latest : false)}
              onClick={() => onPick(iso)}
            >
              {day}
            </button>
          );
        })}
      </div>
    </>
  );
}

type DatePickerProps = {
  value: string;
  onChange: (iso: string) => void;
  className?: string;
};

export function DatePicker({ value, onChange, className }: DatePickerProps) {
  const t = useT();
  const { open, setOpen, rootRef, triggerRef, menuRef } = usePickerPortal();
  const scrimRef = useRef<HTMLDivElement>(null);
  const { requestClose } = useModalMotion(scrimRef, menuRef, { variant: "picker", active: open });

  const menu = open ? (
    <div
      ref={scrimRef}
      className="picker-scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose(() => setOpen(false));
      }}
    >
      <div
        ref={menuRef}
        className="picker-menu picker-menu--date"
        role="dialog"
        aria-modal="true"
        aria-label={t("date.choose")}
      >
        <MonthGrid
          start={value || TODAY_ISO}
          dayClass={(iso) => (iso === value ? "active" : "")}
          onPick={(iso) => {
            onChange(iso);
            setOpen(false);
          }}
        />
      </div>
    </div>
  ) : null;

  return (
    <div className={"picker-wrap" + (className ? ` ${className}` : "")} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="picker-trigger"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
      >
        <span className={"picker-trigger-label" + (value ? "" : " is-placeholder")}>
          <PickerIcon name="calendar" />
          {datePickerLabel(value)}
        </span>
        <PickerIcon name="chevD" />
      </button>
      {menu ? createPortal(menu, document.body) : null}
    </div>
  );
}

/** Two days as "5 Dec – 18 Dec 2026", with the first year only when it differs. */
export const rangeText = (from: string, to: string) =>
  `${dayLabel(from, from.slice(0, 4) !== to.slice(0, 4))} – ${dayLabel(to, true)}`;

/** Quick lengths and a calendar to pick two days on. Mounted on open, so it starts fresh. */
function RangeMenu({
  value,
  today,
  earliest,
  onPick,
}: {
  value: Range;
  today: string;
  earliest?: string;
  onPick: (range: Range) => void;
}) {
  const t = useT();
  const [[from, to], setDays] = useState<[string, string | null]>(() => {
    const now = rangeDays(value, today, earliest);

    return [now.from, now.to];
  });

  /** The first tap starts a new range, the second ends it, whichever day is earlier. */
  const pickDay = (iso: string) =>
    setDays(to ? [iso, null] : iso < from ? [iso, from] : [from, iso]);

  return (
    <>
      <Segmented<string>
        label={t("range.quick")}
        value={typeof value === "string" ? value : ""}
        onChange={(preset) => onPick(preset as Range)}
        options={PRESETS.map((v) => ({ v, label: t(`range.${v}`) }))}
      />
      <MonthGrid
        start={to ?? from}
        earliest={earliest}
        latest={today}
        dayClass={(iso) =>
          iso === from || iso === to ? "active" : to && iso > from && iso < to ? "between" : ""
        }
        onPick={pickDay}
      />
      <div className="range-foot">
        <p role="status">
          {to ? (
            <>
              {rangeText(from, to)}
              <small>{t("range.days", { n: spanDays({ date: from, endDate: to }) })}</small>
            </>
          ) : (
            <>
              {dayLabel(from, true)}
              <small>{t("range.pickEnd")}</small>
            </>
          )}
        </p>
        <button
          type="button"
          className="primary-btn"
          disabled={!to}
          onClick={() => to && onPick({ from, to })}
        >
          {t("range.show")}
        </button>
      </div>
    </>
  );
}

/** One button that names the range and opens the quick lengths and a calendar. Show its dates nearby. */
export function RangePicker({
  value,
  today,
  earliest,
  onChange,
}: {
  value: Range;
  today: string;
  /** First day that can be picked. */
  earliest?: string;
  onChange: (range: Range) => void;
}) {
  const t = useT();
  const { open, setOpen, rootRef, triggerRef, menuRef } = usePickerPortal();
  const scrimRef = useRef<HTMLDivElement>(null);
  const { requestClose } = useModalMotion(scrimRef, menuRef, { variant: "picker", active: open });

  return (
    <div className="picker-wrap range-picker" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="picker-trigger"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
      >
        <span className="picker-trigger-label">
          <PickerIcon name="calendar" />
          {t(typeof value === "string" ? `range.${value}` : "range.custom")}
        </span>
        <PickerIcon name="chevD" />
      </button>
      {open
        ? createPortal(
            <div
              ref={scrimRef}
              className="picker-scrim"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) requestClose(() => setOpen(false));
              }}
            >
              <div
                ref={menuRef}
                className="picker-menu picker-menu--date"
                role="dialog"
                aria-modal="true"
                aria-label={t("range.choose")}
              >
                <RangeMenu
                  value={value}
                  today={today}
                  earliest={earliest}
                  onPick={(range) => {
                    onChange(range);
                    setOpen(false);
                  }}
                />
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

type TimePickerProps = {
  value: string;
  onChange: (time: string) => void;
  className?: string;
  disabled?: boolean;
  /** Shown when `value` is empty (e.g. an end time that was never set). */
  placeholder?: string;
};

export function TimePicker({ value, onChange, className, disabled, placeholder }: TimePickerProps) {
  const t = useT();
  const { open, setOpen, rootRef, triggerRef, menuRef } = usePickerPortal();
  const scrimRef = useRef<HTMLDivElement>(null);
  const { requestClose } = useModalMotion(scrimRef, menuRef, {
    variant: "picker",
    active: open && !disabled,
  });
  const parsed = parseTime24(value);
  const hourRef = useRef<HTMLButtonElement>(null);
  const minRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    hourRef.current?.scrollIntoView({ block: "center" });
    minRef.current?.scrollIntoView({ block: "center" });
  }, [open]);

  const setPart = (h12: number, m: number, ap: "AM" | "PM") => {
    onChange(toTime24(h12, m, ap));
  };

  const menu =
    open && !disabled ? (
      <div
        ref={scrimRef}
        className="picker-scrim"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) requestClose(() => setOpen(false));
        }}
      >
        <div
          ref={menuRef}
          className="picker-menu picker-menu--time"
          role="dialog"
          aria-label={t("time.choose")}
          aria-modal="true"
        >
          <div className="picker-time-cols">
            <div className="picker-time-col">
              <span className="picker-time-label">{t("time.hour")}</span>
              <div className="picker-time-list">
                {HOURS.map((h) => (
                  <button
                    key={h}
                    ref={parsed.h12 === h ? hourRef : undefined}
                    type="button"
                    className={"picker-time-item" + (parsed.h12 === h ? " active" : "")}
                    onClick={() => setPart(h, parsed.m, parsed.ap)}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>
            <div className="picker-time-col">
              <span className="picker-time-label">{t("time.minute")}</span>
              <div className="picker-time-list">
                {MINUTES.map((m) => (
                  <button
                    key={m}
                    ref={parsed.m === m ? minRef : undefined}
                    type="button"
                    className={"picker-time-item num" + (parsed.m === m ? " active" : "")}
                    onClick={() => setPart(parsed.h12, m, parsed.ap)}
                  >
                    {pad(m)}
                  </button>
                ))}
              </div>
            </div>
            <div className="picker-time-col picker-time-col--ap">
              <span className="picker-time-label"> </span>
              <div className="picker-time-list">
                {(["AM", "PM"] as const).map((ap) => (
                  <button
                    key={ap}
                    type="button"
                    className={"picker-time-item" + (parsed.ap === ap ? " active" : "")}
                    onClick={() => setPart(parsed.h12, parsed.m, ap)}
                  >
                    {t(ap === "AM" ? "time.amShort" : "time.pmShort")}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    ) : null;

  return (
    <div className={"picker-wrap" + (className ? ` ${className}` : "")} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="picker-trigger"
        aria-expanded={open}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => !disabled && setOpen((o) => !o)}
      >
        <span className={"picker-trigger-label" + (value ? "" : " is-placeholder")}>
          <PickerIcon name="clock" />
          {value ? fmtTime(value) : (placeholder ?? "")}
        </span>
        <PickerIcon name="chevD" />
      </button>
      {menu ? createPortal(menu, document.body) : null}
    </div>
  );
}
