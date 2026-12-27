import { DatePicker } from "@/frontend/components/DateTimePicker";
import { WeightDialog, weightFor } from "@/frontend/components/health/Body";
import {
  asText,
  DeleteButton,
  figure,
  HealthDialog,
  needNumber,
  NumberField,
  readNumber,
} from "@/frontend/components/health/HealthDialog";
import {
  reminderDraft,
  ReminderFields,
  reminderRule,
} from "@/frontend/components/health/ReminderFields";
import { OptionPicker } from "@/frontend/components/OptionPicker";
import { EmptyState, Icon, Segmented } from "@/frontend/components/ui";
import { dayLabel, fmtTime } from "@/frontend/lib/data";
import { toast } from "@/frontend/lib/feedback";
import type { HealthState } from "@/frontend/lib/hooks/useHealth";
import { useT } from "@/frontend/lib/hooks/useT";
import type { SearchKind } from "@/frontend/lib/search/model";
import { focusSearchRecord, useSearchReveal } from "@/frontend/lib/search/reveal";
import { clientObjectId } from "@/frontend/lib/sync/object-id";
import {
  ACTIVITIES,
  activityOf,
  burnOf,
  minutesForSets,
  minutesOf,
  recordsOf,
  type ActivityId,
  type Exercise as ExerciseEntry,
  type ExerciseGroup,
  type RecordOf,
} from "@/lib/health";
import { t } from "@/lib/i18n";
import { forwardRef, useId, useImperativeHandle, useState } from "react";

const GROUPS = ["strength", "dynamic", "aerobic"] as const;
const MAX_EXERCISES = 30;
const SEARCH_KINDS: SearchKind[] = ["workoutTemplate", "session"];

export type ExerciseHandle = { openAdd: () => void };

type Open =
  | { kind: "session"; session?: RecordOf<"session"> }
  | { kind: "template"; template?: RecordOf<"workoutTemplate"> }
  | { kind: "weight" }
  | null;

/** An exercise being typed: numbers stay text until they are checked. */
type ExerciseDraft = {
  key: string;
  activity: ActivityId;
  name: string;
  sets: string;
  reps: string;
  kg: string;
  minutes: string;
  /** Minutes follow the number of sets until the person types their own. */
  timed: boolean;
};

const exerciseDraft = (exercise?: ExerciseEntry): ExerciseDraft => ({
  key: clientObjectId(),
  activity: exercise?.activity ?? "weights",
  name: exercise?.name ?? "",
  sets: asText(exercise?.sets),
  reps: asText(exercise?.reps),
  kg: asText(exercise?.kg),
  minutes: asText(exercise?.minutes),
  timed: !!exercise,
});

/** An unknown id comes from a newer version of the app; show it with strength work. */
const groupOf = (id: ActivityId): ExerciseGroup => activityOf(id)?.group ?? "strength";

/** Exercises as typed so far, for the live estimate. */
const liveExercises = (drafts: ExerciseDraft[]): ExerciseEntry[] =>
  drafts.map(({ activity, minutes }) => ({
    activity,
    minutes: Math.max(0, Number(minutes)) || 0,
  }));

/** Exercises to save, or an error naming the box that is wrong. */
function readExercises(drafts: ExerciseDraft[]): ExerciseEntry[] {
  if (!drafts.length) throw new Error(t("ex.need"));

  return drafts.map((draft) => {
    const group = groupOf(draft.activity);
    const name = draft.name.trim();
    const sets = group === "aerobic" ? undefined : readNumber(t("ex.sets"), draft.sets, 1, 100);
    const reps = group === "aerobic" ? undefined : readNumber(t("ex.reps"), draft.reps, 1, 1000);
    const kg = group === "strength" ? readNumber(t("ex.kg"), draft.kg, 0, 1000) : undefined;

    return {
      activity: draft.activity,
      minutes: needNumber(t("ex.minutes"), draft.minutes, 1, 1440),
      ...(name ? { name } : {}),
      ...(sets ? { sets } : {}),
      ...(reps ? { reps } : {}),
      ...(kg ? { kg } : {}),
    };
  });
}

