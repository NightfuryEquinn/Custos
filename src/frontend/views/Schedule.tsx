import { errorText } from "@/frontend/lib/error-text";
import { AmountCalculator } from "@/frontend/components/AmountCalculator";
import { useT } from "@/frontend/lib/hooks/useT";
import { DatePicker, TimePicker } from "@/frontend/components/DateTimePicker";
import { CategoryPicker } from "@/frontend/components/CategoryPicker";
import { OptionPicker } from "@/frontend/components/OptionPicker";
import { useModalMotion } from "@/frontend/lib/animate";
import { FadeIn } from "@/frontend/components/FadeIn";
import {
  ConfirmDialog,
  DeleteScopeDialog,
  EmptyState,
  Icon,
  SummaryCard,
  glyphTint,
} from "@/frontend/components/ui";
import {
  CURRENT_MONTH_KEY,
  EVENT_CATS,
  REPEATS,
  TODAY_ISO,
  collapseRecurringToNext,
  dayLabel,
  eventCatMeta,
  eventDaysByMonth,
  eventDaysForDay,
  eventSpanLabel,
  eventTimeLabel,
  fmtCommentTime,
  fmtMoney,
  roundMoney,
  fmtTime,
  getCurrency,
  leadLabel,
  leadTimesForEvent,
  monthLabel,
  repeatLabel,
  weekdayLabel,
  weekdayLabels,
} from "@/frontend/lib/data";
import type { EventDay } from "@/frontend/lib/data";
import { isActiveHoldOccurrence } from "@/frontend/lib/envelope-holds";
import { evaluateExpression, isPlainNumber } from "@/frontend/lib/arithmetic";
import { useAccountNotifyEmail } from "@/frontend/lib/hooks/useAccountNotifyEmail";
import { readCachedNotifyChannel } from "@/frontend/lib/notify-channel-cache";
import { allowsEmail } from "@/lib/notify-channel";
import type { CategoryIndex, EventComment, LedgerEvent } from "@/frontend/lib/types";
import type { DeleteScope } from "@/lib/delete-scope";
import { CATEGORY_GLYPH_OPTIONS, displayGlyph } from "@/lib/glyphs";
import { shiftIso } from "@/lib/schedule";
import { isRepeatAllowedForSpan, spanDaysBetween } from "@/lib/event-rules";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";

/*
 * Schedule view
 * ─────────────
 *   Schedule   — month calendar + upcoming agenda
 *   EventModal — add / edit an event, incl. email-reminder opt-in
 */

/* EVENT_CATS always has a "custom" entry, so this is the safe default when an
 * event's own catId can't be resolved to a known category. */
const FALLBACK_CAT_META = EVENT_CATS.find((c) => c.id === "custom")!;

/** Occurrences covering each day in [startIso, endIso], earliest first per day. */
function occurrencesInRange(events: LedgerEvent[], startIso: string, endIso: string) {
  const out: Array<EventDay<LedgerEvent>> = [];
  for (let iso = startIso; iso <= endIso; iso = shiftIso(iso, 1)) {
    out.push(...eventDaysForDay(events, iso));
  }
  return out;
}

function normalizeLead(lead: string, allDay: boolean): string {
  const allowed = leadTimesForEvent(allDay);
  return allowed.some((l) => l.id === lead) ? lead : allDay ? "1d" : "at";
}

