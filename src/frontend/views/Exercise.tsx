import { errorText } from "@/frontend/lib/error-text";
import { DatePicker } from "@/frontend/components/DateTimePicker";
import { MoMBars, TipLine } from "@/frontend/charts";
import { WeightDialog } from "@/frontend/components/health/Body";
import {
  asText,
  DeleteButton,
  HealthDialog,
  needNumber,
  NumberField,
  parseNumber,
  readNumber,
} from "@/frontend/components/health/HealthDialog";
import {
  reminderDraft,
  ReminderFields,
  reminderRule,
} from "@/frontend/components/health/ReminderFields";
import { DayStepper, WeekLog } from "@/frontend/components/health/WeekLog";
import { OptionPicker } from "@/frontend/components/OptionPicker";
import { EmptyState, Icon, IconButton, Segmented } from "@/frontend/components/ui";
import { exerciseFigures, exerciseName, kmTotal, speedText } from "@/frontend/lib/exercise-text";
import { dayLabel, fmtNumber, fmtTime } from "@/frontend/lib/data";
import { openConfirm, toast } from "@/frontend/lib/feedback";
import type { HealthState } from "@/frontend/lib/hooks/useHealth";
import { useT } from "@/frontend/lib/hooks/useT";
import type { SearchKind } from "@/frontend/lib/search/model";
import { focusSearchRecord, useSearchReveal } from "@/frontend/lib/search/reveal";
import { clientObjectId } from "@/frontend/lib/sync/object-id";
import {
  ACTIVITIES,
  activityOf,
  burnOf,
  byDay,
  kmhOf,
  kmOf,
  MAX_INCLINE,
  minutesForSets,
  minutesOf,
  paceOf,
  recordsOf,
  RETIRED_ACTIVITIES,
  sessionBurn,
  speedRules,
  weightFor,
  type ActivityId,
  type Exercise as ExerciseEntry,
  type ExerciseGroup,
  type RecordOf,
} from "@/lib/health";
import type { DailyRoutine } from "@/lib/daily";
import { t } from "@/lib/i18n";
import { shiftIso } from "@/lib/schedule";
import { sessionFrom } from "@/lib/workout-link";
import { forwardRef, useId, useImperativeHandle, useMemo, useState, type ReactNode } from "react";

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
  /** Speed is typed as a pace, in `min` and `sec`, instead of km/h. */
  pace: boolean;
  kmh: string;
  min: string;
  sec: string;
  incline: string;
};

/** A speed as the text of its boxes, in both units. */
function speedBoxes(activity: ActivityId, kmh: number | undefined) {
  if (!kmh) return { kmh: "", min: "", sec: "" };
  const { min, sec } = paceOf(kmh, speedRules(activity)?.per);

  return { kmh: asText(kmh), min: String(min), sec: String(sec) };
}

/** An exercise as form text, or a blank one. `pace` is the speed unit a blank one starts in. */
const exerciseDraft = (exercise?: ExerciseEntry, pace = false): ExerciseDraft => ({
  key: clientObjectId(),
  activity: exercise?.activity ?? "weights",
  name: exercise?.name ?? "",
  sets: asText(exercise?.sets),
  reps: asText(exercise?.reps),
  kg: asText(exercise?.kg),
  minutes: asText(exercise?.minutes),
  timed: !!exercise,
  pace: exercise ? !!exercise.pace : pace,
  ...speedBoxes(exercise?.activity ?? "weights", exercise?.kmh),
  incline: asText(exercise?.incline),
});

/** An unknown id comes from a newer version of the app; show it with strength work. */
const groupOf = (id: ActivityId): ExerciseGroup => activityOf(id)?.group ?? "strength";

/** The typed speed in km/h: undefined when left blank, NaN when it cannot be read. */
function speedOf({ activity, pace, kmh, min, sec }: ExerciseDraft): number | undefined {
  const rules = speedRules(activity);
  if (!rules) return undefined;
  if (rules.units && !pace) return kmh.trim() ? parseNumber(kmh) : undefined;
  if (!min.trim() && !sec.trim()) return undefined;
  const seconds = sec.trim() ? parseNumber(sec) : 0;

  return seconds < 60 ? kmhOf(min.trim() ? parseNumber(min) : 0, seconds, rules.per) : NaN;
}

