import { errorText } from "@/frontend/lib/error-text";
import { TimePicker } from "@/frontend/components/DateTimePicker";
import { HealthDialog } from "@/frontend/components/health/HealthDialog";
import { LoadingBloom } from "@/frontend/components/LoadingBloom";
import { ConfirmDialog, EmptyState, Icon } from "@/frontend/components/ui";
import { api } from "@/frontend/lib/api";
import { dayLabel, fmtTime } from "@/frontend/lib/data";
import { toast } from "@/frontend/lib/feedback";
import type { DailyState } from "@/frontend/lib/hooks/useDaily";
import { useT } from "@/frontend/lib/hooks/useT";
import { connectivity } from "@/frontend/lib/net/connectivity";
import { pushStatus } from "@/frontend/lib/push/subscribe";
import { useSearchReveal } from "@/frontend/lib/search/reveal";
import {
  DAILY_POINTS,
  DEFAULT_REFLECT_TIMES,
  QUEST_SLOTS,
  dueRows,
  newRoutine,
  restoreRoutine,
  type DailyRoutine,
  type DailyRow,
  type QuestSlot,
  type ReflectTimes,
} from "@/lib/daily";
import { ACHIEVED_POINTS } from "@/lib/level";
import { timesSpaced } from "@/lib/nudge";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useState } from "react";

/*
 * Reflections view
 * ────────────────
 * Quests in the person's own words. Each is an every-day routine with a `quest` field: ticking
 * it records a day of reflection, and achieving it closes it for good. Morning and night pushes
 * carry the quest's text, so the server holds a readable copy only while one is on.
 */

/** Imperative handle so the shell's page action can open the editor. */
export type ReflectionsHandle = { openAdd: () => void };

type Open = { kind: "edit"; quest?: DailyRoutine } | { kind: "times" } | null;