/** One exercise as a short line: its name, then sets, weight and time. */
function exerciseLine(e: ExerciseEntry): string {
  const known = activityOf(e.activity);

  return [
    e.name ?? (known ? t(`act.${e.activity}`) : e.activity),
    e.sets && e.reps ? t("ex.setsReps", { sets: e.sets, reps: e.reps }) : null,
    e.kg ? t("body.kg", { n: figure(e.kg, 1) }) : null,
    t("health.minutes", { n: figure(e.minutes) }),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The list of exercises shared by the workout form and the template form. */
function ExercisesEditor({
  drafts,
  onChange,
}: {
  drafts: ExerciseDraft[];
  onChange: (drafts: ExerciseDraft[]) => void;
}) {
  const t = useT();
  const uid = useId();

  /** Change one exercise, suggesting minutes from its sets until they are typed. */
  const edit = (key: string, patch: Partial<ExerciseDraft>) =>
    onChange(
      drafts.map((row) => {
        if (row.key !== key) return row;
        const next = { ...row, ...patch };
        const sets = Math.round(Number(next.sets));
        if (patch.sets !== undefined && !next.timed)
          next.minutes = sets > 0 && sets <= 100 ? String(minutesForSets(sets)) : "";

        return next;
      }),
    );

  return (
    <>
      {drafts.map((draft, i) => {
        const group = groupOf(draft.activity);
        const id = `${uid}-${draft.key}`;

        return (
          <fieldset key={draft.key} className="health-exercise">
            <legend>{t("ex.exerciseN", { n: i + 1 })}</legend>
            {drafts.length > 1 ? (
              <button
                type="button"
                className="icon-btn"
                aria-label={t("ex.removeN", { n: i + 1 })}
                onClick={() => onChange(drafts.filter((row) => row.key !== draft.key))}
              >
                <Icon name="close" size={16} />
              </button>
            ) : null}
            <div className="editor-field">
              <span className="fld-label">{t("ex.activity")}</span>
              <Segmented<ExerciseGroup>
                label={t("ex.activity")}
                value={group}
                onChange={(next) =>
                  edit(draft.key, { activity: ACTIVITIES.find((row) => row[1] === next)![0] })
                }
                options={GROUPS.map((v) => ({ v, label: t(`ex.group.${v}`) }))}
              />
              <OptionPicker
                label={t("ex.activity")}
                value={draft.activity}
                onChange={(next) => edit(draft.key, { activity: next as ActivityId })}
                options={ACTIVITIES.filter((row) => row[1] === group).map(([value]) => ({
                  id: value,
                  label: t(`act.${value}`),
                }))}
              />
            </div>
            <div className="editor-field">
              <label className="fld-label" htmlFor={id}>
                {t("ex.ownName")} <small>{t("state.optional")}</small>
              </label>
              <input
                id={id}
                className="text-in"
                maxLength={60}
                placeholder={t("ex.ownNameHint")}
                value={draft.name}
                onChange={(event) => edit(draft.key, { name: event.target.value })}
              />
            </div>
            <div className="health-pair">
              {group === "aerobic" ? null : (
                <>
                  <NumberField
                    label={t("ex.sets")}
                    value={draft.sets}
                    onChange={(sets) => edit(draft.key, { sets })}
                  />
                  <NumberField
                    label={t("ex.reps")}
                    value={draft.reps}
                    onChange={(reps) => edit(draft.key, { reps })}
                  />
                </>
              )}
              {group === "strength" ? (
                <NumberField
                  label={t("ex.kg")}
                  value={draft.kg}
                  onChange={(kg) => edit(draft.key, { kg })}
                />
              ) : null}
              <NumberField
                label={t("ex.minutes")}
                value={draft.minutes}
                onChange={(minutes) => edit(draft.key, { minutes, timed: true })}
              />
            </div>
          </fieldset>
        );
      })}
      {drafts.length < MAX_EXERCISES ? (
        <button
          type="button"
          className="link-btn"
          onClick={() => onChange([...drafts, exerciseDraft()])}
        >
          <Icon name="plus" size={15} /> {t("ex.add")}
        </button>
      ) : null}
    </>
  );
}

/** Total minutes and estimated burn, or a prompt for the weight the estimate needs. */
function Estimate({ exercises, kg }: { exercises: ExerciseEntry[]; kg?: number }) {
  const t = useT();
  const minutes = figure(minutesOf(exercises));
  const kcal = burnOf(exercises, kg);

  return (
    <p className="health-total" role="status">
      {kcal === undefined
        ? `${t("health.minutes", { n: minutes })} · ${t("ex.noWeight")}`
        : t("ex.estimate", { minutes, kcal: figure(kcal) })}
    </p>
  );
}

/** Log or edit a workout. The burn is stored, so a later weight never rewrites a past day. */
function SessionDialog({
  health,
  session,
  onClose,
}: {
  health: HealthState;
  session?: RecordOf<"session">;
  onClose: () => void;
}) {
  const t = useT();
  const today = health.today!;
  const [name, setName] = useState(session?.data.name ?? "");
  const [day, setDay] = useState(session?.day ?? today);
  const [drafts, setDrafts] = useState(() =>
    session ? session.data.exercises.map(exerciseDraft) : [exerciseDraft()],
  );
  const kg = weightFor(health.records, day);

  /** Check the form, work out the burn at that day's weight and save. */
  const submit = async () => {
    if (day > today) throw new Error(t("ex.dateFuture"));
    const exercises = readExercises(drafts);
    const kcal = burnOf(exercises, kg);
    await health.change({
      save: [
        {
          id: session?.id ?? clientObjectId(),
          day,
          at: session?.at ?? new Date().toISOString(),
          data: {
            k: "session",
            name: name.trim(),
            exercises,
            ...(kcal === undefined ? {} : { kcal }),
            ...(session?.data.templateId ? { templateId: session.data.templateId } : {}),
          },
        },
      ],
    });
    toast(t("health.logged"));
  };

  return (
    <HealthDialog
      title={t(session ? "ex.edit" : "ex.log")}
      value={[name, day, drafts]}
      onClose={onClose}
      onSubmit={submit}
      aside={
        session ? (
          <DeleteButton
            health={health}
            ids={[session.id]}
            name={titleOf(session)}
            onDeleted={onClose}
          />
        ) : undefined
      }
    >
      <div className="health-pair">
        <div className="editor-field">
          <label className="fld-label" htmlFor="session-name">
            {t("health.name")} <small>{t("state.optional")}</small>
          </label>
          <input
            id="session-name"
            className="text-in"
            maxLength={60}
            placeholder={t("ex.nameHint")}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="editor-field">
          <span className="fld-label">{t("ex.date")}</span>
          <DatePicker value={day} onChange={setDay} />
        </div>
      </div>
      <ExercisesEditor drafts={drafts} onChange={setDrafts} />
      <Estimate exercises={liveExercises(drafts)} kg={kg} />
      <p className="fld-hint">{t("ex.burnNote")}</p>
    </HealthDialog>
  );
}

/** Save a workout to repeat, with an optional reminder. */
function TemplateDialog({
  health,
  template,
  onClose,
}: {
  health: HealthState;
  template?: RecordOf<"workoutTemplate">;
  onClose: () => void;
}) {
  const t = useT();
  const today = health.today!;
  const [name, setName] = useState(template?.data.name ?? "");
  const [drafts, setDrafts] = useState(() =>
    template ? template.data.exercises.map(exerciseDraft) : [exerciseDraft()],
  );
  const [reminder, setReminder] = useState(() => reminderDraft(template?.data.reminder));
  const [time, setTime] = useState(template?.data.time ?? "18:00");

  /** Check the form and save it under the same id when editing. */
  const submit = async () => {
    const title = name.trim();
    if (!title) throw new Error(t("health.required", { label: t("health.name") }));
    const rule = reminderRule(reminder, [time], today);
    await health.change({
      save: [
        {
          id: template?.id ?? clientObjectId(),
          at: template?.at ?? new Date().toISOString(),
          data: {
            k: "workoutTemplate",
            name: title,
            exercises: readExercises(drafts),
            ...(rule ? { time, reminder: rule } : {}),
          },
        },
      ],
    });
    toast(t("health.saved"));
  };

  return (
    <HealthDialog
      title={t(template ? "health.editTemplate" : "health.addTemplate")}
      value={[name, drafts, reminder, time]}
      onClose={onClose}
      onSubmit={submit}
      aside={
        template ? (
          <DeleteButton
            health={health}
            ids={[template.id]}
            name={template.data.name}
            onDeleted={onClose}
          />
        ) : undefined
      }
    >
      <div className="editor-field">
        <label className="fld-label" htmlFor="workout-template-name">
          {t("health.name")}
        </label>
        <input
          id="workout-template-name"
          className="text-in"
          maxLength={60}
          placeholder={t("ex.nameHint")}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <ExercisesEditor drafts={drafts} onChange={setDrafts} />
      <Estimate exercises={liveExercises(drafts)} kg={weightFor(health.records, today)} />
      <ReminderFields
        value={reminder}
        onChange={setReminder}
        times={[{ id: "workout", label: t("hr.time"), time }]}
        onTime={(_, next) => setTime(next)}
        note={t("hr.noteWorkout")}
      />
    </HealthDialog>
  );
}

/** A workout's own name, or what it was made of. */
function titleOf({ data }: RecordOf<"session">): string {
  const [first] = data.exercises;

  return (
    data.name ||
    (first && (first.name ?? (activityOf(first.activity) ? t(`act.${first.activity}`) : ""))) ||
    t("ex.log")
  );
}

/** Exercise: today's estimated burn, workout templates and the month's log. */
export const Exercise = forwardRef<ExerciseHandle, { health: HealthState; month: string }>(
  function Exercise({ health, month }, ref) {
    const t = useT();
    const { records } = health;
    const today = health.today!;
    const [open, setOpen] = useState<Open>(null);
    const close = () => setOpen(null);
    useImperativeHandle(ref, () => ({ openAdd: () => setOpen({ kind: "session" }) }));

    const kg = weightFor(records, today);
    const sessions = recordsOf(records, "session");
    const templates = recordsOf(records, "workoutTemplate");
    const todays = sessions.filter((r) => r.day === today);
    const burned = todays.reduce((sum, r) => sum + (r.data.kcal ?? 0), 0);
    const minutes = todays.reduce((sum, r) => sum + minutesOf(r.data.exercises), 0);
    const byDay = new Map<string, RecordOf<"session">[]>();
    for (const row of sessions.filter((r) => r.day!.startsWith(month)).reverse())
      byDay.set(row.day!, [...(byDay.get(row.day!) ?? []), row]);
    const days = [...byDay].sort(([a], [b]) => b.localeCompare(a));

    /** One tap logs the template as it is; the entry can be opened to change the numbers. */
    const logTemplate = async ({ id, data }: RecordOf<"workoutTemplate">) => {
      try {
        const kcal = burnOf(data.exercises, kg);
        await health.change({
          save: [
            {
              id: clientObjectId(),
              day: today,
              at: new Date().toISOString(),
              data: {
                k: "session",
                name: data.name,
                exercises: data.exercises,
                templateId: id,
                ...(kcal === undefined ? {} : { kcal }),
              },
            },
          ],
        });
        toast(t("health.logged"));
      } catch (err) {
        toast(err instanceof Error ? err.message : t("health.saveFailed"));
      }
    };

    useSearchReveal(SEARCH_KINDS, ({ id }) => {
      if (!sessions.some((r) => r.id === id) && !templates.some((r) => r.id === id)) return false;
      focusSearchRecord(id);

      return true;
    });

    return (
      <div className="view health-view">
        <section className="health-day" data-tour="tour-exercise-day">
          <p className="health-figure">
            <strong>{kg || burned ? figure(burned) : "—"}</strong>
            <span>{t("ex.burnedToday")}</span>
          </p>
          {kg ? null : (
            <p className="dm-lead">
              {t("ex.noWeight")}{" "}
              <button
                type="button"
                className="link-btn"
                onClick={() => setOpen({ kind: "weight" })}
              >
                {t("body.addWeight")}
              </button>
            </p>
          )}
          <dl className="health-facts">
            <div>
              <dt>{t("ex.minutesLabel")}</dt>
              <dd>{figure(minutes)}</dd>
            </div>
            <div>
              <dt>{t("ex.sessions")}</dt>
              <dd>{figure(todays.length)}</dd>
            </div>
            {kg ? (
              <div>
                <dt>{t("body.weight")}</dt>
                <dd>{t("body.kg", { n: figure(kg, 1) })}</dd>
              </div>
            ) : null}
          </dl>
          <p className="fld-hint">{t("ex.burnNote")}</p>
        </section>

        <section className="panel" data-tour="tour-exercise-templates">
          <div className="panel-head">
            <h2>{t("health.templates")}</h2>
            <button
              type="button"
              className="link-btn"
              onClick={() => setOpen({ kind: "template" })}
            >
              <Icon name="plus" size={15} /> {t("health.addTemplate")}
            </button>
          </div>
          {templates.length ? (
            <ul className="health-rows">
              {templates.map((template) => (
                <li key={template.id} className="health-template" data-search-id={template.id}>
                  <button
                    type="button"
                    className="health-row"
                    onClick={() => setOpen({ kind: "template", template })}
                  >
                    <span className="health-row-name">
                      {template.data.name}
                      {template.data.exercises.map((e, i) => (
                        <small key={i}>{exerciseLine(e)}</small>
                      ))}
                      {template.data.reminder?.enabled && template.data.time ? (
                        <small>
                          <Icon name="bell" size={13} /> {fmtTime(template.data.time)}
                        </small>
                      ) : null}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="ghost-btn"
                    aria-label={t("health.logNamed", { name: template.data.name })}
                    disabled={health.isSaving}
                    onClick={() => void logTemplate(template)}
                  >
                    {t("health.log")}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title={t("ex.noTemplates")} sub={t("ex.noTemplatesHint")} />
          )}
        </section>

        <section className="panel" data-tour="tour-exercise-log">
          <div className="panel-head">
            <h2>{t("ex.history")}</h2>
          </div>
          {days.length ? (
            days.map(([day, rows]) => (
              <div key={day} className="health-log-day">
                <h3>{day === today ? t("state.today") : dayLabel(day)}</h3>
                <ul className="health-rows">
                  {rows.map((session) => (
                    <li key={session.id} data-search-id={session.id}>
                      <button
                        type="button"
                        className="health-row"
                        onClick={() => setOpen({ kind: "session", session })}
                      >
                        <span className="health-row-name">
                          {titleOf(session)}
                          {session.data.exercises.map((e, i) => (
                            <small key={i}>{exerciseLine(e)}</small>
                          ))}
                        </span>
                        {session.data.kcal === undefined ? null : (
                          <span className="health-row-value">
                            {t("health.kcal", { n: figure(session.data.kcal) })}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          ) : (
            <EmptyState title={t("ex.none")} />
          )}
        </section>

        <p className="health-disclaimer">
          {t("health.note")} {t("health.stopNote")}
        </p>

        {open?.kind === "session" ? (
          <SessionDialog health={health} session={open.session} onClose={close} />
        ) : open?.kind === "template" ? (
          <TemplateDialog health={health} template={open.template} onClose={close} />
        ) : open?.kind === "weight" ? (
          <WeightDialog
            health={health}
            day={today}
            dayLabel={dayLabel(today, true)}
            onClose={close}
          />
        ) : null}
      </div>
    );
  },
);
