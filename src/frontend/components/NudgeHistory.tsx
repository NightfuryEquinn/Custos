import { errorText } from "@/frontend/lib/error-text";
import { useT } from "@/frontend/lib/hooks/useT";
import { useRef, useState } from "react";
import { monthLog, type Nudge } from "@/lib/nudge";
import { dayLabel, monthLabel, weekdayLabels } from "@/frontend/lib/data";
import { weekdayOf } from "@/lib/daily";
import { Icon, IconButton } from "./ui";

export function NudgeBloom({ count, target }: { count: number; target: number }) {
  const petals = Math.min(8, Math.floor((count / target) * 8));
  return (
    <svg className="nudge-bloom" viewBox="0 0 160 160" aria-hidden="true" focusable="false">
      <path d="M80 88 Q72 120 84 151" fill="none" stroke="currentColor" strokeWidth="3" />
      <ellipse
        cx="67"
        cy="123"
        rx="17"
        ry="7"
        transform="rotate(30 67 123)"
        className="bloom-leaf"
      />
      <ellipse
        cx="91"
        cy="138"
        rx="16"
        ry="6"
        transform="rotate(-25 91 138)"
        className="bloom-leaf"
      />
      {Array.from({ length: 8 }, (_, i) => (
        <ellipse
          key={i}
          cx="80"
          cy="43"
          rx="13"
          ry="26"
          transform={`rotate(${i * 45} 80 76)`}
          className={i < petals ? "bloom-petal grown" : "bloom-petal"}
        />
      ))}
      <circle cx="80" cy="76" r="16" className="bloom-heart" />
    </svg>
  );
}

/** Largest count a day can be corrected to. */
const MAX_COUNT = 99_999;

export function NudgeHistory({
  row,
  today,
  month: initialMonth,
  initialDay,
  onAdjust,
}: {
  row: Nudge;
  today: string;
  month: string;
  initialDay?: string;
  /** Change one day's count by this much. */
  onAdjust: (day: string, change: number) => Promise<unknown>;
}) {
  const t = useT();
  /** The count being typed for the selected day; null when not editing. */
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  /* The change is relative, so saving twice would apply it twice. */
  const savingRef = useRef(false);
  const editRef = useRef<HTMLButtonElement>(null);
  const [month, setMonth] = useState(initialDay?.slice(0, 7) ?? initialMonth);
  const [selectedDay, setDay] = useState<string | null>(initialDay ?? null);
  const day = selectedDay?.startsWith(month)
    ? selectedDay
    : today.startsWith(month)
      ? today
      : `${month}-01`;
  const [year, monthNumber] = month.split("-").map(Number);
  const days = new Date(Date.UTC(year!, monthNumber!, 0)).getUTCDate();
  const counts = Object.fromEntries(monthLog(row, month));
  const earliest = [
    row.createdAt.slice(0, 7),
    row.progress.day.slice(0, 7),
    ...Object.keys(row.history ?? {}).map((date) => date.slice(0, 7)),
  ].sort()[0]!;
  const browse = (direction: number) => {
    const date = new Date(Date.UTC(year!, monthNumber! - 1 + direction, 1));
    setMonth(date.toISOString().slice(0, 7));
    pickDay(null);
  };
  /** Leave the count editor without saving. */
  const closeEditor = () => {
    setDraft(null);
    setError("");
  };
  /** Show another day, dropping any unsaved count. */
  const pickDay = (date: string | null) => {
    setDay(date);
    closeEditor();
  };
  /** Close the editor and keep keyboard focus on the button that opened it. */
  const finishEditor = () => {
    closeEditor();
    requestAnimationFrame(() => editRef.current?.focus());
  };
  /** Save the typed count as the difference from what the day already has. */
  const saveCount = async () => {
    if (draft === null || savingRef.current) return;
    const count = Number(draft);
    if (!draft.trim() || !Number.isInteger(count) || count < 0 || count > MAX_COUNT) {
      setError(t("nudge.countInvalid", { max: MAX_COUNT }));
      return;
    }
    const change = count - (counts[day] ?? 0);
    savingRef.current = true;
    try {
      if (change) await onAdjust(day, change);
      finishEditor();
    } catch (err) {
      setError(errorText(err, t("nudge.updateFailed")));
    } finally {
      savingRef.current = false;
    }
  };
  return (
    <div className="nudge-history">
      <div className="nudge-history-head">
        <h3 aria-live="polite">{monthLabel(month, true)}</h3>
        <div className="nudge-history-nav">
          <button
            type="button"
            className="icon-btn"
            aria-label={t("nudge.prevMonth", { title: row.title })}
            disabled={month <= earliest}
            onClick={() => browse(-1)}
          >
            <Icon name="chevL" size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={t("nudge.nextMonth", { title: row.title })}
            disabled={month >= today.slice(0, 7)}
            onClick={() => browse(1)}
          >
            <Icon name="chevR" size={16} />
          </button>
        </div>
      </div>
      <div className="nudge-calendar-scroll">
        <div className="nudge-calendar" aria-label={`${row.title}: ${monthLabel(month, true)}`}>
          {weekdayLabels().map((label) => (
            <span key={label} aria-hidden="true">
              {label.replace("周", "").slice(0, 1)}
            </span>
          ))}
          {Array.from({ length: days }, (_, index) => {
            const date = `${month}-${String(index + 1).padStart(2, "0")}`;
            const count = counts[date] ?? 0;
            return (
              <button
                type="button"
                key={date}
                data-search-id={`nudge:${row.id}:${date}`}
                style={index === 0 ? { gridColumnStart: weekdayOf(date) + 1 } : undefined}
                className={`nudge-calendar-day${count >= row.target ? " met" : count > 0 ? " growing" : ""}`}
                aria-pressed={date === day}
                disabled={date > today}
                aria-label={`${dayLabel(date, true)}: ${count} ${row.unit}`}
                onClick={() => pickDay(date)}
              >
                {index + 1}
                {count > 0 ? (
                  <span aria-hidden="true">{count >= row.target ? "✓" : "·"}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
      {draft === null ? (
        <div className="nudge-calendar-total">
          <strong>{dayLabel(day, true)}</strong>
          <span role="status">
            {counts[day] ?? 0} {row.unit}
          </span>
          {day <= today ? (
            <IconButton
              icon="edit"
              label={t("nudge.editDay", { title: row.title, day: dayLabel(day, true) })}
              className="ghost-btn sm"
              ref={editRef}
              onClick={() => setDraft(String(counts[day] ?? 0))}
            />
          ) : null}
        </div>
      ) : (
        <form
          className="nudge-calendar-total"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void saveCount();
          }}
        >
          <strong>{dayLabel(day, true)}</strong>
          <input
            className="text-in nudge-day-count"
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_COUNT}
            step={1}
            autoFocus
            value={draft}
            aria-label={t("nudge.dayCount", { day: dayLabel(day, true), unit: row.unit })}
            aria-invalid={!!error}
            aria-describedby={error ? `nudge-day-error-${row.id}` : undefined}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") finishEditor();
            }}
          />
          <IconButton
            icon="close"
            label={t("action.cancel")}
            className="ghost-btn sm"
            onClick={finishEditor}
          />
          <button type="submit" className="primary-btn">
            {t("action.save")}
          </button>
        </form>
      )}
      {error ? (
        <p className="auth-error" role="alert" id={`nudge-day-error-${row.id}`}>
          {error}
        </p>
      ) : null}
      <p className="panel-sub">{t("nudge.shading", { target: row.target, unit: row.unit })}</p>
    </div>
  );
}