/** Speed and incline of an exercise to save, or an error saying what is wrong with them. */
function readSpeed(draft: ExerciseDraft): Pick<ExerciseEntry, "kmh" | "incline" | "pace"> {
  const rules = speedRules(draft.activity);
  if (!rules) return {};
  const kmh = speedOf(draft);
  const incline = rules.hill
    ? readNumber(t("ex.incline"), draft.incline, 0, MAX_INCLINE)
    : undefined;
  if (kmh === undefined) {
    if (incline) throw new Error(t("ex.inclineNeedsSpeed"));

    return {};
  }
  const pace = draft.pace || !rules.units;
  const [slow, fast] = rules.range;
  /* A hundredth of slack, because a pace at the limit is not a round speed. */
  if (!(kmh >= slow - 0.01 && kmh <= fast + 0.01)) {
    const [min, max] = (pace ? [fast, slow] : [slow, fast]).map((n) =>
      speedText({ activity: draft.activity, kmh: n, ...(pace ? { pace: true } : {}) }),
    );
    throw new Error(t("ex.speedRange", { min: min!, max: max! }));
  }

  return { kmh, ...(pace ? { pace: true } : {}), ...(incline ? { incline } : {}) };
}

/** Exercises as typed so far, for the live estimate. */
const liveExercises = (drafts: ExerciseDraft[]): ExerciseEntry[] =>
  drafts.map((draft) => ({
    activity: draft.activity,
    minutes: parseNumber(draft.minutes) || 0,
    kmh: speedOf(draft) || undefined,
    incline: parseNumber(draft.incline) || undefined,
  }));

/** One exercise to save, or an error naming the box that is wrong. */
function readExercise(draft: ExerciseDraft): ExerciseEntry {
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
    ...readSpeed(draft),
  };
}

/** Exercises to save. A mistake opens the exercise it is in and says which one that is. */
function readExercises(drafts: ExerciseDraft[], onWrong: (key: string) => void): ExerciseEntry[] {
  if (!drafts.length) throw new Error(t("ex.need"));

  return drafts.map((draft) => {
    try {
      return readExercise(draft);
    } catch (err) {
      onWrong(draft.key);
      const message = errorText(err, t("health.saveFailed"));
      throw new Error(
        drafts.length > 1 ? t("ex.wrong", { name: exerciseName(draft), message }) : message,
        { cause: err },
      );
    }
  });
}

/** Exercises of a saved workout or template, each with its figures at the end of the line. */
function ExerciseLines({ exercises }: { exercises: ExerciseEntry[] }) {
  return exercises.map((e, i) => (
    <span key={i} className="ex-line">
      <span>{exerciseName(e)}</span>
      <span className="ex-figures">
        {exerciseFigures(e).map((figure) => (
          <span key={figure}>{figure}</span>
        ))}
      </span>
    </span>
  ));
}

/** "5 exercises · 26 min", and the distance when there is one. */
const totalText = (exercises: ExerciseEntry[]) =>
  [
    t("ex.count", { n: exercises.length }),
    t("health.minutes", { n: asText(minutesOf(exercises)) }),
    kmTotal(exercises),
  ]
    .filter(Boolean)
    .join(" · ");

/** Speed as km/h or as a pace, with the other one under it, then the incline. */
function SpeedFields({
  draft,
  onEdit,
}: {
  draft: ExerciseDraft;
  onEdit: (patch: Partial<ExerciseDraft>) => void;
}) {
  const t = useT();
  const id = useId();
  const rules = speedRules(draft.activity);
  if (!rules) return null;
  const pace = draft.pace || !rules.units;
  const kmh = speedOf(draft);
  const label = t(rules.units ? "ex.speed" : "ex.pace");

  return (
    <div className="editor-field">
      <div className="ex-speed-head">
        <label className="fld-label" htmlFor={id}>
          {`${label} · ${t("state.optional")}`}
        </label>
        {rules.units ? (
          <Segmented
            label={t("ex.speedUnit")}
            value={pace ? "pace" : "kmh"}
            onChange={(next) =>
              onEdit({
                pace: next === "pace",
                ...(kmh ? speedBoxes(draft.activity, kmh) : {}),
              })
            }
            options={[
              { v: "kmh", label: t("ex.kmh") },
              { v: "pace", label: t("ex.per.1000") },
            ]}
          />
        ) : null}
      </div>
      {pace ? (
        <div className="ex-pace">
          <input
            id={id}
            className="text-in"
            inputMode="numeric"
            autoComplete="off"
            maxLength={2}
            aria-label={t("ex.paceMin")}
            value={draft.min}
            onChange={(event) => onEdit({ min: event.target.value })}
          />
          <span>{t("ex.min")}</span>
          <input
            className="text-in"
            inputMode="numeric"
            autoComplete="off"
            maxLength={2}
            aria-label={t("ex.paceSec")}
            value={draft.sec}
            onChange={(event) => onEdit({ sec: event.target.value })}
          />
          <span>{t("ex.sec")}</span>
        </div>
      ) : (
        <input
          id={id}
          className="text-in"
          inputMode="decimal"
          autoComplete="off"
          maxLength={6}
          value={draft.kmh}
          onChange={(event) => onEdit({ kmh: event.target.value })}
        />
      )}
      <p className="fld-hint">
        {!kmh
          ? rules.units
            ? t("ex.speedHint")
            : `${t(`ex.per.${rules.per}`)}. ${t("ex.speedHint")}`
          : rules.units
            ? speedText({ activity: draft.activity, kmh, ...(pace ? {} : { pace: true }) })
            : t(`ex.per.${rules.per}`)}
      </p>
    </div>
  );
}