/** Default end time one hour after start, or empty when that would not be later. */
function defaultEndTimeAfter(time: string): string {
  const [hRaw, mRaw] = (time || "09:00").split(":").map(Number);
  const total = Math.min((hRaw ?? 9) * 60 + (mRaw ?? 0) + 60, 23 * 60 + 59);
  const next = `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

  return next > time ? next : "";
}

function AgendaEventRow({
  day,
  currency,
  onEditEvent,
}: {
  day: EventDay<LedgerEvent>;
  currency: string;
  onEditEvent: (ev: LedgerEvent, occurrenceIso: string) => void;
}) {
  const t = useT();
  const { ev, startIso } = day;
  const c = eventCatMeta(ev) ?? FALLBACK_CAT_META;
  /*
   * The hold is reserved once for the whole run, so the badge belongs on the
   * first day only — repeating it would read as a charge every day.
   */
  const holdActive = day.dayIndex === 0 && isActiveHoldOccurrence(ev, startIso);
  const spanLabel = eventSpanLabel(day);
  return (
    <button
      type="button"
      className="agenda-row"
      data-animate="fade-up"
      onClick={() => onEditEvent(ev, startIso)}
    >
      <span className="ag-glyph" style={glyphTint(c.color)}>
        {displayGlyph(c.glyph, c.id)}
      </span>
      <span className="ag-main">
        <span className="ag-title">
          {ev.title}
          {ev.repeat !== "once" && (
            <span className="ag-rep" title={repeatLabel(ev)}>
              <Icon name="repeat" size={12} />
            </span>
          )}
          {holdActive ? (
            <span className="ag-hold" title={t("budget.holdActive")}>
              <Icon name="lock" size={11} />
              {fmtMoney(ev.budgetHoldAmount ?? 0, { currency })}
            </span>
          ) : null}
          {ev.comments && ev.comments.length > 0 && (
            <span className="ag-cmt">
              <Icon name="comment" size={12} /> {ev.comments.length}
            </span>
          )}
        </span>
        <span className="ag-sub">
          <span>{c.name}</span>
          {ev.notify ? (
            <span className="ag-bell">
              <Icon name="bell" size={11} />
              <span>{leadLabel(ev.lead, ev.allDay)}</span>
            </span>
          ) : null}
        </span>
        {spanLabel ? <span className="ag-span-row">{spanLabel}</span> : null}
      </span>
      <span className="ag-time">{eventTimeLabel(ev, day)}</span>
    </button>
  );
}

// ── Schedule (calendar + agenda) ────────────────────────────────────
export function Schedule({
  events,
  month,
  currency,
  onAddEvent,
  onEditEvent,
  onSelectedDayChange,
}: {
  events: LedgerEvent[];
  month: string;
  currency: string;
  onAddEvent: (iso: string) => void;
  onEditEvent: (ev: LedgerEvent, occurrenceIso: string) => void;
  /** Reports the clicked day so the page's Add event action can default to it. */
  onSelectedDayChange?: (iso: string | null) => void;
}) {
  const t = useT();
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  useEffect(() => {
    onSelectedDayChange?.(selectedDay);
    return () => onSelectedDayChange?.(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- report changes of the day only, not a new callback
  }, [selectedDay]);
  const [y, m] = month.split("-").map(Number);
  const days = new Date(y!, m!, 0).getDate();
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(days).padStart(2, "0")}`;
  const startOffset = (new Date(y!, m! - 1, 1).getDay() + 6) % 7; // Monday-first

  useEffect(() => {
    setSelectedDay(null);
  }, [month]);

  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(d);
  while (cells.length % 7) cells.push(null);

  const isCurrent = month === CURRENT_MONTH_KEY;
  const byDay = useMemo(() => eventDaysByMonth(events, month), [events, month]);
  const occ = useMemo(() => {
    const out: Array<EventDay<LedgerEvent>> = [];
    for (const [, list] of byDay) out.push(...list);
    return out;
  }, [byDay]);
  /* Occurrence starts only — a 4-day event counts once toward the month total. */
  const occStarts = useMemo(() => occ.filter((o) => o.dayIndex === 0), [occ]);
  const agenda = isCurrent ? occ.filter((o) => o.iso >= TODAY_ISO) : occ;

  // Re-tick each minute so today's occurrence drops out of the agenda once it
  // has ended, handing the slot to the series' next occurrence.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  /* "Upcoming This Week" runs today through the end of the current
     Monday-first week — independent of the month boundary above, since a
     week can spill into next month while the summary cards below stay
     scoped to the selected month. */
  const todayDow = (new Date(TODAY_ISO + "T00:00:00").getDay() + 6) % 7; // 0=Mon..6=Sun
  const weekEndIso = shiftIso(TODAY_ISO, 6 - todayDow);
  const weekAgenda = useMemo(
    () => (isCurrent ? occurrencesInRange(events, TODAY_ISO, weekEndIso) : []),
    [events, isCurrent, weekEndIso],
  );

  /** Agenda with each recurring series reduced to its next occurrence. */
  const upcoming = useMemo(
    () => (isCurrent ? collapseRecurringToNext(weekAgenda, now) : agenda),
    [weekAgenda, agenda, isCurrent, now],
  );

  const upcomingByDay = useMemo(() => {
    if (!isCurrent) return [];
    const groups = new Map<string, Array<EventDay<LedgerEvent>>>();
    for (const day of upcoming) {
      const list = groups.get(day.iso);
      if (list) list.push(day as EventDay<LedgerEvent>);
      else groups.set(day.iso, [day as EventDay<LedgerEvent>]);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([iso, days]) => ({ iso, days }));
  }, [upcoming, isCurrent]);

  const nextRem = agenda.find((o) => o.ev.notify && o.dayIndex === 0);
  /* A day with 2+ notifying all-day events has no single "the" reminder —
     the card lists each instead of picking one arbitrarily (alphabetical,
     via Array.find above). */
  const nextRemDayEvents = nextRem
    ? agenda.filter((o) => o.iso === nextRem.iso && o.dayIndex === 0 && o.ev.allDay && o.ev.notify)
    : [];
  const nextRemMultiple = nextRemDayEvents.length >= 2;

  const defaultFocusDay =
    isCurrent && TODAY_ISO >= monthStart && TODAY_ISO <= monthEnd ? TODAY_ISO : monthStart;
  const viewDay = selectedDay ?? defaultFocusDay;
  const navAnchor = viewDay;

  const handleDayClick = (iso: string, dayEvents: Array<EventDay<LedgerEvent>>) => {
    if (dayEvents.length === 0) {
      onAddEvent(iso);
      return;
    }
    if (selectedDay === iso) {
      setSelectedDay(null);
      return;
    }
    setSelectedDay(iso);
  };

  const navigateDay = (delta: number) => {
    const next = shiftIso(navAnchor, delta);
    if (next < monthStart || next > monthEnd) return;
    setSelectedDay(next);
  };

  const showFullUpcoming = isCurrent && !selectedDay;
  const focusedEvents = showFullUpcoming ? [] : (byDay.get(viewDay) ?? []);
  const agendaEmpty = showFullUpcoming ? upcomingByDay.length === 0 : focusedEvents.length === 0;
  const canPrevDay = !showFullUpcoming && navAnchor > monthStart;
  const canNextDay = !showFullUpcoming && navAnchor < monthEnd;
  const upcomingTitle = isCurrent ? t("event.upcoming") : t("event.agenda");

  return (
    <div className="view">
      <div className="summary-grid sg-2" data-tour="tour-schedule-summary">
        <SummaryCard
          label={t("event.thisMonth")}
          value={String(occStarts.length)}
          sub={monthLabel(month, true)}
        />
        <SummaryCard
          label={t("event.nextReminder")}
          tone="ok"
          value={nextRem ? dayLabel(nextRem.iso) : "—"}
          sub={
            !nextRem || nextRemMultiple
              ? nextRem
                ? undefined
                : t("event.noReminders")
              : `${nextRem.ev.title} · ${leadLabel(nextRem.ev.lead, nextRem.ev.allDay)}`
          }
          foot={
            nextRemMultiple
              ? nextRemDayEvents.map((o) => <div key={o.ev.id}>{o.ev.title}</div>)
              : undefined
          }
        />
      </div>

      <section className="panel">
        <div className="panel-head" data-animate="fade-up">
          <h2>{monthLabel(month, true)}</h2>
        </div>

        <div className="cal" data-tour="tour-schedule-cal">
          <div className="cal-wd">
            {weekdayLabels().map((d) => (
              <div key={d} className="cal-wd-c">
                {d}
              </div>
            ))}
          </div>
          <div className="cal-grid">
            {cells.map((d, i) => {
              if (d === null) return <div key={i} className="cal-cell empty" />;
              const iso = `${month}-${String(d).padStart(2, "0")}`;
              const list = byDay.get(iso) ?? [];
              const today = iso === TODAY_ISO;
              const past = isCurrent && iso < TODAY_ISO;
              return (
                <div
                  key={i}
                  className={
                    "cal-cell" +
                    (today ? " today" : "") +
                    (past ? " past" : "") +
                    (viewDay === iso ? " selected" : "")
                  }
                  onClick={() => handleDayClick(iso, list)}
                >
                  {/* The click bubbles to the cell; the button is what a keyboard or screen reader reaches. */}
                  <button
                    type="button"
                    className="cal-daynum"
                    aria-label={dayLabel(iso)}
                    aria-pressed={viewDay === iso}
                  >
                    {d}
                  </button>
                  <div className="cal-events">
                    {list.slice(0, 3).map((day) => {
                      const { ev, dayIndex, span } = day;
                      const c = eventCatMeta(ev) ?? FALLBACK_CAT_META;
                      /* Flatten the inner edges so a run reads as one bar. */
                      const runCls =
                        span === 1
                          ? ""
                          : dayIndex === 0
                            ? " cal-chip--run cal-chip--run-start"
                            : dayIndex === span - 1
                              ? " cal-chip--run cal-chip--run-end"
                              : " cal-chip--run cal-chip--run-mid";
                      const label =
                        dayIndex > 0
                          ? ev.title
                          : ev.allDay || !ev.time
                            ? ev.title
                            : `${fmtTime(ev.time)} ${ev.title}`;
                      return (
                        <button
                          type="button"
                          key={ev.id}
                          className={"cal-chip" + runCls}
                          style={{ background: c.color + "1c", color: c.color }}
                          title={ev.title}
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditEvent(ev, day.startIso);
                          }}
                        >
                          {dayIndex === 0 ? (
                            <span className="cal-chip-glyph">{displayGlyph(c.glyph, c.id)}</span>
                          ) : null}
                          <span className="cal-chip-txt">{label}</span>
                        </button>
                      );
                    })}
                    {list.length > 3 && (
                      <div className="cal-more" title={t("event.more", { count: list.length - 3 })}>
                        +{list.length - 3}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="panel" data-tour="tour-schedule-agenda">
        <div className="panel-head panel-head--agenda" data-animate="fade-up">
          <div className="agenda-head">
            <button
              type="button"
              className="agenda-nav-btn"
              disabled={!canPrevDay}
              onClick={() => navigateDay(-1)}
              aria-label={t("date.prevDay")}
            >
              <Icon name="chevL" size={18} />
            </button>
            <div className="agenda-head-main">
              <h2>{upcomingTitle}</h2>
            </div>
            <button
              type="button"
              className="agenda-nav-btn"
              disabled={!canNextDay}
              onClick={() => navigateDay(1)}
              aria-label={t("date.nextDay")}
            >
              <Icon name="chevR" size={18} />
            </button>
          </div>
        </div>
        <div className={"agenda" + (agendaEmpty ? " agenda--empty" : "")}>
          {showFullUpcoming ? (
            upcomingByDay.length ? (
              upcomingByDay.map(({ iso, days }) => (
                <div key={iso} className="agenda-group">
                  <div className="agenda-date">
                    <span className="agenda-dnum">{new Date(iso + "T00:00:00").getDate()}</span>
                    <span className="agenda-dwd">{weekdayLabel(iso)}</span>
                  </div>
                  <div className="agenda-items">
                    {days.map((day) => (
                      <AgendaEventRow
                        key={`${iso}-${day.ev.id}`}
                        day={day}
                        currency={currency}
                        onEditEvent={onEditEvent}
                      />
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <EmptyState title={t("event.empty")} sub={t("event.emptyHint")} />
            )
          ) : focusedEvents.length ? (
            <div className="agenda-group">
              <div className="agenda-date">
                <span className="agenda-dnum">{new Date(viewDay + "T00:00:00").getDate()}</span>
                <span className="agenda-dwd">{weekdayLabel(viewDay)}</span>
              </div>
              <div className="agenda-items">
                {focusedEvents.map((day) => (
                  <AgendaEventRow
                    key={day.ev.id}
                    day={day}
                    currency={currency}
                    onEditEvent={onEditEvent}
                  />
                ))}
              </div>
            </div>
          ) : (
            <EmptyState title={t("event.emptyDay")} sub={t("event.emptyDayHint")} />
          )}
        </div>
      </section>
    </div>
  );
}

type EventModalProps = {
  initial: LedgerEvent | null;
  defaultDate?: string;
  occurrenceIso?: string;
  hasLinkedPayment?: boolean;
  /** Booked from a vehicle service: it keeps one date with the service, so it cannot repeat. */
  serviceLinked?: boolean;
  categoryIndex: CategoryIndex;
  currency: string;
  onSave: (data: LedgerEvent & { id?: string }) => void;
  onClose: () => void;
  onDelete: (id: string, opts?: { scope?: DeleteScope; fromDate?: string }) => void;
  onLogPayment?: (payment: { id: string; title: string; date: string; expenseId?: string }) => void;
};

// ── EventModal (add / edit event) ───────────────────────────────────
export function EventModal({
  initial,
  defaultDate,
  occurrenceIso,
  hasLinkedPayment = false,
  serviceLinked = false,
  categoryIndex,
  currency,
  onSave,
  onClose,
  onDelete,
  onLogPayment,
}: EventModalProps) {
  const t = useT();
  const editing = !!(initial && initial.id);
  const customMeta = EVENT_CATS.find((c) => c.id === "custom")!;
  const notifyEmail = useAccountNotifyEmail();
  const emailsReminders = allowsEmail(readCachedNotifyChannel());

  const [title, setTitle] = useState(initial ? initial.title : "");
  const [catId, setCatId] = useState(initial ? initial.catId : "bill");
  const [customLabel, setCustomLabel] = useState(initial?.customLabel ?? "");
  const [customGlyph, setCustomGlyph] = useState(initial?.customGlyph ?? customMeta.glyph);
  const [date, setDate] = useState(initial ? initial.date : defaultDate || TODAY_ISO);
  const [endDate, setEndDate] = useState(
    initial?.endDate || initial?.date || defaultDate || TODAY_ISO,
  );
  const [allDay, setAllDay] = useState(initial ? !!initial.allDay : true);
  const [time, setTime] = useState(initial && initial.time ? initial.time : "09:00");
  /* Never seeded from the start time — an unset end time stays unset. */
  const [endTime, setEndTime] = useState(initial?.endTime ?? "");
  const [repeat, setRepeat] = useState(initial ? initial.repeat : "once");
  // Email reminders are opt-in: new events start with notifications off,
  // matching the API schema default.
  const [notify, setNotify] = useState(initial ? !!initial.notify : false);
  const [lead, setLead] = useState(() =>
    normalizeLead(initial ? initial.lead : "1d", initial ? !!initial.allDay : true),
  );

  const [comments, setComments] = useState<EventComment[]>(
    initial && initial.comments ? initial.comments : [],
  );
  const [draft, setDraft] = useState("");
  const [scopeOpen, setScopeOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const busy = saving || deleting;
  /* See AddExpenseModal's savingRef in ui.tsx — `saving` state alone can't
     stop two clicks landing in the same task from both queuing a create. */
  const savingRef = useRef(false);
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState("");
  const [holdEnabled, setHoldEnabled] = useState(Boolean(initial?.budgetHoldEnabled));
  const [holdAmount, setHoldAmount] = useState(
    initial?.budgetHoldAmount ? String(initial.budgetHoldAmount) : "",
  );
  const [holdCategoryId, setHoldCategoryId] = useState(
    initial?.budgetHoldCategoryId ?? categoryIndex?.expenseCategories[0]?.id ?? "",
  );
  const fields = JSON.stringify([
    title,
    catId,
    customLabel,
    customGlyph,
    date,
    endDate,
    allDay,
    time,
    endTime,
    repeat,
    notify,
    lead,
    comments.map((c) => c.id),
    draft,
    holdEnabled,
    holdAmount,
    holdCategoryId,
  ]);
  const [baseline] = useState(fields);
  const { dismiss } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    onDismiss: busy ? false : onClose,
    dirty: fields !== baseline,
  });

  const paymentOccurrenceIso = occurrenceIso || initial?.date || date;

  const leadOptions = useMemo(() => leadTimesForEvent(allDay), [allDay]);
  const deleteFromDate = occurrenceIso || initial?.date || date;
  const showLogPayment = !!(editing && onLogPayment);

  const span = spanDaysBetween(date, endDate);
  const spanValid = endDate >= date;
  const endTimeValid = allDay || !endTime || endDate > date || (!!time && endTime > time);

  /*
   * A repeat is only offered while the next occurrence would start after this
   * one finishes; stretching the span past the active repeat resets it to Once
   * rather than silently promoting it to a different cadence.
   */
  const repeatAllowed = useCallback(
    (id: string) => isRepeatAllowedForSpan(id as never, span),
    [span],
  );
  useEffect(() => {
    if (repeat !== "once" && !repeatAllowed(repeat)) setRepeat("once");
  }, [repeat, repeatAllowed]);

  /** Keep the end on or after the start when the start moves. */
  const handleDateChange = (next: string) => {
    setDate(next);
    if (endDate < next) setEndDate(shiftIso(next, span - 1));
  };

  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (titleRef.current) titleRef.current.focus();
  }, []);

  /** Toggle all-day: clear the end time, or seed it one hour after start. */
  const handleAllDayChange = (checked: boolean) => {
    setAllDay(checked);
    if (checked) {
      setEndTime("");
    } else {
      setEndTime(defaultEndTimeAfter(time));
    }
    if (!leadTimesForEvent(checked).some((l) => l.id === lead)) {
      setLead(checked ? "1d" : "at");
    }
  };

  const chooseCat = (id: string) => {
    setCatId(id);
    if (id === "custom" && !customGlyph) setCustomGlyph(customMeta.glyph);
  };

  const addComment = () => {
    const t = draft.trim();
    if (!t) return;
    setComments((cs) => [...cs, { id: "c" + Date.now(), text: t, at: new Date().toISOString() }]);
    setDraft("");
  };

  /** Remove a comment from local modal state (persists on Save). */
  const removeComment = (id: string) => {
    setComments((cs) => cs.filter((c) => c.id !== id));
  };

  const customOk = catId !== "custom" || (customLabel.trim() && customGlyph);
  const holdAmountEvaluated = evaluateExpression(holdAmount);
  const holdAmountIsExpression = holdAmountEvaluated !== null && !isPlainNumber(holdAmount);
  const holdAmountNum = Math.max(0, roundMoney(holdAmountEvaluated ?? 0));
  const resolvedHoldCategoryId = holdCategoryId || categoryIndex?.expenseCategories[0]?.id || "";
  const holdValid = !holdEnabled || (holdAmountNum > 0 && resolvedHoldCategoryId);
  const valid =
    title.trim() && date && (allDay || time) && customOk && holdValid && spanValid && endTimeValid;
  const submit = async () => {
    if (!valid || saving || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      const holdFields =
        holdEnabled && holdAmountNum > 0 && resolvedHoldCategoryId
          ? {
              budgetHoldEnabled: true,
              budgetHoldAmount: holdAmountNum,
              budgetHoldCategoryId: resolvedHoldCategoryId,
              budgetHoldReleasedDates: initial?.budgetHoldReleasedDates,
            }
          : {
              budgetHoldEnabled: false,
            };
      await onSave({
        /* Empty id (rather than omitted) still reads as "new" downstream — data.id is checked for truthiness. */
        id: initial?.id ?? "",
        title: title.trim(),
        catId,
        customLabel: catId === "custom" ? customLabel.trim() : undefined,
        customGlyph: catId === "custom" ? customGlyph : undefined,
        date,
        /* Both null for a plain single-day event, so its payload is unchanged. */
        endDate: endDate > date ? endDate : null,
        allDay,
        time: allDay ? null : time,
        endTime: allDay || !endTime ? null : endTime,
        repeat,
        notify,
        lead,
        email: "",
        comments,
        ...holdFields,
      });
    } catch (e) {
      setError(errorText(e, t("event.saveFailed")));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  /** Start delete — ask for scope when recurring, otherwise confirm once. */
  const requestDelete = () => {
    if (!initial?.id || deleting) return;
    if (initial.repeat && initial.repeat !== "once") {
      setScopeOpen(true);
      return;
    }
    setConfirmOpen(true);
  };

  /** Confirm a scoped recurring event delete. */
  const confirmScopedDelete = async (scope: DeleteScope) => {
    if (!initial?.id) return;
    setDeleting(true);
    try {
      await onDelete(initial.id, { scope, fromDate: deleteFromDate });
    } finally {
      setDeleting(false);
    }
    setScopeOpen(false);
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
          <h3>{editing ? t("event.edit") : t("event.new")}</h3>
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
          <input
            ref={titleRef}
            className="ev-title-in"
            type="text"
            placeholder={t("event.titleHint")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <div className="event-div" />
          <label className="fld-label">{t("transaction.type")}</label>
          <div className="cat-grid">
            {EVENT_CATS.filter((c) => c.id !== "custom").map((c) => (
              <button
                key={c.id}
                type="button"
                className={"cat-chip" + (catId === c.id ? " active" : "")}
                style={
                  catId === c.id ? { borderColor: c.color, background: c.color + "16" } : undefined
                }
                onClick={() => chooseCat(c.id)}
              >
                <span className="cc-glyph" style={{ color: c.color }}>
                  {displayGlyph(c.glyph, c.id)}
                </span>
                <span className="cc-label">{c.name}</span>
              </button>
            ))}
            <button
              type="button"
              className={"cat-chip cat-chip--span2" + (catId === "custom" ? " active" : "")}
              style={
                catId === "custom"
                  ? { borderColor: customMeta.color, background: customMeta.color + "16" }
                  : undefined
              }
              onClick={() => chooseCat("custom")}
            >
              <span className="cc-glyph" style={{ color: customMeta.color }}>
                {displayGlyph(customGlyph || customMeta.glyph, "custom")}
              </span>
              <span className="cc-label">{customLabel.trim() || t("event.customType")}</span>
            </button>
          </div>

          {catId === "custom" ? (
            <div className="ev-custom">
              <label className="fld-label" htmlFor="ev-custom-name">
                {t("event.customTypeName")}
              </label>
              <input
                id="ev-custom-name"
                className="text-in"
                type="text"
                placeholder={t("event.customTypeHint")}
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                maxLength={40}
              />
              <label className="fld-label">{t("event.emoji")}</label>
              <div className="cat-glyph-row">
                {CATEGORY_GLYPH_OPTIONS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    className={"cat-glyph-btn" + (customGlyph === g ? " active" : "")}
                    style={
                      customGlyph === g
                        ? { borderColor: customMeta.color, color: customMeta.color }
                        : undefined
                    }
                    onClick={() => setCustomGlyph(g)}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          <div className="event-div" />

          <div className="fld-2col">
            <div>
              <label className="fld-label">{t("event.starts")}</label>
              <DatePicker value={date} onChange={handleDateChange} />
            </div>
            <div>
              <label className="fld-label">{t("event.time")}</label>
              {allDay ? (
                <div className="time-allday">{t("time.allDay")}</div>
              ) : (
                <TimePicker value={time} onChange={setTime} />
              )}
            </div>
          </div>

          <div className="fld-2col">
            <div>
              <label className="fld-label">{t("event.ends")}</label>
              <DatePicker value={endDate} onChange={setEndDate} />
            </div>
            <div>
              <label className="fld-label">{t("event.endTime")}</label>
              {allDay ? (
                <div className="time-allday">{t("time.allDay")}</div>
              ) : endTime ? (
                <div className="end-time-row">
                  <TimePicker value={endTime} onChange={setEndTime} />
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setEndTime("")}
                    aria-label={t("event.clearEnd")}
                  >
                    <Icon name="close" size={15} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="ghost-btn end-time-add"
                  onClick={() => setEndTime(defaultEndTimeAfter(time))}
                >
                  <Icon name="plus" size={14} /> {t("event.endTime")}
                </button>
              )}
            </div>
          </div>
          {!spanValid ? (
            <p className="fld-error">{t("event.endBeforeStart")}</p>
          ) : !endTimeValid ? (
            <p className="fld-error">{t("event.endTimeBefore")}</p>
          ) : span > 1 ? (
            <p className="fld-hint">{t("event.runsFor", { span })}</p>
          ) : null}

          <label className="toggle-line tight">
            <input
              type="checkbox"
              checked={allDay}
              onChange={(e) => handleAllDayChange(e.target.checked)}
            />
            <span className="toggle-ui" /> <span>{t("event.allDay")}</span>
          </label>

          <div className="event-div" />
          <label className="fld-label">{t("event.repeats")}</label>
          <div className="sub-row">
            {REPEATS.map((r) => {
              const allowed = repeatAllowed(r.id);
              const locked = serviceLinked && r.id !== "once";
              return (
                <button
                  key={r.id}
                  type="button"
                  className={"sub-chip" + (repeat === r.id ? " active" : "")}
                  disabled={!allowed || locked}
                  title={
                    allowed || locked
                      ? undefined
                      : t("event.cannotRepeat", { span, repeat: r.label })
                  }
                  onClick={() => setRepeat(r.id)}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
          {serviceLinked ? (
            <p className="fld-hint">{t("event.serviceNoRepeat")}</p>
          ) : span > 1 ? (
            <p className="fld-hint">{t("event.overlapNote", { span })}</p>
          ) : null}
          <div className="event-div" />
          <div className="notify-head">
            <label className="toggle-line tight">
              <input
                type="checkbox"
                checked={notify}
                onChange={(e) => setNotify(e.target.checked)}
              />
              <span className="toggle-ui" />{" "}
              <span>
                <Icon name="bell" size={15} /> {t("event.reminder")}
              </span>
            </label>
          </div>
          {notify && (
            <div className="notify-card">
              <div className="notify-fields">
                <div>
                  <label className="fld-label">{t("event.send")}</label>
                  <OptionPicker
                    options={leadOptions}
                    label={t("event.leadLabel")}
                    value={lead}
                    onChange={setLead}
                  />
                </div>
                {emailsReminders ? (
                  <p className="notify-send-to">
                    {!notifyEmail.email
                      ? t("event.setEmail")
                      : notifyEmail.confirmed
                        ? t("event.sendTo", { email: notifyEmail.email })
                        : t("event.confirmEmail", { email: notifyEmail.email })}
                  </p>
                ) : null}
              </div>
              <p className="notify-note">{t("event.delivery")}</p>
              <p className="notify-note">{t("event.alsoAtStart")}</p>
              <p className="notify-note">{t("event.reminderPrivacy")}</p>
            </div>
          )}
          <div className="event-div" />

          <div className="notify-head">
            <label className="toggle-line tight">
              <input
                type="checkbox"
                checked={holdEnabled}
                onChange={(e) => setHoldEnabled(e.target.checked)}
              />
              <span className="toggle-ui" />
              <span>
                <Icon name="lock" size={15} /> {t("event.hold")}
              </span>
            </label>
          </div>
          {holdEnabled ? (
            <div className="notify-card">
              <div className="fld-2col tight hold-fields-grid">
                <div className="hold-fields-grid__amount">
                  <label className="fld-label">{t("calc.amount")}</label>
                  {holdAmountIsExpression ? (
                    <FadeIn className="amount-live-total">
                      = {fmtMoney(holdAmountEvaluated, { currency })}
                    </FadeIn>
                  ) : null}
                  <div className="hold-amt-row">
                    <span className="hold-cur">{getCurrency(currency).symbol}</span>
                    <span className="field-affix">
                      <input
                        className="text-in"
                        type="text"
                        inputMode="text"
                        placeholder="0"
                        value={holdAmount}
                        onChange={(e) => setHoldAmount(e.target.value)}
                        onBlur={() => {
                          if (holdAmountIsExpression) setHoldAmount(String(holdAmountEvaluated));
                        }}
                      />
                      <AmountCalculator value={holdAmount} onUse={setHoldAmount} />
                    </span>
                  </div>
                </div>
                <div className="hold-fields-grid__category">
                  <label className="fld-label">{t("category.one")}</label>
                  <CategoryPicker
                    categories={categoryIndex.expenseCategories}
                    value={resolvedHoldCategoryId}
                    onChange={setHoldCategoryId}
                  />
                </div>
              </div>
            </div>
          ) : null}
          <div className="event-div" />

          <label className="fld-label">{t("event.comments")}</label>
          <div className="cmt-thread">
            {comments.length ? (
              comments.map((c) => (
                <div key={c.id} className="cmt">
                  <div className="cmt-row">
                    <div className="cmt-bubble">{c.text}</div>
                    <button
                      className="cmt-remove"
                      type="button"
                      onClick={() => removeComment(c.id)}
                      aria-label={t("event.deleteComment")}
                    >
                      <Icon name="close" size={13} />
                    </button>
                  </div>
                  <div className="cmt-time">{fmtCommentTime(c.at)}</div>
                </div>
              ))
            ) : (
              <div className="cmt-empty">{t("event.noComments")}</div>
            )}
            <div className="cmt-composer">
              <input
                className="cmt-in"
                type="text"
                placeholder={t("event.addComment")}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addComment();
                  }
                }}
              />
              <button
                className="cmt-send"
                type="button"
                disabled={!draft.trim()}
                onClick={addComment}
                aria-label={t("event.postComment")}
              >
                <Icon name="send" size={17} />
              </button>
            </div>
          </div>
          {error ? (
            <p className="auth-error auth-error--gap" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className={"modal-foot" + (showLogPayment ? " modal-foot-stacked" : "")}>
          {showLogPayment ? (
            <div className="mf-row mf-row-full">
              <button
                className="ghost-btn danger"
                type="button"
                disabled={deleting}
                onClick={requestDelete}
              >
                <span className="btn-label">
                  {deleting ? t("state.deleting") : t("action.delete")}
                </span>
              </button>
              <button
                className="ghost-btn"
                type="button"
                onClick={() => {
                  if (!initial || !onLogPayment) return;
                  onLogPayment({
                    id: initial.id,
                    title: title.trim() || initial.title,
                    date: paymentOccurrenceIso,
                    expenseId: hasLinkedPayment ? initial.expenseId : undefined,
                  });
                }}
              >
                <span className="btn-label">
                  {hasLinkedPayment ? t("event.viewPayment") : t("event.logPaymentPlain")}
                </span>
              </button>
            </div>
          ) : editing ? (
            <button
              className="ghost-btn danger"
              type="button"
              disabled={deleting}
              onClick={requestDelete}
            >
              {deleting ? t("state.deleting") : t("action.delete")}
            </button>
          ) : (
            <span />
          )}
          <div className="mf-right">
            <button className="ghost-btn" type="button" onClick={dismiss} disabled={busy}>
              {t("action.cancel")}
            </button>
            <button className="primary-btn" type="submit" disabled={!valid || saving}>
              {saving ? t("state.saving") : editing ? t("action.saveChanges") : t("event.add")}
            </button>
          </div>
        </div>
      </form>
      {scopeOpen && initial?.id ? (
        <DeleteScopeDialog
          title={t("event.deleteRecurring")}
          onCancel={() => setScopeOpen(false)}
          onConfirm={confirmScopedDelete}
        />
      ) : null}
      {confirmOpen && initial?.id ? (
        <ConfirmDialog
          title={t("event.delete")}
          message={t("event.deleteConfirm", { trim: title.trim() || initial.title })}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={async () => {
            setDeleting(true);
            try {
              await onDelete(initial.id);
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
