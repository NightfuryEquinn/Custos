import { errorText } from "@/frontend/lib/error-text";
import { useT } from "@/frontend/lib/hooks/useT";
import { formatLocale, t } from "@/lib/i18n";
import { useSearchReveal, focusSearchRecord } from "@/frontend/lib/search/reveal";
import { NudgeHistory, NudgeBloom } from "@/frontend/components/NudgeHistory";
import { TimePicker } from "@/frontend/components/DateTimePicker";
import { LoadingBloom } from "@/frontend/components/LoadingBloom";
import { ConfirmDialog, EmptyState, Icon, Segmented } from "@/frontend/components/ui";
import { useModalMotion } from "@/frontend/lib/animate";
import { fmtTime } from "@/frontend/lib/data";
import { toast } from "@/frontend/lib/feedback";
import type { NudgesState } from "@/frontend/lib/hooks/useNudges";
import type { WaterState } from "@/frontend/lib/hooks/useWaterLink";
import {
  enablePush,
  pushStatus,
  PUSH_FAILURE_NOTE,
  type PushStatus,
} from "@/frontend/lib/push/subscribe";
import {
  NEW_WATER_NUDGE,
  NUDGE_DEFAULT_TIMES,
  NUDGE_DEFAULT_WINDOW,
  NUDGE_EVERY_STEP,
  NUDGE_MAX_EVERY,
  NUDGE_MAX_TIMES,
  NUDGE_MIN_EVERY,
  countToday,
  everyLabel,
  goalMet,
  nextNudgeAt,
  timesSpaced,
  toMinutes,
  type Nudge as NudgeRow,
} from "@/lib/nudge";
import { zonedTodayIso } from "@/lib/recurring";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { createPortal } from "react-dom";

/*
 * Nudge view
 * ──────────
 * Repeating reminders with a daily count goal ("drink water: 8 glasses"). The
 * count is kept per day, so a new day starts at zero by itself. Notifications go
 * out as Web Push from the server's reminder cron, at an interval inside each nudge's
 * own hours or at the times the user set, and stop for the day once the goal is met.
 */

/** Imperative handle so the shell's page action can open the editor. */
export type NudgeHandle = { openAdd: () => void };

/** `water` marks the nudge that Water in Meals is, or will be, linked to. */
type Editor = { nudgeId: string | null; water: boolean } | null;

/** How a nudge is timed: every so often inside its hours, or at a list of set times. */
type Schedule = "interval" | "times";

/** Bring a new form error into view: a long list of times can push it off a phone's screen. */
const showError = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest" });

const DEFAULT_EVERY = 60;
const WATER_EVERY = 120;
const DEFAULT_TARGET = "8";

/** "2:30 PM" for an instant in the account's timezone, with "tomorrow" when it falls on a later day. */
function nextLabel(at: Date, timeZone: string, today: string): string {
  const time = new Intl.DateTimeFormat(formatLocale(), {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  }).format(at);

  return zonedTodayIso(timeZone, at) === today ? time : t("time.tomorrowAt", { time });
}

export const Nudge = forwardRef<
  NudgeHandle,
  { nudge: NudgesState; water: WaterState; month: string }
