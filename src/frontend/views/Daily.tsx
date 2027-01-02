import { errorText } from "@/frontend/lib/error-text";
import { TimePicker } from "@/frontend/components/DateTimePicker";
import { dayLabel, weekdayLabels } from "@/frontend/lib/data";
import { rich, useT } from "@/frontend/lib/hooks/useT";
import { t } from "@/lib/i18n";
import { pushStatus } from "@/frontend/lib/push/subscribe";
import { DailyActivity } from "@/frontend/components/DailyActivity";
import { useSearchReveal, focusSearchRecord } from "@/frontend/lib/search/reveal";
import { OptionPicker } from "@/frontend/components/OptionPicker";
import { ConfirmDialog, EmptyState, Icon, IconButton, Segmented } from "@/frontend/components/ui";
import { LoadingBloom } from "@/frontend/components/LoadingBloom";
import { useModalMotion } from "@/frontend/lib/animate";
import { toast } from "@/frontend/lib/feedback";
import type { DailyState } from "@/frontend/lib/hooks/useDaily";
import type { HealthState } from "@/frontend/lib/hooks/useHealth";
import { recordsOf } from "@/lib/health";
import { NEW_LINKED_ROUTINE } from "@/lib/workout-link";
import {
  DAILY_KINDS,
  DAILY_POINTS,
  computeStreak,
  dayInPeriod,
  dueRows,
  editSchedule,
  newRoutine,
  points,
  idleRoutines,
  progressOf,
  restoreRoutine,
  scheduleAt,
  spansDays,
  tabOf,
  type DailyKind,
  type DailyRow,
  type DailyRoutine,
  type DailyTab,
} from "@/lib/daily";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

/*
 * Routine view
 * ────────────
 * Recurring checklists with points and per-routine streaks. Today holds daily and
 * selected-weekday routines, Week weekly and biweekly ones, Month monthly ones.
 * Everything shown is derived from the routines and their completion history.
 */

/** Imperative handle so the shell's page action can open the editor. */
export type DailyHandle = { openAdd: () => void };

const KIND_LABELS = {
  daily: "daily.everyDay",
  weekdays: "daily.selectedDays",
  weekly: "repeat.weekly",
  biweekly: "repeat.biweekly",
  monthly: "repeat.monthly",
} as const satisfies Record<DailyKind, string>;

/** What each tab says when it has nothing to show, and when all of it is done. */
const TAB_TEXT = {
  today: { empty: "daily.nothingDue", done: "daily.allDone" },
  week: { empty: "daily.noWeekly", done: "daily.weekDone" },
  month: { empty: "daily.noMonthly", done: "daily.monthDone" },
} as const;

type Editor = { routineId: string | null } | null;

/** "3 days", "4 weeks" or "2 months". Two weeks done in a row are one biweekly check-in. */
const streakLabel = (n: number, kind: DailyKind) =>
  kind === "monthly"
    ? t("daily.streak.month", { n })
    : spansDays(kind)
      ? t("daily.streak.week", { n: kind === "biweekly" ? n * 2 : n })
      : t("daily.streak.day", { n });