/** The exercises of the workout and template forms: one line each, and one open at a time. */
function ExercisesEditor({
  drafts,
  onChange,
  open,
  onOpen,
}: {
  drafts: ExerciseDraft[];
  onChange: (drafts: ExerciseDraft[]) => void;
  /** Key of the open exercise. */
  open: string | null;
  onOpen: (key: string | null) => void;
}) {
  const t = useT();
  const uid = useId();

  /** Change one exercise, suggesting minutes from its sets until they are typed. */
  const edit = (key: string, patch: Partial<ExerciseDraft>) =>
    onChange(
      drafts.map((row) => {
        if (row.key !== key) return row;
        const next = { ...row, ...patch };
        const sets = Math.round(parseNumber(next.sets));
        if (patch.sets !== undefined && !next.timed)
          next.minutes = sets > 0 && sets <= 100 ? String(minutesForSets(sets)) : "";
        /* A running pace means nothing in a pool, so another kind of moving starts blank. */
        if (speedRules(next.activity)?.kind !== speedRules(row.activity)?.kind)
          Object.assign(next, { kmh: "", min: "", sec: "", incline: "" });

        return next;
      }),
    );
  /** Add a blank exercise and open it, in the speed unit last used here. */
  const add = () => {
    const draft = exerciseDraft(undefined, drafts.at(-1)?.pace);
    onChange([...drafts, draft]);
    onOpen(draft.key);
  };

  return (
    <div className="ex-editor">
      <h4 className="editor-section-title">{t("ex.list")}</h4>
      {drafts.map((draft) => {
        const group = groupOf(draft.activity);
        const rules = speedRules(draft.activity);
        const id = `${uid}-${draft.key}`;
        const isOpen = open === draft.key;
        const [live] = liveExercises([draft]);
        const summary = exerciseFigures(
          {
            ...live!,
            ...(draft.pace ? { pace: true } : {}),
            sets: parseNumber(draft.sets) || undefined,
            reps: parseNumber(draft.reps) || undefined,
            kg: group === "strength" ? parseNumber(draft.kg) || undefined : undefined,
          },
          true,
        );
        const minutes = (
          <NumberField
            label={t("ex.minutes")}
            value={draft.minutes}
            onChange={(next) => edit(draft.key, { minutes: next, timed: true })}
          />
        );

        return (
          <details key={draft.key} className="health-exercise" open={isOpen}>
            <summary
              onClick={(event) => {
                event.preventDefault();
                onOpen(isOpen ? null : draft.key);
              }}
            >
              <span>
                {exerciseName(draft)}
                {isOpen || !summary.length ? null : <small>{summary.join(" · ")}</small>}
              </span>
              <Icon name="chevD" size={16} />
            </summary>
            <div className="ex-fields">
              <div className="editor-field">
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
                  options={ACTIVITIES.filter(
                    ([value, of]) =>
                      of === group &&
                      (value === draft.activity || !RETIRED_ACTIVITIES.includes(value)),
                  ).map(([value]) => ({ id: value, label: t(`act.${value}`) }))}
                />
              </div>
              <div className="editor-field">
                <label className="fld-label" htmlFor={id}>
                  {`${t("ex.ownName")} · ${t("state.optional")}`}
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
              {group === "aerobic" ? (
                <>
                  <SpeedFields draft={draft} onEdit={(patch) => edit(draft.key, patch)} />
                  <div className="health-pair">
                    {rules?.hill ? (
                      <NumberField
                        label={t("ex.incline")}
                        value={draft.incline}
                        onChange={(incline) => edit(draft.key, { incline })}
                      />
                    ) : null}
                    {minutes}
                  </div>
                </>
              ) : (
                <div className="health-pair ex-numbers">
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
                  {group === "strength" ? (
                    <NumberField
                      label={t("ex.kg")}
                      value={draft.kg}
                      onChange={(kg) => edit(draft.key, { kg })}
                    />
                  ) : null}
                  {minutes}
                </div>
              )}
              {drafts.length > 1 ? (
                <IconButton
                  icon="trash"
                  label={t("ex.removeNamed", { name: exerciseName(draft) })}
                  className="link-btn"
                  onClick={() => onChange(drafts.filter((row) => row.key !== draft.key))}
                />
              ) : null}
            </div>
          </details>
        );
      })}
      {drafts.length < MAX_EXERCISES ? (
        <button type="button" className="link-btn" onClick={add}>
          <Icon name="plus" size={15} /> {t("ex.add")}
        </button>
      ) : null}
    </div>
  );
}