export const Reflections = forwardRef<ReflectionsHandle, { address: string; daily: DailyState }>(
  function Reflections({ address, daily }, ref) {
    const t = useT();
    const { quests, questCompletions, today, pending } = daily;
    const [open, setOpen] = useState<Open>(null);
    const [showAchieved, setShowAchieved] = useState(false);
    const [deleting, setDeleting] = useState<DailyRoutine | null>(null);
    const [earned, setEarned] = useState<string | null>(null);
    const [error, setError] = useState<{ id: string; message: string } | null>(null);
    const [busy, setBusy] = useState(false);

    const queryClient = useQueryClient();
    const timesKey = ["reflect-times", address.toLowerCase()];
    const timesQuery = useQuery({
      queryKey: timesKey,
      queryFn: async () => (await api.users.me()).user.reflectTimes ?? DEFAULT_REFLECT_TIMES,
    });
    const times = timesQuery.data ?? DEFAULT_REFLECT_TIMES;

    const rows = useMemo(
      () => (today ? dueRows(quests, questCompletions, today, "today") : []),
      [quests, questCompletions, today],
    );
    const achieved = useMemo(
      () =>
        quests
          .filter((q) => q.archivedOn)
          .sort((a, b) => b.archivedOn!.localeCompare(a.archivedOn!)),
      [quests],
    );
    /** The days one quest was reflected on. */
    const daysOf = (id: string) =>
      new Set(questCompletions.filter((c) => c.routineId === id && c.done).map((c) => c.period));

    /* The +10 flash is brief and goes away on its own. */
    useEffect(() => {
      if (!earned) return;
      const timer = setTimeout(() => setEarned(null), 1400);
      return () => clearTimeout(timer);
    }, [earned]);

    useImperativeHandle(ref, () => ({ openAdd: () => setOpen({ kind: "edit" }) }));

    useSearchReveal(["quest"], (target) => {
      const quest = quests.find((q) => q.id === target.id);
      if (!quest) return false;
      if (quest.archivedOn) setShowAchieved(true);
      else setOpen({ kind: "edit", quest });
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
          <EmptyState title={t("quest.offline")} sub={t("quest.offlineHint")} />
        </div>
      );
    }

    /** Run one change for a quest, and show what went wrong beside it. */
    const act = async (id: string, change: () => Promise<unknown>) => {
      if (busy) return;
      setBusy(true);
      setError(null);
      try {
        await change();
      } catch (err) {
        setError({ id, message: errorText(err, t("quest.saveFailed")) });
      } finally {
        setBusy(false);
      }
    };

    /** Mark or unmark today's reflection. */
    const toggle = (row: DailyRow) =>
      act(row.routine.id, async () => {
        await daily.setDone(row.routine, !row.done, row.period);
        if (!row.done) setEarned(row.routine.id);
      });

    /** Close a quest as achieved today. Reversible, so it is not confirmed first. */
    const achieve = (quest: DailyRoutine) =>
      act(quest.id, async () => {
        await daily.saveRoutine({ ...quest, archivedOn: today });
        toast(t("quest.achievedToast", { points: ACHIEVED_POINTS }));
      });

    /** Reopen an achieved quest with its history; the achievement points go. */
    const bringBack = (quest: DailyRoutine) =>
      act(quest.id, async () => {
        await daily.saveRoutine(restoreRoutine(quest, daysOf(quest.id), today));
        toast(t("quest.broughtBack"));
      });

    /** Queued writes for this quest: still on their way, or refused. */
    const syncOf = (id: string): "syncing" | "failed" | null => {
      const entries = pending.filter((e) => e.targetId === id || e.targetId.startsWith(`${id}:`));
      if (entries.some((e) => e.status === "failed" || e.status === "blocked")) return "failed";

      return entries.length ? "syncing" : null;
    };

    /** The message for a quest whose last change failed. */
    const errorFor = (id: string) =>
      error?.id === id ? (
        <p className="auth-error daily-task-error" role="alert">
          {error.message}
        </p>
      ) : null;

    return (
      <div className="view">
        <section className="panel">
          <div className="quest-times" data-tour="tour-reflections-times">
            <dl className="health-facts">
              {QUEST_SLOTS.map((slot) => (
                <div key={slot}>
                  <dt>{t(`quest.slot.${slot}`)}</dt>
                  <dd>{fmtTime(times[slot])}</dd>
                </div>
              ))}
            </dl>
            <button type="button" className="link-btn" onClick={() => setOpen({ kind: "times" })}>
              {t("quest.changeTimes")}
            </button>
          </div>
        </section>

        <section className="panel" data-tour="tour-reflections-list">
          {rows.length ? (
            <div className="todo-task-list">
              {rows.map((row) => {
                const { routine: quest, done, streak } = row;
                const sync = syncOf(quest.id);
                const { title, notes } = quest;
                const slots = quest.quest?.slots ?? [];

                return (
                  <div
                    key={quest.id}
                    data-animate="fade-up"
                    className="todo-task daily-task-row quest-row"
                  >
                    <button
                      type="button"
                      className={"todo-check" + (done ? " checked" : "")}
                      aria-pressed={done}
                      aria-label={t(done ? "quest.markUndone" : "quest.markDone", { title })}
                      onClick={() => void toggle(row)}
                    >
                      {done ? <Icon name="check" size={14} /> : null}
                    </button>
                    <button
                      type="button"
                      className="daily-title daily-task-name todo-task-title"
                      aria-label={[t("common.editNamed", { title }), notes]
                        .filter(Boolean)
                        .join(". ")}
                      onClick={() => setOpen({ kind: "edit", quest })}
                    >
                      <span>
                        {title}
                        {notes ? <span className="daily-note">{notes}</span> : null}
                      </span>
                    </button>
                    <div className="daily-task-meta">
                      {streak.current ? (
                        <span
                          className="daily-streak"
                          aria-label={t("daily.streakLabel", {
                            current: t("daily.streak.day", { n: streak.current }),
                            best: t("daily.streak.day", { n: streak.best }),
                          })}
                        >
                          {t("daily.streak.day", { n: streak.current })}
                        </span>
                      ) : null}
                      {/* Both reminders are the usual choice, so only a different one is worth saying. */}
                      {slots.length < QUEST_SLOTS.length ? (
                        <span className="daily-streak">
                          {t(slots[0] ? `quest.only.${slots[0]}` : "quest.only.none")}
                        </span>
                      ) : null}
                      {earned === quest.id ? (
                        <span className="daily-plus" aria-hidden="true">
                          +{DAILY_POINTS}
                        </span>
                      ) : null}
                      {sync ? (
                        <span className={"daily-sync" + (sync === "failed" ? " failed" : "")}>
                          {sync === "failed" ? t("sync.cantSave") : t("sync.inProgress")}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        className="link-btn"
                        disabled={busy}
                        aria-label={t("quest.achieveNamed", { title })}
                        onClick={() => void achieve(quest)}
                      >
                        {t("quest.achieve")}
                      </button>
                    </div>
                    {errorFor(quest.id)}
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              title={t(achieved.length ? "quest.allAchieved" : "quest.empty")}
              sub={t("quest.emptyHint")}
            />
          )}
        </section>

        {achieved.length ? (
          <section className="panel daily-archived">
            <button
              type="button"
              className="disclosure-btn"
              aria-expanded={showAchieved}
              aria-controls="quests-achieved"
              onClick={() => setShowAchieved((shown) => !shown)}
            >
              {t("quest.achievedCount", { count: achieved.length })}
              <Icon name={showAchieved ? "chevU" : "chevD"} size={15} />
            </button>
            <div id="quests-achieved" hidden={!showAchieved}>
              <ul className="daily-archive-list">
                {achieved.map((quest) => (
                  <li key={quest.id}>
                    <span className="todo-task-title">
                      {quest.title}
                      {quest.notes ? <span className="daily-note">{quest.notes}</span> : null}
                    </span>
                    <span className="daily-streak">{dayLabel(quest.archivedOn!, true)}</span>
                    <div className="daily-archive-actions">
                      <button
                        type="button"
                        className="ghost-btn"
                        disabled={busy}
                        aria-label={t("quest.bringBackNamed", { title: quest.title })}
                        onClick={() => void bringBack(quest)}
                      >
                        {t("quest.bringBack")}
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={t("common.deleteNamed", { title: quest.title })}
                        onClick={() => setDeleting(quest)}
                      >
                        <Icon name="trash" size={16} />
                      </button>
                    </div>
                    {errorFor(quest.id)}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ) : null}

        {open?.kind === "edit" ? (
          <QuestDialog
            daily={daily}
            quest={open.quest}
            times={times}
            onDelete={setDeleting}
            onClose={() => setOpen(null)}
          />
        ) : open?.kind === "times" ? (
          <TimesDialog
            saved={times}
            timeZone={daily.timeZone ?? ""}
            onSaved={(next) => queryClient.setQueryData(timesKey, next)}
            onClose={() => setOpen(null)}
          />
        ) : null}

        {deleting ? (
          <ConfirmDialog
            title={t("quest.delete")}
            message={t("quest.deleteConfirm", {
              title: deleting.title,
              count:
                daysOf(deleting.id).size * DAILY_POINTS +
                (deleting.archivedOn ? ACHIEVED_POINTS : 0),
            })}
            onCancel={() => setDeleting(null)}
            onConfirm={async () => {
              await daily.deleteRoutine(deleting.id);
              setDeleting(null);
              setOpen(null);
              toast(t("quest.deleted"));
            }}
          />
        ) : null}
      </div>
    );
  },
);

/** Whether this device gets pushes, re-read after Preferences closes. */
function useSubscribed(): boolean {
  const [subscribed, setSubscribed] = useState(true);

  useEffect(() => {
    let active = true;
    /** Ask the browser; a failure reads as not subscribed. */
    const refresh = async () => {
      const on = await pushStatus().then(
        (state) => state.subscribed,
        () => false,
      );
      if (active) setSubscribed(on);
    };
    void refresh();
    window.addEventListener("hushkeibo:preferences-closed", refresh);
    return () => {
      active = false;
      window.removeEventListener("hushkeibo:preferences-closed", refresh);
    };
  }, []);

  return subscribed;
}

/** Add or edit a quest. */
function QuestDialog({
  daily,
  quest,
  times,
  onDelete,
  onClose,
}: {
  daily: DailyState;
  quest?: DailyRoutine;
  times: ReflectTimes;
  onDelete: (quest: DailyRoutine) => void;
  onClose: () => void;
}) {
  const t = useT();
  const subscribed = useSubscribed();
  const [title, setTitle] = useState(quest?.title ?? "");
  const [notes, setNotes] = useState(quest?.notes ?? "");
  const [slots, setSlots] = useState<QuestSlot[]>(quest?.quest?.slots ?? [...QUEST_SLOTS]);

  return (
    <HealthDialog
      title={quest ? t("quest.edit") : t("quest.add")}
      value={[title, notes, slots]}
      submitLabel={quest ? t("action.saveChanges") : t("quest.add")}
      onClose={onClose}
      aside={
        quest ? (
          <button type="button" className="ghost-btn danger" onClick={() => onDelete(quest)}>
            {t("action.delete")}
          </button>
        ) : undefined
      }
      onSubmit={async () => {
        if (!title.trim()) throw new Error(t("form.titleRequired"));
        const fields = { title: title.trim(), notes: notes.trim() };
        await daily.saveRoutine({
          ...(quest ??
            newRoutine({ ...fields, kind: "daily" }, daily.today!, new Date().toISOString())),
          ...fields,
          quest: { slots },
        });
        toast(t(quest ? "quest.updated" : "quest.added"));
      }}
    >
      <div className="editor-field">
        <label className="fld-label" htmlFor="quest-title">
          {t("quest.title")}
        </label>
        <input
          id="quest-title"
          className="text-in wallet-field"
          value={title}
          maxLength={120}
          placeholder={t("quest.titleHint")}
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>
      <div className="editor-field">
        <label className="fld-label" htmlFor="quest-notes">
          {t("quest.notes")}
        </label>
        <textarea
          id="quest-notes"
          className="text-in daily-notes-in"
          rows={3}
          maxLength={1000}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
      </div>
      <div className="editor-field">
        <span className="fld-label">{t("quest.remindMe")}</span>
        <div className="sub-row" role="group" aria-label={t("quest.remindMe")}>
          {QUEST_SLOTS.map((slot) => (
            <button
              key={slot}
              type="button"
              role="checkbox"
              aria-checked={slots.includes(slot)}
              className={"sub-chip" + (slots.includes(slot) ? " active" : "")}
              onClick={() =>
                setSlots((prev) => QUEST_SLOTS.filter((s) => prev.includes(s) !== (s === slot)))
              }
            >
              {t("quest.slotAt", { slot: t(`quest.slot.${slot}`), time: fmtTime(times[slot]) })}
            </button>
          ))}
        </div>
        {slots.length ? <p className="fld-hint">{t("quest.privacy")}</p> : null}
        {slots.length && !subscribed ? (
          <button
            type="button"
            className="link-btn"
            onClick={() => window.dispatchEvent(new Event("hushkeibo:open-push-preferences"))}
          >
            {t("quest.setUpPush")}
          </button>
        ) : null}
      </div>
    </HealthDialog>
  );
}

/** Set the account's morning and night times. Needs a connection: the server keeps them. */
function TimesDialog({
  saved,
  timeZone,
  onSaved,
  onClose,
}: {
  saved: ReflectTimes;
  timeZone: string;
  onSaved: (times: ReflectTimes) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [times, setTimes] = useState(saved);

  return (
    <HealthDialog
      title={t("quest.times")}
      value={times}
      onClose={onClose}
      onSubmit={async () => {
        if (!timesSpaced([times.morning, times.night])) throw new Error(t("quest.timesClose"));
        if (!connectivity.isOnline()) throw new Error(t("quest.timesOffline"));
        await api.users.updateMe({ reflectTimes: times });
        onSaved(times);
        toast(t("quest.timesSaved"));
      }}
    >
      {QUEST_SLOTS.map((slot) => (
        <div className="editor-field" key={slot}>
          <span className="fld-label" id={`quest-time-${slot}`}>
            {t(`quest.slot.${slot}`)}
          </span>
          <div role="group" aria-labelledby={`quest-time-${slot}`}>
            <TimePicker
              value={times[slot]}
              onChange={(time) => setTimes((prev) => ({ ...prev, [slot]: time }))}
            />
          </div>
        </div>
      ))}
      <p className="fld-hint">{t("quest.timesHint", { timeZone })}</p>
    </HealthDialog>
  );
}