export const Daily = forwardRef<DailyHandle, { daily: DailyState; health: HealthState }>(
  function Daily({ daily, health }, ref) {
    const t = useT();
    const { routines, completions, today, pending } = daily;
    const [activitySearch, setActivitySearch] = useState<{
      day: string;
      routineId: string;
      sequence: number;
    }>();
    const [tab, setTab] = useState<DailyTab>("today");
    const [editor, setEditor] = useState<Editor>(null);
    const [title, setTitle] = useState("");
    const [reminderEnabled, setReminderEnabled] = useState(true);
    const [reminderTime, setReminderTime] = useState("19:00");
    /* Days into the week, two weeks or month to remind on. */
    const [reminderDay, setReminderDay] = useState(0);
    const [subscribed, setSubscribed] = useState(true);
    const [notes, setNotes] = useState("");
    const [kind, setKind] = useState<DailyKind>("daily");
    const [weekdays, setWeekdays] = useState<number[]>([]);
    /* The workout template this routine stands for; empty means none. */
    const [templateId, setTemplateId] = useState("");
    const [twoWay, setTwoWay] = useState(true);
    const [error, setError] = useState<{ id: string; message: string } | null>(null);
    const [restoringError, setRestoringError] = useState<{ id: string; message: string } | null>(
      null,
    );
    const [editorError, setEditorError] = useState("");
    const [saving, setSaving] = useState(false);
    const [archiving, setArchiving] = useState(false);
    const [deleting, setDeleting] = useState<DailyRoutine | null>(null);
    /* Which archived row's Restore is running, so only that button says Restoring…. */
    const [restoring, setRestoring] = useState<string | null>(null);
    const [showArchived, setShowArchived] = useState(false);
    const [earned, setEarned] = useState<string | null>(null);
    const scrimRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLFormElement>(null);
    const savingRef = useRef(false);

    /* Only while Health can be read; otherwise a saved link is left as it is. */
    const linkable = health.allowed && health.ready;
    const templates = useMemo(() => recordsOf(health.records, "workoutTemplate"), [health.records]);
    const fields = JSON.stringify([
      title,
      notes,
      kind,
      weekdays,
      reminderEnabled,
      reminderTime,
      reminderDay,
      templateId,
      twoWay,
    ]);
    const [baseline, setBaseline] = useState(fields);
    const { dismiss } = useModalMotion(scrimRef, panelRef, {
      variant: "center",
      active: !!editor,
      onDismiss: saving || archiving ? false : () => setEditor(null),
      dirty: fields !== baseline,
    });

    /* The +10 flash is brief and goes away on its own. */
    useEffect(() => {
      if (!earned) return;
      const timer = setTimeout(() => setEarned(null), 1400);
      return () => clearTimeout(timer);
    }, [earned]);

    const editing = editor?.routineId ? routines.find((r) => r.id === editor.routineId) : undefined;

    const rows = useMemo(
      () => (today ? dueRows(routines, completions, today, tab) : []),
      [routines, completions, today, tab],
    );
    const { done, total } = progressOf(rows);
    const lifetime = useMemo(() => points(completions), [completions]);
    const idle = useMemo(() => (today ? idleRoutines(routines, today) : []), [routines, today]);
    const archived = routines.filter((r) => r.archivedOn);

    /** Per-row save state, from the queued writes for this routine and period. */
    const syncOf = (row: DailyRow): "syncing" | "failed" | null => {
      /* The routine's own queued write counts too: a tick can't sync while its routine hasn't. */
      const entries = pending.filter(
        (e) =>
          (e.entity === "dailyCompletion" && e.targetId === `${row.routine.id}:${row.period}`) ||
          (e.entity === "dailyRoutine" && e.targetId === row.routine.id),
      );
      if (entries.some((e) => e.status === "failed" || e.status === "blocked")) return "failed";
      return entries.length ? "syncing" : null;
    };

    useEffect(() => {
      if (!editor) return;
      let active = true;
      const refresh = () => {
        void pushStatus()
          .then((state) => {
            if (active) setSubscribed(state.subscribed);
          })
          .catch(() => {
            if (active) setSubscribed(false);
          });
      };
      refresh();
      window.addEventListener("hushkeibo:preferences-closed", refresh);
      return () => {
        active = false;
        window.removeEventListener("hushkeibo:preferences-closed", refresh);
      };
    }, [editor]);

    /** The reminder day a form starts on: the saved one, or today's place in a new period. */
    const firstReminderDay = (kind: DailyKind, routine?: DailyRoutine) =>
      routine?.schedule.at(-1)?.kind === kind
        ? (routine.reminder?.day ?? 0)
        : today
          ? dayInPeriod(kind, today)
          : 0;

    /** Open the form for a routine, or for a new one that can stand for a workout template. */
    const openEditor = (routine?: DailyRoutine, template?: (typeof templates)[number]) => {
      const rule = routine?.schedule.at(-1);
      const next = {
        title: routine?.title ?? template?.data.name ?? "",
        notes: routine?.notes ?? "",
        kind: rule?.kind ?? (tab === "month" ? "monthly" : tab === "week" ? "weekly" : "daily"),
        weekdays: rule?.weekdays ?? [],
      };
      const enabled = routine?.reminder?.enabled ?? true;
      const time = routine?.reminder?.time ?? "19:00";
      const linked = templates.some((r) => r.id === routine?.workout?.templateId)
        ? routine!.workout!.templateId
        : (template?.id ?? "");
      const day = firstReminderDay(next.kind, routine);
      const both = routine?.workout?.twoWay ?? true;
      setTemplateId(linked);
      setTwoWay(both);
      setReminderEnabled(enabled);
      setReminderTime(time);
      setReminderDay(day);
      setEditor({ routineId: routine?.id ?? null });
      setTitle(next.title);
      setNotes(next.notes);
      setKind(next.kind);
      setWeekdays(next.weekdays);
      setBaseline(
        JSON.stringify([
          next.title,
          next.notes,
          next.kind,
          next.weekdays,
          enabled,
          time,
          day,
          linked,
          both,
        ]),
      );
      setEditorError("");
    };

    useImperativeHandle(ref, () => ({ openAdd: () => openEditor() }));

    const toggle = async (row: DailyRow) => {
      setError(null);
      try {
        await daily.setDone(row.routine, !row.done, row.period);
        if (!row.done) setEarned(row.routine.id);
      } catch (err) {
        setError({
          id: row.routine.id,
          message: errorText(err, t("daily.updateFailed")),
        });
      }
    };

    const submitEditor = async () => {
      if (!editor || !today || savingRef.current) return;
      if (!title.trim()) return setEditorError(t("form.titleRequired"));
      if (kind === "weekdays" && !weekdays.length) return setEditorError(t("daily.pickWeekday"));

      savingRef.current = true;
      setSaving(true);
      setEditorError("");
      try {
        const rule = {
          kind,
          ...(kind === "weekdays" ? { weekdays: [...weekdays].sort() } : {}),
        };
        const now = new Date().toISOString();
        const reminder = {
          enabled: reminderEnabled,
          time: reminderTime || "19:00",
          ...(spansDays(kind) ? { day: reminderDay } : {}),
        };
        const link = linkable ? { workout: templateId ? { templateId, twoWay } : undefined } : {};
        if (editing) {
          const started = completions.some((c) => c.routineId === editing.id && c.done);
          const same = JSON.stringify(rule) === JSON.stringify(stripFrom(editing.schedule.at(-1)));
          await daily.saveRoutine({
            ...editing,
            ...link,
            reminder,
            title: title.trim(),
            notes: notes.trim(),
            schedule: same
              ? editing.schedule
              : editSchedule(editing.schedule, rule, today, started),
          });
        } else {
          const created = newRoutine(
            { title: title.trim(), notes: notes.trim(), kind, weekdays },
            today,
            now,
          );
          await daily.saveRoutine({ ...created, ...link, reminder });
          setTab(tabOf(kind));
        }
        toast(editing ? t("daily.updated") : t("daily.added"));
        setEditor(null);
      } catch (err) {
        setEditorError(errorText(err, t("daily.saveFailed")));
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    };

    const archive = async (routine: DailyRoutine) => {
      if (!today) return;
      setArchiving(true);
      try {
        await daily.saveRoutine({ ...routine, archivedOn: today });
        toast(t("daily.archived"));
        setEditor(null);
      } finally {
        setArchiving(false);
      }
    };

    /** Bring an archived routine back with its history, points and streak. */
    const restore = async (routine: DailyRoutine, doneSet: Set<string>) => {
      if (!today || restoring) return;
      setRestoring(routine.id);
      setRestoringError(null);
      try {
        await daily.saveRoutine(restoreRoutine(routine, doneSet, today));
        toast(t("daily.restored"));
      } catch (err) {
        setRestoringError({
          id: routine.id,
          message: errorText(err, t("daily.restoreFailed")),
        });
      } finally {
        setRestoring(null);
      }
    };

    useSearchReveal(["daily"], (target) => {
      if (target.id.startsWith(NEW_LINKED_ROUTINE)) {
        const id = target.id.slice(NEW_LINKED_ROUTINE.length);
        const template = templates.find((r) => r.id === id);
        if (template) openEditor(undefined, template);
        return !!template;
      }
      const routine = routines.find((row) => row.id === target.id);
      if (!routine) return false;
      if (target.date) {
        setTab(tabOf(scheduleAt(routine.schedule, target.date)?.kind ?? "daily"));
        const day = target.date;
        setActivitySearch((last) => ({
          day,
          routineId: routine.id,
          sequence: (last?.sequence ?? 0) + 1,
        }));
        focusSearchRecord(`daily:${routine.id}:${target.date}`);
      } else {
        setShowArchived(!!routine.archivedOn);
        openEditor(routine);
      }
      return true;
    });

    if (daily.loading) {
      return (
        <div className="view view-loading">
          <LoadingBloom />
        </div>
      );
    }

    if (!daily.ready || !today) {
      return (
        <div className="view">
          <EmptyState title={t("daily.offline")} sub={t("daily.offlineHint")} />
        </div>
      );
    }

    const scheduleFrom = editing
      ? editSchedule(
          editing.schedule,
          { kind, ...(kind === "weekdays" ? { weekdays } : {}) },
          today,
          completions.some((completion) => completion.routineId === editing.id && completion.done),
        ).at(-1)?.from
      : undefined;

    return (
      <div className="view">
        {routines.length ? (
          <>
            <div className="daily-top">
              <Segmented
                label={t("daily.period")}
                options={[
                  { v: "today", label: t("state.today") },
                  { v: "week", label: t("daily.week") },
                  { v: "month", label: t("daily.month") },
                ]}
                value={tab}
                onChange={(next) => {
                  setTab(next);
                  setActivitySearch(undefined);
                }}
              />
              <div className="daily-progress" data-tour="tour-daily-progress">
                <span className="daily-count">
                  {rich(t("daily.doneCount", { done, total }), {
                    strong: (text) => <strong>{text}</strong>,
                  })}
                </span>
                <progress
                  value={done}
                  max={Math.max(total, 1)}
                  aria-label={t("daily.progressShort")}
                />
                <span className="daily-points">{t("daily.points", { lifetime })}</span>
              </div>
            </div>

            <section className="panel" data-tour="tour-daily-list">
              <div className="todo-task-list">
                {rows.length ? (
                  rows.map((row) => {
                    const sync = syncOf(row);
                    return (
                      <div
                        key={row.routine.id}
                        data-animate="fade-up"
                        className={"todo-task daily-task-row" + (row.done ? " done" : "")}
                      >
                        <button
                          type="button"
                          className={"todo-check" + (row.done ? " checked" : "")}
                          onClick={() => void toggle(row)}
                          aria-pressed={row.done}
                          aria-label={`${row.routine.title}: ${row.done ? t("daily.toggleUndone") : t("daily.toggleDone")}`}
                        >
                          {row.done ? <Icon name="check" size={14} /> : null}
                        </button>
                        <div className="daily-task-name todo-task-title">
                          <span>
                            <RoutineName routine={row.routine} />
                          </span>
                        </div>
                        <div className="daily-task-meta">
                          {earned === row.routine.id ? (
                            <span className="daily-plus" aria-hidden="true">
                              +{DAILY_POINTS}
                            </span>
                          ) : null}
                          {sync ? (
                            <span className={"daily-sync" + (sync === "failed" ? " failed" : "")}>
                              {sync === "failed" ? t("sync.cantSave") : t("sync.inProgress")}
                            </span>
                          ) : null}
                          {row.kind === "biweekly" || row.kind === "monthly" ? (
                            <span className="daily-streak">
                              {t("daily.until", { date: dayLabel(row.until) })}
                            </span>
                          ) : null}
                          <span
                            className="daily-streak"
                            aria-label={t("daily.streakLabel", {
                              current: streakLabel(row.streak.current, row.kind),
                              best: streakLabel(row.streak.best, row.kind),
                            })}
                          >
                            {streakLabel(row.streak.current, row.kind)}
                          </span>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={t("common.editNamed", { title: row.routine.title })}
                            onClick={() => openEditor(row.routine)}
                          >
                            <Icon name="edit" size={14} />
                          </button>
                        </div>
                        {error && error.id === row.routine.id ? (
                          <p className="auth-error daily-task-error" role="alert">
                            {error.message}
                          </p>
                        ) : null}
                      </div>
                    );
                  })
                ) : (
                  <EmptyState title={t(TAB_TEXT[tab].empty)} />
                )}
              </div>
              {tab === "today" && idle.length ? (
                <details className="daily-idle">
                  <summary>
                    {t("daily.notDue", { count: idle.length })}
                    <Icon name="chevD" size={16} />
                  </summary>
                  {idle.map((routine) => (
                    <button
                      key={routine.id}
                      type="button"
                      className="daily-title daily-idle-row"
                      aria-label={t("common.editNamed", { title: routine.title })}
                      onClick={() => openEditor(routine)}
                    >
                      <span>
                        <RoutineName routine={routine} />
                      </span>
                      <Icon name="edit" size={14} />
                    </button>
                  ))}
                </details>
              ) : null}
              {total > 0 && done === total ? (
                <p className="daily-all-done" role="status">
                  {t(TAB_TEXT[tab].done)}
                </p>
              ) : null}
            </section>
          </>
        ) : (
          <section className="panel" data-tour="tour-daily-list">
            <div data-tour="tour-daily-progress">
              <EmptyState title={t("daily.none")} />
            </div>
          </section>
        )}

        {routines.length ? (
          <section className="panel daily-history-section">
            <DailyActivity
              key={`${tab}:${activitySearch?.sequence ?? 0}`}
              daily={daily}
              tab={tab}
              initialDay={activitySearch?.day}
              initialRoutineId={activitySearch?.routineId}
            />
          </section>
        ) : null}

        {archived.length ? (
          <section className="panel daily-archived">
            <button
              type="button"
              className="disclosure-btn"
              aria-expanded={showArchived}
              aria-controls="daily-archived"
              onClick={() => setShowArchived((open) => !open)}
            >
              {t("daily.archivedCount", { count: archived.length })}
              <Icon name={showArchived ? "chevU" : "chevD"} size={15} />
            </button>
            <div id="daily-archived" hidden={!showArchived}>
              {showArchived ? (
                <ul className="daily-archive-list">
                  {archived.map((routine) => {
                    const doneSet = new Set(
                      completions
                        .filter((c) => c.routineId === routine.id && c.done)
                        .map((c) => c.period),
                    );
                    return (
                      <li key={routine.id}>
                        <span className="todo-task-title">
                          <RoutineName routine={routine} />
                        </span>
                        <span className="daily-streak">
                          {t("daily.bestPoints", {
                            best: computeStreak(routine, doneSet, today).best,
                            count: doneSet.size * DAILY_POINTS,
                          })}
                        </span>
                        <div className="daily-archive-actions">
                          <IconButton
                            icon="restore"
                            label={
                              restoring === routine.id
                                ? t("state.restoring")
                                : t("common.restoreNamed", { title: routine.title })
                            }
                            busy={restoring === routine.id}
                            disabled={restoring !== null}
                            onClick={() => void restore(routine, doneSet)}
                          />
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={t("common.deleteNamed", { title: routine.title })}
                            onClick={() => setDeleting(routine)}
                          >
                            <Icon name="trash" size={16} />
                          </button>
                        </div>
                        {restoringError && restoringError.id === routine.id ? (
                          <p className="auth-error" role="alert">
                            {restoringError.message}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          </section>
        ) : null}

        {deleting ? (
          <ConfirmDialog
            title={t("daily.delete")}
            message={t("daily.deleteConfirm", {
              title: deleting.title,
              count:
                completions.filter((c) => c.routineId === deleting.id && c.done).length *
                DAILY_POINTS,
            })}
            onCancel={() => setDeleting(null)}
            onConfirm={async () => {
              await daily.deleteRoutine(deleting.id);
              setDeleting(null);
              toast(t("daily.deleted"));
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
                  aria-labelledby="daily-editor-title"
                  noValidate
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitEditor();
                  }}
                >
                  <div className="modal-head">
                    <h3 id="daily-editor-title">{editing ? t("daily.edit") : t("routine.add")}</h3>
                    <button
                      className="icon-btn"
                      type="button"
                      onClick={dismiss}
                      aria-label={t("action.close")}
                      disabled={saving || archiving}
                    >
                      <Icon name="close" size={18} />
                    </button>
                  </div>
                  <div className="modal-body modal-scroll">
                    <div className="editor-fields">
                      <div className="editor-field">
                        <label className="fld-label" htmlFor="daily-title">
                          {t("form.title")}
                        </label>
                        <input
                          id="daily-title"
                          className="text-in wallet-field"
                          value={title}
                          maxLength={120}
                          onChange={(e) => setTitle(e.target.value)}
                        />
                      </div>

                      <div className="editor-field">
                        <span className="fld-label">{t("event.repeats")}</span>
                        <OptionPicker
                          label={t("daily.recurrence")}
                          options={DAILY_KINDS.map((id) => ({ id, label: t(KIND_LABELS[id]) }))}
                          value={kind}
                          onChange={(id) => {
                            const next = id as DailyKind;
                            setKind(next);
                            setReminderDay(firstReminderDay(next, editing));
                          }}
                        />
                        {kind === "weekdays" ? (
                          <div className="sub-row" role="group" aria-label={t("daily.weekdays")}>
                            {weekdayLabels().map((label, i) => (
                              <button
                                key={label}
                                type="button"
                                role="checkbox"
                                aria-checked={weekdays.includes(i)}
                                className={"sub-chip" + (weekdays.includes(i) ? " active" : "")}
                                onClick={() =>
                                  setWeekdays((prev) =>
                                    prev.includes(i) ? prev.filter((d) => d !== i) : [...prev, i],
                                  )
                                }
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        ) : null}
                        {editing ? (
                          <p className="fld-hint">
                            {scheduleFrom && scheduleFrom > today
                              ? t("daily.newSchedule", {
                                  scheduleFrom: dayLabel(scheduleFrom, true),
                                })
                              : t("daily.appliesNow")}
                          </p>
                        ) : null}
                      </div>

                      <div className="editor-field">
                        <label className="fld-label" htmlFor="daily-notes">
                          {t("daily.notes")}
                        </label>
                        <textarea
                          id="daily-notes"
                          className="text-in daily-notes-in"
                          rows={3}
                          maxLength={1000}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                        />
                      </div>
                      {linkable ? (
                        <div className="editor-field">
                          <span className="fld-label">{t("link.workout")}</span>
                          {templates.length ? (
                            <OptionPicker
                              label={t("link.workout")}
                              value={templateId}
                              onChange={setTemplateId}
                              options={[
                                { id: "", label: t("link.none") },
                                ...templates.map((r) => ({ id: r.id, label: r.data.name })),
                              ]}
                            />
                          ) : (
                            <p className="fld-hint">{t("link.needTemplate")}</p>
                          )}
                          {templateId ? (
                            <>
                              <label className="toggle-line tight">
                                <input
                                  type="checkbox"
                                  checked={twoWay}
                                  onChange={(event) => setTwoWay(event.target.checked)}
                                />
                                <span className="toggle-ui" />
                                <span>{t("link.twoWay")}</span>
                              </label>
                              <p className="fld-hint">
                                {t(twoWay ? "link.onNote" : "link.offNote")}
                              </p>
                            </>
                          ) : null}
                        </div>
                      ) : null}
                      <div className="editor-field">
                        <div className="notify-head">
                          <label className="toggle-line tight">
                            <input
                              type="checkbox"
                              checked={reminderEnabled}
                              onChange={(event) => setReminderEnabled(event.target.checked)}
                            />
                            <span className="toggle-ui" />
                            <span>
                              <Icon name="bell" size={15} /> {t("daily.reminder")}
                            </span>
                          </label>
                        </div>
                        {reminderEnabled && (
                          <>
                            {spansDays(kind) ? (
                              <ReminderDayField
                                kind={kind}
                                value={reminderDay}
                                onChange={setReminderDay}
                              />
                            ) : null}
                            <span className="fld-label" id="daily-reminder-time">
                              {t("daily.reminderTime", { timeZone: daily.timeZone ?? "" })}
                            </span>
                            <div role="group" aria-labelledby="daily-reminder-time">
                              <TimePicker value={reminderTime} onChange={setReminderTime} />
                            </div>
                            <p className="fld-hint">{t("daily.reminderNote")}</p>
                            {!subscribed && (
                              <button
                                type="button"
                                className="link-btn"
                                onClick={() =>
                                  window.dispatchEvent(new Event("hushkeibo:open-push-preferences"))
                                }
                              >
                                {t("daily.setUpPush")}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                      {editorError ? (
                        <p className="auth-error auth-error--gap" role="alert">
                          {editorError}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <div className="modal-foot">
                    {editing ? (
                      <ArchiveButton
                        disabled={saving || archiving}
                        onConfirm={() => archive(editing)}
                        title={editing.title}
                      />
                    ) : (
                      <span />
                    )}
                    <div className="mf-right">
                      <IconButton
                        icon="close"
                        label={t("action.cancel")}
                        onClick={dismiss}
                        disabled={saving || archiving}
                      />
                      <button
                        className="primary-btn"
                        type="submit"
                        disabled={saving || archiving || !title.trim()}
                      >
                        {saving
                          ? t("state.saving")
                          : editing
                            ? t("action.saveChanges")
                            : t("routine.add")}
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
  },
);

/** Which day of a week, two weeks or a month to remind on, as days after its first. */
function ReminderDayField({
  kind,
  value,
  onChange,
}: {
  kind: DailyKind;
  value: number;
  onChange: (day: number) => void;
}) {
  const t = useT();
  const label = t("daily.reminderDay");
  const week = value < 7 ? 0 : 7;

  if (kind === "monthly")
    return (
      <>
        <span className="fld-label">{label}</span>
        <OptionPicker
          label={label}
          value={String(value)}
          onChange={(next) => onChange(Number(next))}
          options={Array.from({ length: 31 }, (_, day) => ({
            id: String(day),
            label: t("daily.dayOfMonth", { n: day + 1 }),
          }))}
        />
        {value > 27 ? <p className="fld-hint">{t("daily.shortMonth")}</p> : null}
      </>
    );

  return (
    <>
      <span className="fld-label">{label}</span>
      {kind === "biweekly" ? (
        <Segmented
          label={t("daily.whichWeek")}
          value={week ? "second" : "first"}
          onChange={(next) => onChange((value % 7) + (next === "second" ? 7 : 0))}
          options={[
            { v: "first", label: t("daily.firstWeek") },
            { v: "second", label: t("daily.secondWeek") },
          ]}
        />
      ) : null}
      <div className="sub-row" role="radiogroup" aria-label={label}>
        {weekdayLabels().map((name, i) => (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={value % 7 === i}
            className={"sub-chip" + (value % 7 === i ? " active" : "")}
            onClick={() => onChange(week + i)}
          >
            {name}
          </button>
        ))}
      </div>
    </>
  );
}

/** A routine's title with its full note beneath it. */
function RoutineName({ routine }: { routine: DailyRoutine }) {
  return (
    <>
      {routine.title}
      {routine.notes ? <span className="daily-note">{routine.notes}</span> : null}
    </>
  );
}

/** A schedule entry without its start date, for comparing recurrence only. */
function stripFrom(rule: DailyRoutine["schedule"][number] | undefined) {
  if (!rule) return undefined;
  return { kind: rule.kind, ...(rule.kind === "weekdays" ? { weekdays: rule.weekdays } : {}) };
}

function ArchiveButton({
  title,
  disabled,
  onConfirm,
}: {
  title: string;
  disabled: boolean;
  onConfirm: () => Promise<unknown>;
}) {
  const t = useT();
  const [asking, setAsking] = useState(false);

  return (
    <>
      <IconButton
        icon="archive"
        label={t("action.archive")}
        disabled={disabled}
        onClick={() => setAsking(true)}
      />
      {asking ? (
        <ConfirmDialog
          title={t("daily.archive")}
          message={t("daily.archiveConfirm", { title })}
          confirmLabel={t("action.archive")}
          pendingLabel={t("state.archiving")}
          danger={false}
          arm={false}
          onCancel={() => setAsking(false)}
          onConfirm={async () => {
            await onConfirm();
            setAsking(false);
          }}
        />
      ) : null}
    </>
  );
}