/** Drafts and which one is open. A lone exercise starts open, a longer list starts folded. */
function useExercises(saved?: ExerciseEntry[]) {
  const [drafts, setDrafts] = useState(() =>
    saved ? saved.map((e) => exerciseDraft(e)) : [exerciseDraft()],
  );
  const [open, setOpen] = useState(drafts.length === 1 ? drafts[0]!.key : null);

  return { drafts, setDrafts, open, setOpen };
}

/** Total minutes, distance and estimated burn, or a prompt for the weight the estimate needs. */
function Estimate({ exercises, kg }: { exercises: ExerciseEntry[]; kg?: number }) {
  const t = useT();
  const kcal = burnOf(exercises, kg);
  const parts: ReactNode[] = [
    t("health.minutes", { n: asText(minutesOf(exercises)) }),
    kmTotal(exercises),
    kcal === undefined ? t("ex.noWeight") : t("ex.aboutKcal", { kcal: fmtNumber(kcal) }),
  ];

  return (
    <p className="health-total" role="status">
      {parts.filter(Boolean).join(" · ")}
    </p>
  );
}

/** Log or edit a workout. The weight is stored, so a later one never rewrites a past day. */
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
  const { drafts, setDrafts, open, setOpen } = useExercises(session?.data.exercises);
  const kg = weightFor(health.records, day);

  /** Check the form and save it with that day's weight. */
  const submit = async () => {
    if (day > today) throw new Error(t("ex.dateFuture"));
    const exercises = readExercises(drafts, setOpen);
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
            ...(kg ? { kg } : {}),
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
            {`${t("health.name")} · ${t("state.optional")}`}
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
      <ExercisesEditor drafts={drafts} onChange={setDrafts} open={open} onOpen={setOpen} />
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
  const { drafts, setDrafts, open, setOpen } = useExercises(template?.data.exercises);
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
            exercises: readExercises(drafts, setOpen),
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
      <ExercisesEditor drafts={drafts} onChange={setDrafts} open={open} onOpen={setOpen} />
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
const titleOf = ({ data }: RecordOf<"session">): string =>
  data.name || (data.exercises[0] ? exerciseName(data.exercises[0]) : t("ex.log"));

/** Exercise: today's estimated burn, workout templates and the log, 7 days at a time. */
export const Exercise = forwardRef<
  ExerciseHandle,
  { health: HealthState; routines: DailyRoutine[] }
>(function Exercise({ health, routines }, ref) {
  const t = useT();
  const { records } = health;
  const today = health.today!;
  const [tab, setTab] = useState<"log" | "templates">("log");
  const [open, setOpen] = useState<Open>(null);
  /* Last of the 7 days listed. Null follows today. */
  const [pickedEnd, setEnd] = useState<string | null>(null);
  const end = pickedEnd ?? today;
  const close = () => setOpen(null);
  useImperativeHandle(ref, () => ({ openAdd: () => setOpen({ kind: "session" }) }));

  const kg = weightFor(records, today);
  const templates = recordsOf(records, "workoutTemplate");
  const sessions = useMemo(() => recordsOf(records, "session"), [records]);
  const sessionsByDay = useMemo(() => byDay(sessions), [sessions]);
  /** Calories, minutes and number of workouts in one day. */
  const totals = (day: string) => {
    const rows = sessionsByDay.get(day) ?? [];

    return {
      count: rows.length,
      burned: rows.reduce((sum, r) => sum + (burnFor(r) ?? 0), 0),
      minutes: rows.reduce((sum, r) => sum + minutesOf(r.data.exercises), 0),
      km: rows.reduce((sum, r) => sum + r.data.exercises.reduce((n, e) => n + kmOf(e), 0), 0),
    };
  };
  /** Burn of a workout, at the nearest weight when it was logged without one. */
  const burnFor = (r: RecordOf<"session">) => sessionBurn(r.data, weightFor(records, r.day!));
  const { count, burned, minutes, km } = totals(today);
  const week = Array.from({ length: 7 }, (_, i) => shiftIso(today, i - 6)).map((day) => ({
    day,
    ...totals(day),
  }));
  /** "2 workouts · 75 min · 320 kcal"; no calories when there was no weight to work them out. */
  const dayText = (day: ReturnType<typeof totals>) =>
    [
      t("ex.workouts", { n: day.count }),
      t("health.minutes", { n: asText(day.minutes) }),
      day.burned ? t("health.kcal", { n: fmtNumber(day.burned) }) : "",
    ]
      .filter(Boolean)
      .join(" · ");
  /** Titles of the Daily routines a template stands for. */
  const linkedTo = (id: string) =>
    routines.filter((r) => !r.archivedOn && r.workout?.templateId === id).map((r) => r.title);

  /** Ask, then log the template as it is; the entry can be opened to change the numbers. */
  const logTemplate = (template: RecordOf<"workoutTemplate">) => {
    const again = sessionsByDay.get(today)?.some((r) => r.data.templateId === template.id);
    openConfirm({
      title: t("mt.logTitle", { name: template.data.name }),
      message: [
        t("ex.logBody", { total: totalText(template.data.exercises) }),
        again ? t("ex.logAgain") : "",
      ]
        .filter(Boolean)
        .join(" "),
      confirmLabel: t("health.log"),
      pendingLabel: t("state.saving"),
      arm: false,
      danger: false,
      onConfirm: async () => {
        const log = { id: clientObjectId(), at: new Date().toISOString(), day: today };
        await health.change({ save: [sessionFrom(template, records, log)] });
        toast(t("health.logged"));
      },
    });
  };

  useSearchReveal(SEARCH_KINDS, ({ id }) => {
    const isTemplate = templates.some((r) => r.id === id);
    const session = sessions.find((r) => r.id === id);
    if (!isTemplate && !session) return false;
    if (session) setEnd(session.day!);
    setTab(isTemplate ? "templates" : "log");
    focusSearchRecord(id);

    return true;
  });

  return (
    <div className="view health-view">
      <div className="daily-top">
        <div data-tour="tour-exercise-tabs">
          <Segmented
            label={t("health.view")}
            options={[
              { v: "log", label: t("ex.history") },
              { v: "templates", label: t("health.templates") },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>
      </div>

      {tab === "log" ? (
        <>
          <section className="health-day" data-tour="tour-exercise-day">
            <p className="health-figure">
              <strong>{kg || burned ? fmtNumber(burned) : "—"}</strong>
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
                <dd>{fmtNumber(minutes)}</dd>
              </div>
              <div>
                <dt>{t("ex.sessions")}</dt>
                <dd>{count}</dd>
              </div>
              {km ? (
                <div>
                  <dt>{t("ex.distance")}</dt>
                  <dd>{t("ex.km", { n: fmtNumber(km) })}</dd>
                </div>
              ) : null}
              {kg ? (
                <div>
                  <dt>{t("body.weight")}</dt>
                  <dd>{t("body.kg", { n: fmtNumber(kg) })}</dd>
                </div>
              ) : null}
            </dl>
            <p className="fld-hint">{t("ex.burnNote")}</p>
          </section>

          <div className="journal-columns">
            {kg && week.some((d) => d.count) ? (
              <div className="health-aside">
                <section className="panel">
                  <div className="panel-head">
                    <h2>{t("health.week")}</h2>
                  </div>
                  <MoMBars
                    months={week.map((d) => ({
                      key: d.day,
                      label: dayLabel(d.day),
                      spent: d.burned,
                    }))}
                    accent="var(--accent)"
                    activeKey={today}
                    tip={(key) => {
                      const d = week.find((row) => row.day === key)!;

                      return (
                        <>
                          <TipLine
                            name={t("meals.burned")}
                            value={t("health.kcal", { n: fmtNumber(d.burned) })}
                          />
                          <TipLine
                            name={t("ex.minutesLabel")}
                            value={t("health.minutes", { n: fmtNumber(d.minutes) })}
                          />
                        </>
                      );
                    }}
                    label={week
                      .map(
                        (d) =>
                          `${dayLabel(d.day)} ${t("health.minutes", { n: fmtNumber(d.minutes) })} · ${t("ex.aboutKcal", { kcal: fmtNumber(d.burned) })}`,
                      )
                      .join(t("common.listSeparator"))}
                  />
                </section>
              </div>
            ) : null}

            <section className="panel" data-tour="tour-exercise-log">
              <div className="panel-head">
                <h2>{t("ex.history")}</h2>
              </div>
              {sessions.length ? (
                <>
                  <DayStepper
                    day={end}
                    today={today}
                    step={7}
                    oldest={[...sessionsByDay.keys()].sort()[0]}
                    onChange={setEnd}
                  />
                  <WeekLog
                    byDay={sessionsByDay}
                    end={end}
                    today={today}
                    summary={(_, day) => dayText(totals(day))}
                  >
                    {(rows) =>
                      [...rows].reverse().map((session) => (
                        <li data-animate="fade-up" key={session.id} data-search-id={session.id}>
                          <button
                            type="button"
                            className="health-row ex-row"
                            onClick={() => setOpen({ kind: "session", session })}
                          >
                            <span className="ex-head">
                              <span className="health-row-name">{titleOf(session)}</span>
                              {burnFor(session) === undefined ? null : (
                                <span className="health-row-value">
                                  {t("health.kcal", { n: fmtNumber(burnFor(session)!) })}
                                </span>
                              )}
                            </span>
                            <small>{totalText(session.data.exercises)}</small>
                            <ExerciseLines exercises={session.data.exercises} />
                          </button>
                        </li>
                      ))
                    }
                  </WeekLog>
                </>
              ) : (
                <EmptyState title={t("ex.none")} />
              )}
            </section>
          </div>
        </>
      ) : (
        <div className="journal-columns">
          <section className="panel">
            <div className="panel-head">
              <h2>{t("health.templates")}</h2>
              <IconButton
                icon="plus"
                label={t("health.addTemplate")}
                className="link-btn"
                onClick={() => setOpen({ kind: "template" })}
              />
            </div>
            {templates.length ? (
              <ul className="health-rows">
                {templates.map((template) => (
                  <li
                    data-animate="fade-up"
                    key={template.id}
                    className="ex-template"
                    data-search-id={template.id}
                  >
                    <button
                      type="button"
                      className="health-row ex-row"
                      onClick={() => setOpen({ kind: "template", template })}
                    >
                      <span className="health-row-name">{template.data.name}</span>
                      <small>
                        {totalText(template.data.exercises)}
                        {template.data.reminder?.enabled && template.data.time ? (
                          <>
                            {" · "}
                            <Icon name="bell" size={13} /> {fmtTime(template.data.time)}
                          </>
                        ) : null}
                      </small>
                      {linkedTo(template.id).length ? (
                        <small>
                          {t("link.linkedTo", {
                            list: linkedTo(template.id).join(t("common.listSeparator")),
                          })}
                        </small>
                      ) : null}
                      <ExerciseLines exercises={template.data.exercises} />
                    </button>
                    <button
                      type="button"
                      className="ghost-btn"
                      aria-label={t("health.logNamed", { name: template.data.name })}
                      disabled={health.isSaving}
                      onClick={() => logTemplate(template)}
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
        </div>
      )}

      <p className="health-disclaimer">
        {t("health.note")} {t("health.stopNote")}
      </p>

      {open?.kind === "session" ? (
        <SessionDialog health={health} session={open.session} onClose={close} />
      ) : open?.kind === "template" ? (
        <TemplateDialog health={health} template={open.template} onClose={close} />
      ) : open?.kind === "weight" ? (
        <WeightDialog health={health} day={today} onClose={close} />
      ) : null}
    </div>
  );
});