>(function Nudge({ nudge, water, month }, ref) {
  const t = useT();
  const { nudges, today, timeZone, pending } = nudge;
  const [searchDay, setSearchDay] = useState<{ id: string; day: string; month: string } | null>(
    null,
  );
  const [openHistories, setOpenHistories] = useState<ReadonlySet<string>>(new Set());
  const [cardErrors, setCardErrors] = useState<Record<string, string>>({});
  const [editor, setEditor] = useState<Editor>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [target, setTarget] = useState(DEFAULT_TARGET);
  const [unit, setUnit] = useState("");
  const [stepBy, setStepBy] = useState("1");
  const [everyMin, setEveryMin] = useState(DEFAULT_EVERY);
  const [windowStart, setWindowStart] = useState<string>(NUDGE_DEFAULT_WINDOW.start);
  const [windowEnd, setWindowEnd] = useState<string>(NUDGE_DEFAULT_WINDOW.end);
  const [schedule, setSchedule] = useState<Schedule>("interval");
  const [times, setTimes] = useState<string[]>(NUDGE_DEFAULT_TIMES);
  const [enabled, setEnabled] = useState(true);
  const [editorError, setEditorError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<NudgeRow | null>(null);
  /** Cards with a write in flight, so a fast double tap cannot count from a stale number. */
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const busyRef = useRef(new Set<string>());
  const [push, setPush] = useState<PushStatus | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNote, setPushNote] = useState("");
  const [, setTick] = useState(0);
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLFormElement>(null);
  const addTimeRef = useRef<HTMLButtonElement>(null);
  const savingRef = useRef(false);

  const fields = JSON.stringify([
    title,
    description,
    target,
    unit,
    stepBy,
    everyMin,
    windowStart,
    windowEnd,
    schedule,
    times,
    enabled,
  ]);
  const [baseline, setBaseline] = useState(fields);
  const { dismiss } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    active: !!editor,
    onDismiss: saving ? false : () => setEditor(null),
    dirty: fields !== baseline,
  });

  useEffect(() => {
    let live = true;
    pushStatus()
      .then((status) => live && setPush(status))
      .catch(() => live && setPush({ supported: false, permission: "default", subscribed: false }));

    return () => {
      live = false;
    };
  }, []);

  /* The "Next" times are read against the clock, so redraw each minute. */
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 60_000);

    return () => clearInterval(timer);
  }, []);

  const editing = editor?.nudgeId ? nudges.find((n) => n.id === editor.nudgeId) : undefined;

  /** Per-card save state, from the queued writes for this nudge. */
  const syncOf = (id: string): "syncing" | "failed" | null => {
    const entries = pending.filter(
      (e) =>
        e.targetId === id ||
        (e.entity === "nudgeCheckIn" && (e.request.body as { nudgeId?: string }).nudgeId === id),
    );
    if (entries.some((e) => e.status === "failed" || e.status === "blocked")) return "failed";

    return entries.length ? "syncing" : null;
  };

  const openEditor = (row?: NudgeRow, newWater = false) => {
    const next = {
      title: row?.title ?? (newWater ? t("nudge.titleHint") : ""),
      description: row?.description ?? "",
      target: String(row?.target ?? (newWater && water.goal) ?? DEFAULT_TARGET),
      unit: row?.unit ?? (newWater ? "ml" : ""),
      stepBy: String(row?.step ?? (newWater ? water.step : 1)),
      everyMin: row?.everyMin ?? (newWater ? WATER_EVERY : DEFAULT_EVERY),
      windowStart: row?.windowStart ?? NUDGE_DEFAULT_WINDOW.start,
      windowEnd: row?.windowEnd ?? NUDGE_DEFAULT_WINDOW.end,
      schedule: (row?.times ? "times" : "interval") as Schedule,
      times: row?.times ?? NUDGE_DEFAULT_TIMES,
      enabled: row?.enabled ?? true,
    };
    setEditor({ nudgeId: row?.id ?? null, water: newWater || !!row?.water });
    setTitle(next.title);
    setDescription(next.description);
    setTarget(next.target);
    setUnit(next.unit);
    setStepBy(next.stepBy);
    setEveryMin(next.everyMin);
    setWindowStart(next.windowStart);
    setWindowEnd(next.windowEnd);
    setSchedule(next.schedule);
    setTimes(next.times);
    setEnabled(next.enabled);
    setBaseline(JSON.stringify(Object.values(next)));
    setEditorError("");
  };

  useImperativeHandle(ref, () => ({ openAdd: () => openEditor() }));

  /**
   * Add a time an hour after the last one in the list. A full list ignores it; the button
   * stays focusable then, so keyboard focus is not lost on the last one.
   */
  const addTime = () =>
    setTimes((prev) => {
      if (prev.length >= NUDGE_MAX_TIMES) return prev;
      const last = prev.at(-1);
      const hour = last ? (Number(last.slice(0, 2)) + 1) % 24 : 8;

      return [...prev, `${String(hour).padStart(2, "0")}:${last?.slice(3) ?? "00"}`];
    });

  /** Remove one time, keeping keyboard focus in the list. */
  const removeTime = (index: number) => {
    setTimes((prev) => prev.filter((_, i) => i !== index));
    requestAnimationFrame(() => addTimeRef.current?.focus());
  };

  /** Run one card's write, ignoring taps on that card until it lands. */
  const withBusy = async (id: string, work: () => Promise<unknown>) => {
    if (busyRef.current.has(id)) return;
    busyRef.current.add(id);
    setBusy((prev) => new Set(prev).add(id));
    setCardErrors((prev) => ({ ...prev, [id]: "" }));
    try {
      await work();
    } catch (err) {
      setCardErrors((prev) => ({
        ...prev,
        [id]: errorText(err, t("nudge.updateFailed")),
      }));
    } finally {
      busyRef.current.delete(id);
      setBusy((prev) => {
        const next = new Set(prev);
        next.delete(id);

        return next;
      });
    }
  };

  /** Move today's count by the nudge's step; the live count announces the result. */
  const step = (row: NudgeRow, direction: 1 | -1) =>
    withBusy(row.id, async () => {
      if (!today) return;
      await nudge.recordCheckIn(row, direction * (row.step ?? 1));
    });

  const setOn = (row: NudgeRow, on: boolean) =>
    withBusy(row.id, () => nudge.saveNudge({ ...row, enabled: on }));

  const turnOnPush = async () => {
    setPushBusy(true);
    setPushNote("");
    try {
      const result = await enablePush();
      if (!result.ok) setPushNote(PUSH_FAILURE_NOTE[result.reason] ?? PUSH_FAILURE_NOTE.failed!);
      setPush(await pushStatus());
    } catch {
      setPushNote(PUSH_FAILURE_NOTE.failed!);
    } finally {
      setPushBusy(false);
    }
  };

  const submitEditor = async () => {
    if (!editor || !today || savingRef.current) return;
    const goal = Number(target);
    if (!title.trim()) return setEditorError(t("form.titleRequired"));
    if (!Number.isInteger(goal) || goal < 1 || goal > 9999) {
      return setEditorError(t("nudge.goalInvalid"));
    }
    const stepGoal = Number(stepBy);
    if (!Number.isInteger(stepGoal) || stepGoal < 1 || stepGoal > 9999) {
      return setEditorError(t("nudge.stepInvalid"));
    }
    const hoursOk = toMinutes(windowStart) < toMinutes(windowEnd);
    const onTimes = schedule === "times";
    if (enabled && !onTimes && !hoursOk) return setEditorError(t("nudge.hoursInvalid"));
    const sorted = [...times].sort();
    const timesOk = sorted.length > 0 && timesSpaced(sorted);
    if (enabled && onTimes && !timesOk) {
      return setEditorError(t(sorted.length ? "nudge.timesClose" : "nudge.timesEmpty"));
    }
    /* Hours or times that are not in use cannot be corrected, so bad ones fall back to the last good ones. */
    const hours = hoursOk
      ? { windowStart, windowEnd }
      : {
          windowStart: editing?.windowStart ?? NUDGE_DEFAULT_WINDOW.start,
          windowEnd: editing?.windowEnd ?? NUDGE_DEFAULT_WINDOW.end,
        };

    savingRef.current = true;
    setSaving(true);
    setEditorError("");
    try {
      const fresh = {
        title: title.trim(),
        description: description.trim(),
        target: goal,
        unit: unit.trim(),
        step: stepGoal,
        everyMin,
        ...hours,
        times: onTimes ? (timesOk ? sorted : (editing?.times ?? NUDGE_DEFAULT_TIMES)) : undefined,
        enabled,
      };
      if (editing) {
        await nudge.saveNudge({ ...editing, ...fresh });
      } else {
        await nudge.saveNudge({
          ...fresh,
          /* A water nudge takes over what Meals has already logged, today included. */
          ...(editor.water ? { water: true, history: water.logged } : {}),
          progress: { day: today, count: editor.water ? water.on(today) : 0 },
          createdAt: new Date().toISOString(),
        });
      }
      toast(editing ? t("nudge.updated") : t("nudge.added"));
      setEditor(null);
    } catch (err) {
      setEditorError(errorText(err, t("nudge.saveFailed")));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  useSearchReveal(["nudge"], (target) => {
    if (target.id === NEW_WATER_NUDGE) {
      openEditor(undefined, true);
      return true;
    }
    const row = nudges.find((row) => row.id === target.id);
    if (!row) return false;
    if (target.date) {
      setSearchDay({ id: row.id, day: target.date, month });
      setOpenHistories((prev) => new Set(prev).add(row.id));
      focusSearchRecord(`nudge:${row.id}:${target.date}`);
    } else openEditor(row);
    return true;
  });

  if (nudge.loading) {
    return (
      <div className="view view-loading">
        <LoadingBloom />
      </div>
    );
  }

  if (!nudge.ready || !today || !timeZone) {
    return (
      <div className="view">
        <EmptyState title={t("nudge.offline")} sub={t("nudge.offlineHint")} />
      </div>
    );
  }

  const pushNeeded = push !== null && !push.subscribed;

  return (
    <div className="view">
      {pushNeeded ? (
        <section className="panel nudge-notice" aria-live="polite">
          <span className="nudge-notice-icon" aria-hidden="true">
            <Icon name="bell" size={18} />
          </span>
          <div className="nudge-notice-copy">
            <h2>{t("nudge.pushOff")}</h2>
            <p>
              {push.supported
                ? push.permission === "denied"
                  ? t("nudge.pushBlocked")
                  : t("nudge.pushHint")
                : PUSH_FAILURE_NOTE.unsupported}
            </p>
            {pushNote ? (
              <p className="auth-error" role="alert">
                {pushNote}
              </p>
            ) : null}
          </div>
          {push.supported ? (
            <button
              className="primary-btn"
              type="button"
              disabled={pushBusy}
              onClick={() => void turnOnPush()}
            >
              {pushBusy ? t("state.enabling") : t("action.enable")}
            </button>
          ) : null}
        </section>
      ) : null}

      <section className="panel" data-tour="tour-nudge-list">
        {nudges.length ? (
          <div className="nudge-list">
            {nudges.map((row) => {
              const count = countToday(row, today);
              const met = goalMet(row, today);
              const sync = syncOf(row.id);
              const next = row.enabled && !met ? nextNudgeAt(row, Date.now(), timeZone) : null;
              const historyOpen = openHistories.has(row.id);
              const initialDay =
                searchDay?.id === row.id && searchDay.month === month ? searchDay.day : undefined;

              return (
                <article
                  key={row.id}
                  data-search-id={`nudge:${row.id}`}
                  data-animate="fade-up"
                  className={"nudge-row" + (met ? " met" : "")}
                >
                  <div className="nudge-main">
                    <NudgeBloom count={count} target={row.target} />
                    <button
                      type="button"
                      className="daily-title nudge-title"
                      aria-label={t("common.editNamed", { title: row.title })}
                      onClick={() => openEditor(row)}
                    >
                      <span className="nudge-name">
                        {row.title} <Icon name="edit" size={14} />
                      </span>
                      {row.description ? (
                        <span className="nudge-desc">{row.description}</span>
                      ) : null}
                    </button>
                    <div
                      className="nudge-count"
                      role="status"
                      aria-atomic="true"
                      aria-label={t(met ? "nudge.countMet" : "nudge.count", {
                        title: row.title,
                        count,
                        target: row.target,
                        unit: row.unit,
                      })}
                    >
                      <strong>{count}</strong>
                      <span>
                        / {row.target} {row.unit}
                      </span>
                    </div>
                    <div className="nudge-actions">
                      <button
                        className="ghost-btn"
                        type="button"
                        disabled={count === 0 || busy.has(row.id)}
                        aria-label={t("nudge.removeStep", {
                          title: row.title,
                          step: row.step ?? 1,
                          unit: row.unit,
                        })}
                        onClick={() => void step(row, -1)}
                      >
                        <span aria-hidden="true">−</span> {row.step ?? 1}
                      </button>
                      <button
                        className="primary-btn"
                        type="button"
                        disabled={busy.has(row.id)}
                        aria-label={t("nudge.addStep", {
                          title: row.title,
                          step: row.step ?? 1,
                          unit: row.unit,
                        })}
                        onClick={() => void step(row, 1)}
                      >
                        <span aria-hidden="true">+</span> {row.step ?? 1}
                      </button>
                    </div>
                  </div>

                  <div className="nudge-reminders">
                    <p className="nudge-meta" id={`nudge-meta-${row.id}`}>
                      {!row.enabled
                        ? t("nudge.remindersOff")
                        : met
                          ? t("nudge.goalReached")
                          : t("nudge.nextAround", { next: nextLabel(next!, timeZone, today) })}
                      {sync ? (
                        <span className={"daily-sync" + (sync === "failed" ? " failed" : "")}>
                          {" "}
                          {sync === "failed" ? t("sync.cantSave") : t("sync.inProgress")}
                        </span>
                      ) : null}
                    </p>
                    <label className="nudge-reminder-label" htmlFor={`nudge-on-${row.id}`}>
                      {t("nudge.reminders")}
                    </label>
                    <label className="switch">
                      <input
                        id={`nudge-on-${row.id}`}
                        type="checkbox"
                        checked={row.enabled}
                        disabled={busy.has(row.id)}
                        aria-label={t("nudge.remindersOf", { title: row.title })}
                        aria-describedby={`nudge-meta-${row.id}`}
                        onChange={(e) => void setOn(row, e.target.checked)}
                      />
                      <span className="toggle-ui" />
                    </label>
                  </div>

                  {cardErrors[row.id] ? (
                    <p className="auth-error" role="alert">
                      {cardErrors[row.id]}
                    </p>
                  ) : null}
                  <div className="nudge-history-disclosure">
                    <button
                      type="button"
                      className="disclosure-btn"
                      aria-expanded={historyOpen}
                      aria-controls={`nudge-history-${row.id}`}
                      onClick={() =>
                        setOpenHistories((prev) => {
                          const next = new Set(prev);
                          if (next.has(row.id)) next.delete(row.id);
                          else next.add(row.id);
                          return next;
                        })
                      }
                    >
                      {t("nudge.history")} <Icon name={historyOpen ? "chevU" : "chevD"} size={15} />
                    </button>
                    <div id={`nudge-history-${row.id}`} hidden={!historyOpen}>
                      {historyOpen ? (
                        <NudgeHistory
                          key={`${row.id}:${month}:${initialDay ?? ""}`}
                          row={row}
                          today={today}
                          month={month}
                          initialDay={initialDay}
                          onAdjust={(day, change) => nudge.recordCheckIn(row, change, day)}
                        />
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <EmptyState title={t("nudge.empty")} sub={t("nudge.emptyHint")} />
        )}
      </section>

      {deleting ? (
        <ConfirmDialog
          title={t("nudge.delete")}
          message={t(deleting.water ? "water.deleteConfirm" : "nudge.deleteConfirm", {
            title: deleting.title,
          })}
          onCancel={() => setDeleting(null)}
          onConfirm={async () => {
            await nudge.deleteNudge(deleting.id);
            setDeleting(null);
            setEditor(null);
            toast(t("nudge.deleted"));
          }}
        />
      ) : null}

      {editor
        ? createPortal(
            <div
              ref={scrimRef}
              className="modal-scrim center"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) dismiss();
              }}
            >
              <form
                ref={panelRef}
                className="modal sm routine-editor"
                role="dialog"
                aria-modal="true"
                aria-labelledby="nudge-editor-title"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitEditor();
                }}
              >
                <div className="modal-head">
                  <h3 id="nudge-editor-title">{editing ? t("nudge.edit") : t("nudge.add")}</h3>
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
                  <div className="editor-fields">
                    <h4 className="editor-section-title">{t("nudge.habit")}</h4>
                    <div className="editor-field">
                      <label className="fld-label" htmlFor="nudge-title">
                        {t("form.title")}
                      </label>
                      <input
                        id="nudge-title"
                        className="text-in wallet-field"
                        value={title}
                        maxLength={60}
                        autoFocus
                        placeholder={t("nudge.titleHint")}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                    </div>

                    <div className="editor-field">
                      <label className="fld-label" htmlFor="nudge-desc">
                        {t("nudge.description")}
                      </label>
                      <input
                        id="nudge-desc"
                        className="text-in wallet-field"
                        maxLength={160}
                        value={description}
                        placeholder={t("nudge.descriptionHint")}
                        onChange={(e) => setDescription(e.target.value)}
                      />
                    </div>

                    <h4 className="editor-section-title">{t("nudge.dailyGoal")}</h4>
                    <div className="nudge-goal-row">
                      <div className="editor-field">
                        <label className="fld-label" htmlFor="nudge-goal">
                          {t("nudge.goal")}
                        </label>
                        <input
                          id="nudge-goal"
                          className="text-in"
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={9999}
                          value={target}
                          onChange={(e) => setTarget(e.target.value)}
                        />
                      </div>
                      <div className="editor-field">
                        <label className="fld-label" htmlFor="nudge-unit">
                          {t("nudge.unit")}
                        </label>
                        <input
                          id="nudge-unit"
                          className="text-in"
                          value={unit}
                          maxLength={24}
                          readOnly={editor.water}
                          placeholder={t("nudge.unitHint")}
                          onChange={(e) => setUnit(e.target.value)}
                        />
                      </div>
                      <div className="editor-field">
                        <label className="fld-label" htmlFor="nudge-step">
                          {t("nudge.perTap")}
                        </label>
                        <input
                          id="nudge-step"
                          className="text-in"
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={9999}
                          value={stepBy}
                          onChange={(e) => setStepBy(e.target.value)}
                        />
                      </div>
                    </div>

                    {editor.water ? (
                      <p className="fld-hint">
                        {t("water.linked")}
                        {water.suggested ? (
                          <> {t("water.suggested", { goal: water.suggested })}</>
                        ) : null}
                      </p>
                    ) : null}

                    <h4 className="editor-section-title">{t("nudge.reminders")}</h4>
                    <div className="editor-field">
                      <div className="nudge-on-row">
                        <label htmlFor="nudge-on">{t("nudge.notifyMe")}</label>
                        <label className="switch">
                          <input
                            id="nudge-on"
                            type="checkbox"
                            checked={enabled}
                            disabled={saving}
                            aria-describedby="nudge-notify-hint"
                            onChange={(e) => setEnabled(e.target.checked)}
                          />
                          <span className="toggle-ui" />
                        </label>
                      </div>
                      <p id="nudge-notify-hint" className="fld-hint">
                        {t(editor.water ? "water.privacy" : "nudge.privacy")}
                      </p>
                    </div>

                    <fieldset className="nudge-when" disabled={!enabled}>
                      <Segmented<Schedule>
                        label={t("nudge.schedule")}
                        value={schedule}
                        onChange={setSchedule}
                        options={[
                          { v: "interval", label: t("nudge.byInterval") },
                          { v: "times", label: t("nudge.byTimes") },
                        ]}
                      />

                      {schedule === "interval" ? (
                        <>
                          <div className="editor-field">
                            <label className="fld-label" htmlFor="nudge-every">
                              {t("nudge.interval")}
                            </label>
                            <div className="nudge-every">
                              <input
                                id="nudge-every"
                                type="range"
                                min={NUDGE_MIN_EVERY}
                                max={NUDGE_MAX_EVERY}
                                step={NUDGE_EVERY_STEP}
                                value={everyMin}
                                onChange={(e) => setEveryMin(Number(e.target.value))}
                              />
                              <output htmlFor="nudge-every">{everyLabel(everyMin)}</output>
                            </div>
                          </div>

                          <div className="editor-field">
                            <span className="fld-label" id="nudge-hours-label">
                              {t("nudge.hours")}
                            </span>
                            <div
                              className="nudge-hours"
                              role="group"
                              aria-labelledby="nudge-hours-label"
                            >
                              <TimePicker value={windowStart} onChange={setWindowStart} />
                              <span aria-hidden="true">{t("nudge.to")}</span>
                              <TimePicker value={windowEnd} onChange={setWindowEnd} />
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="editor-field">
                          <span className="fld-label" id="nudge-times-label">
                            {t("nudge.times")}
                          </span>
                          <ul className="nudge-times" aria-labelledby="nudge-times-label">
                            {times.map((time, i) => (
                              <li key={i}>
                                <TimePicker
                                  value={time}
                                  onChange={(value) =>
                                    setTimes((prev) =>
                                      prev.map((old, j) => (j === i ? value : old)),
                                    )
                                  }
                                />
                                <button
                                  className="icon-btn"
                                  type="button"
                                  aria-label={t("nudge.removeTime", { time: fmtTime(time) })}
                                  onClick={() => removeTime(i)}
                                >
                                  <Icon name="trash" size={16} />
                                </button>
                              </li>
                            ))}
                          </ul>
                          <button
                            ref={addTimeRef}
                            className="ghost-btn nudge-add-time"
                            type="button"
                            aria-disabled={times.length >= NUDGE_MAX_TIMES}
                            onClick={addTime}
                          >
                            <Icon name="plus" size={16} /> {t("nudge.addTime")}
                          </button>
                        </div>
                      )}
                      <p className="fld-hint">{t("nudge.deliveryNote")}</p>
                    </fieldset>

                    {editorError ? (
                      <p
                        key={editorError}
                        ref={showError}
                        className="auth-error auth-error--gap"
                        role="alert"
                      >
                        {editorError}
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="modal-foot">
                  {editing ? (
                    <button
                      className="ghost-btn danger"
                      type="button"
                      disabled={saving}
                      onClick={() => setDeleting(editing)}
                    >
                      {t("action.delete")}
                    </button>
                  ) : (
                    <span />
                  )}
                  <div className="mf-right">
                    <button className="ghost-btn" type="button" onClick={dismiss} disabled={saving}>
                      {t("action.cancel")}
                    </button>
                    <button
                      className="primary-btn"
                      type="submit"
                      disabled={saving || !title.trim()}
                    >
                      {saving
                        ? t("state.saving")
                        : editing
                          ? t("action.saveChanges")
                          : t("nudge.add")}
                    </button>
                  </div>
                </div>
              </form>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
});
