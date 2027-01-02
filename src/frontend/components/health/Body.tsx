import { DatePicker } from "@/frontend/components/DateTimePicker";
import { OptionPicker } from "@/frontend/components/OptionPicker";
import { Icon, Segmented } from "@/frontend/components/ui";
import { AreaTrend, TipLine } from "@/frontend/charts";
import { dayLabel, fmtNumber } from "@/frontend/lib/data";
import { toast } from "@/frontend/lib/feedback";
import type { HealthState } from "@/frontend/lib/hooks/useHealth";
import { useT } from "@/frontend/lib/hooks/useT";
import { clientObjectId } from "@/frontend/lib/sync/object-id";
import {
  bmiBand,
  bmiOf,
  canBeLow,
  canLose,
  FAT_RANGE,
  gymFigures,
  latestFor,
  NUTRIENTS,
  recordsOf,
  targetsFor,
  waistBand,
  weightFor,
  type Activity,
  type BodyLevel,
  type BodyLevels,
  type Goal,
  type HealthProfile,
  type HealthRecord,
  type Measures,
  type NutrientKey,
  type RecordOf,
  type Sex,
  type TargetKey,
} from "@/lib/health";
import { rangeDays } from "@/lib/progress";
import { useState } from "react";
import {
  asText,
  DeleteButton,
  HealthDialog,
  needNumber,
  NumberField,
  parseNumber,
  readNumber,
} from "./HealthDialog";
import { RangeHead, useRange } from "./RangeChart";

const ACTIVITY_LEVELS = ["low", "light", "moderate", "high"] as const;
const TARGETS: readonly TargetKey[] = ["kcal", "water", ...NUTRIENTS.map(({ key }) => key)];
const UNIT_OF = new Map<TargetKey, string>([
  ["water", "ml"],
  ...NUTRIENTS.map(({ key, unit }) => [key, unit] as const),
]);
const MIN_KG = 25;
const MAX_KG = 350;

/** The body profile in use. Two devices can each make one offline; the newest wins. */
export const profileOf = (records: HealthRecord[]) => recordsOf(records, "profile").at(-1);

/** What is kept once a day. */
type DailyKind = "weight" | "measure";

/** The records of one kind saved for a day; two devices can each make one offline. */
const savedOn = <K extends DailyKind>(records: HealthRecord[], kind: K, day: string) =>
  recordsOf(records, kind).filter((r) => r.day === day);

/** One weight or set of measurements per day: replace what that day already has. */
function dayChange(
  records: HealthRecord[],
  day: string,
  data: Extract<HealthRecord["data"], { k: DailyKind }>,
) {
  const [first, ...rest] = savedOn(records, data.k, day);
  const save: HealthRecord = {
    id: first?.id ?? clientObjectId(),
    day,
    at: new Date().toISOString(),
    data,
  };

  return { save, remove: rest.map((r) => r.id) };
}

/** Log a weight for a day, or with `editing` correct the one that day already has. */
export function WeightDialog({
  health,
  day,
  editing = false,
  onClose,
}: {
  health: HealthState;
  day: string;
  editing?: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const [kg, setKg] = useState(() => asText(weightFor(health.records, day)));
  const [date, setDate] = useState(day);
  const mine = editing ? savedOn(health.records, "weight", day) : [];
  const taken = date !== day ? savedOn(health.records, "weight", date)[0] : undefined;

  return (
    <HealthDialog
      title={editing ? t("body.editWeight") : t("body.updateWeight")}
      value={[kg, date]}
      onClose={onClose}
      aside={
        editing ? (
          <DeleteButton
            health={health}
            ids={mine.map((r) => r.id)}
            name={t("body.weightOn", { day: dayLabel(day, true) })}
            onDeleted={onClose}
          />
        ) : undefined
      }
      onSubmit={async () => {
        if (date > health.today!) throw new Error(t("body.futureDate"));
        const { save, remove } = dayChange(health.records, date, {
          k: "weight",
          kg: needNumber(t("body.weight"), kg, MIN_KG, MAX_KG),
        });
        /* A weight moved to another day leaves nothing behind on the old one. */
        const left = date === day ? [] : mine.map((r) => r.id);
        await health.change({ save: [save], remove: [...remove, ...left] });
        toast(t("health.saved"));
      }}
    >
      <NumberField label={t("body.weightKg")} value={kg} onChange={setKg} />
      <div className="editor-field">
        <span className="fld-label">{t("date.label")}</span>
        <DatePicker value={date} onChange={setDate} />
      </div>
      {taken ? (
        <p className="fld-hint">
          {t("body.replaces", {
            day: dayLabel(date, true),
            weight: t("body.kg", { n: fmtNumber(taken.data.kg) }),
          })}
        </p>
      ) : null}
    </HealthDialog>
  );
}

/** Tape limits in cm: wide enough for anyone, tight enough to catch inches. */
const TAPE = { waist: [40, 200], neck: [20, 70], hip: [50, 200] } as const;

/** Log body measurements for a day, or with `editing` correct the ones that day already has. */
function MeasureDialog({
  health,
  profile,
  day,
  editing = false,
  onClose,
}: {
  health: HealthState;
  profile: HealthProfile;
  day: string;
  editing?: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const last = latestFor(health.records, "measure", day);
  const [waist, setWaist] = useState(asText(last?.data.waist));
  const [neck, setNeck] = useState(asText(last?.data.neck));
  const [hip, setHip] = useState(asText(last?.data.hip));
  /* A scan is true for its own day only. Carried forward, it would hide every later tape reading. */
  const [fat, setFat] = useState(asText(last?.day === day ? last.data.fat : undefined));
  const [date, setDate] = useState(day);
  const mine = editing ? savedOn(health.records, "measure", day) : [];
  const taken = date !== day && savedOn(health.records, "measure", date).length > 0;
  const female = profile.sex === "female";

  /** Check the boxes and keep them as that day's measurements. */
  const submit = async () => {
    if (date > health.today!) throw new Error(t("body.futureDate"));
    const typed: Measures = {
      waist: readNumber(t("body.waist"), waist, ...TAPE.waist),
      neck: readNumber(t("body.neck"), neck, ...TAPE.neck),
      hip: female ? readNumber(t("body.hip"), hip, ...TAPE.hip) : undefined,
      fat: readNumber(t("body.fat"), fat, ...FAT_RANGE),
    };
    if (!typed.waist && !typed.fat) throw new Error(t("body.measureNeeded"));
    const taped = typed.waist && typed.neck && (!female || typed.hip);
    if (taped && gymFigures(profile, typed, undefined).fat === undefined)
      throw new Error(t("body.measureWrong"));

    const { save, remove } = dayChange(health.records, date, { k: "measure", ...typed });
    /* Measurements moved to another day leave nothing behind on the old one. */
    const left = date === day ? [] : mine.map((r) => r.id);
    await health.change({ save: [save], remove: [...remove, ...left] });
    toast(t("health.saved"));
  };

  return (
    <HealthDialog
      title={editing ? t("body.editMeasures") : t("body.updateMeasures")}
      value={[waist, neck, hip, fat, date]}
      onClose={onClose}
      aside={
        editing ? (
          <DeleteButton
            health={health}
            ids={mine.map((r) => r.id)}
            name={t("body.measuresOn", { day: dayLabel(day, true) })}
            onDeleted={onClose}
          />
        ) : undefined
      }
      onSubmit={submit}
    >
      <div className="health-pair">
        <NumberField label={t("body.waistCm")} value={waist} onChange={setWaist} />
        <NumberField label={t("body.neckCm")} value={neck} onChange={setNeck} />
        {female ? <NumberField label={t("body.hipCm")} value={hip} onChange={setHip} /> : null}
      </div>
      <p className="fld-hint">{t(female ? "body.tapeFemale" : "body.tapeMale")}</p>
      <NumberField label={t("body.fatScan")} value={fat} onChange={setFat} />
      <p className="fld-hint">{t("body.fatScanHint")}</p>
      <div className="editor-field">
        <span className="fld-label">{t("date.label")}</span>
        <DatePicker value={date} onChange={setDate} />
      </div>
      {taken ? (
        <p className="fld-hint">{t("body.replacesMeasures", { day: dayLabel(date, true) })}</p>
      ) : null}
    </HealthDialog>
  );
}

/** Body profile: what targets and BMI are worked out from, plus the levels templates must fit. */
export function ProfileDialog({ health, onClose }: { health: HealthState; onClose: () => void }) {
  const t = useT();
  const today = health.today!;
  const year = Number(today.slice(0, 4));
  const saved = profileOf(health.records);
  const profile = saved?.data;
  const savedKg = weightFor(health.records, today);

  const [birthYear, setBirthYear] = useState(asText(profile?.birthYear));
  const [sex, setSex] = useState<Sex>(profile?.sex ?? "female");
  const [height, setHeight] = useState(asText(profile?.heightCm));
  const [weight, setWeight] = useState(asText(savedKg));
  const [activity, setActivity] = useState<Activity>(profile?.activity ?? "light");
  const [goal, setGoal] = useState<Goal>(profile?.goal ?? "keep");
  const [expecting, setExpecting] = useState(profile?.expecting ?? false);
  const [gym, setGym] = useState(profile?.gym ?? false);
  const [levels, setLevels] = useState<BodyLevels>(profile?.levels ?? {});
  const [typed, setTyped] = useState<Partial<Record<TargetKey, string>>>(() =>
    Object.fromEntries(
      Object.entries(profile?.overrides ?? {}).map(([key, value]) => [key, asText(value)]),
    ),
  );

  const kg = parseNumber(weight);
  const cm = parseNumber(height);
  const bodyKnown = kg >= MIN_KG && kg <= MAX_KG && cm >= 100 && cm <= 250;
  const under = bodyKnown && !canLose(kg, cm);
  /* What the empty target boxes would use, updated as the form changes. Typed calories count,
     because protein, carbs, fat and the other shares of energy follow them. */
  const automatic = targetsFor(
    bodyKnown && Number(birthYear) > 1900
      ? {
          k: "profile",
          birthYear: Number(birthYear),
          sex,
          heightCm: cm,
          activity,
          goal,
          expecting,
          levels,
          overrides: parseNumber(typed.kcal ?? "") > 0 ? { kcal: parseNumber(typed.kcal!) } : {},
        }
      : undefined,
    kg,
    year,
  );

  /** Mark one nutrient, or clear the mark when it goes back to normal. */
  const setLevel = (key: NutrientKey, level: BodyLevel | "normal") =>
    setLevels((prev) => {
      const next = { ...prev };
      if (level === "normal") delete next[key];
      else next[key] = level;

      return next;
    });

  /** Check every box, then save the profile and a changed weight together. */
  const submit = async () => {
    const data: HealthProfile = {
      k: "profile",
      birthYear: needNumber(t("body.birthYear"), birthYear, year - 120, year - 18),
      sex,
      heightCm: needNumber(t("body.height"), height, 100, 250),
      activity,
      goal,
      ...(expecting ? { expecting } : {}),
      ...(gym ? { gym } : {}),
      levels,
      overrides: Object.fromEntries(
        TARGETS.flatMap((key) => {
          /* A nudge can hold a goal of up to 9999, and water may be linked to one. */
          const [min, max] = key === "water" ? [250, 9999] : [0.1, 20000];
          const value = readNumber(t(`health.n.${key}`), typed[key] ?? "", min, max);

          return value === undefined ? [] : [[key, value]];
        }),
      ),
    };
    const typedKg = needNumber(t("body.weight"), weight, MIN_KG, MAX_KG);
    const change =
      typedKg === savedKg ? null : dayChange(health.records, today, { k: "weight", kg: typedKg });
    await health.change({
      save: [
        { id: saved?.id ?? clientObjectId(), at: new Date().toISOString(), data },
        ...(change ? [change.save] : []),
      ],
      remove: [
        ...recordsOf(health.records, "profile")
          .filter((r) => r.id !== saved?.id)
          .map((r) => r.id),
        ...(change?.remove ?? []),
      ],
    });
    toast(t("health.saved"));
  };

  return (
    <HealthDialog
      title={t("body.profile")}
      value={[birthYear, sex, height, weight, activity, goal, expecting, gym, levels, typed]}
      onClose={onClose}
      onSubmit={submit}
    >
      <div className="health-pair">
        <NumberField label={t("body.birthYear")} value={birthYear} onChange={setBirthYear} />
        <div className="editor-field">
          <span className="fld-label">{t("body.sex")}</span>
          <Segmented<Sex>
            label={t("body.sex")}
            value={sex}
            onChange={setSex}
            options={[
              { v: "female", label: t("body.female") },
              { v: "male", label: t("body.male") },
            ]}
          />
        </div>
        <NumberField label={t("body.height")} value={height} onChange={setHeight} />
        <NumberField label={t("body.weightKg")} value={weight} onChange={setWeight} />
      </div>
      <div className="editor-field">
        <span className="fld-label">{t("body.activity")}</span>
        <OptionPicker
          label={t("body.activity")}
          value={activity}
          onChange={(id) => setActivity(id as Activity)}
          options={ACTIVITY_LEVELS.map((id) => ({ id, label: t(`body.activity.${id}`) }))}
        />
      </div>
      <div className="editor-field">
        <span className="fld-label">{t("body.goal")}</span>
        <Segmented<Goal>
          label={t("body.goal")}
          value={goal}
          onChange={setGoal}
          options={[
            { v: "lose", label: t("body.goal.lose") },
            { v: "keep", label: t("body.goal.keep") },
            { v: "gain", label: t("body.goal.gain") },
          ]}
        />
        {goal === "lose" && under ? <p className="fld-hint">{t("body.goalUnder")}</p> : null}
      </div>
      <label className="health-check">
        <input type="checkbox" checked={gym} onChange={(event) => setGym(event.target.checked)} />
        <span>
          {t("body.gym")} <small>{t("body.gymHint")}</small>
        </span>
      </label>
      <label className="health-check">
        <input
          type="checkbox"
          checked={expecting}
          onChange={(event) => setExpecting(event.target.checked)}
        />
        <span>{t("body.expecting")}</span>
      </label>
      {expecting ? <p className="fld-hint">{t("body.bmiExpecting")}</p> : null}

      <details className="health-more" open={Object.keys(levels).length > 0}>
        <summary>
          {t("body.levels")}
          <Icon name="chevD" size={16} />
        </summary>
        <p className="fld-hint">{t("body.levelsHint")}</p>
        <ul className="health-levels">
          {NUTRIENTS.map(({ key }) => (
            <li key={key}>
              <span>{t(`health.n.${key}`)}</span>
              <Segmented<BodyLevel | "normal">
                label={t(`health.n.${key}`)}
                value={levels[key] ?? "normal"}
                onChange={(level) => setLevel(key, level)}
                options={[
                  ...(canBeLow(key) ? [{ v: "low" as const, label: t("body.level.low") }] : []),
                  { v: "normal", label: t("body.level.normal") },
                  { v: "high", label: t("body.level.high") },
                ]}
              />
            </li>
          ))}
        </ul>
      </details>

      <details className="health-more">
        <summary>
          {t("body.targets")}
          <Icon name="chevD" size={16} />
        </summary>
        <p className="fld-hint">{t("body.targetsHint")}</p>
        <div className="health-pair">
          {TARGETS.map((key) => {
            const limit = key === "sugar" || key === "satFat" || key === "sodium";
            const label = t("food.amount", {
              name: t(`health.n.${key}`),
              unit: UNIT_OF.get(key) ?? "kcal",
            });

            return (
              <NumberField
                key={key}
                label={limit ? t("body.targetMax", { label }) : label}
                value={typed[key] ?? ""}
                placeholder={asText(limit ? automatic[key]?.upper : automatic[key]?.target)}
                onChange={(value) => setTyped((prev) => ({ ...prev, [key]: value }))}
              />
            );
          })}
        </div>
      </details>
    </HealthDialog>
  );
}

/** Every day with a saved figure, newest first, each one a button to correct it. */
function DayHistory<K extends DailyKind>({
  title,
  hint,
  rows,
  name,
  text,
  onEdit,
}: {
  title: string;
  hint: string;
  rows: RecordOf<K>[];
  /** What a row is called, such as "Weight on 1 Jan 2027". */
  name: (day: string) => string;
  /** What was saved, in words. */
  text: (data: RecordOf<K>["data"]) => string;
  onEdit: (day: string) => void;
}) {
  const t = useT();
  if (!rows.length) return null;

  return (
    <details className="health-more health-history">
      <summary>
        {title}
        <Icon name="chevD" size={16} />
      </summary>
      <p className="fld-hint">{hint}</p>
      <ul className="health-rows">
        {rows.toReversed().map((r) => (
          <li key={r.id}>
            <button
              type="button"
              className="health-row"
              aria-label={t("common.editNamed", { title: name(dayLabel(r.day!, true)) })}
              onClick={() => onEdit(r.day!)}
            >
              <span className="health-row-name">{dayLabel(r.day!, true)}</span>
              <span className="health-row-value">{text(r.data)}</span>
              <Icon name="edit" size={14} />
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Records by the day they are for, oldest first. */
const inDayOrder = <T extends HealthRecord>(rows: T[]) =>
  rows.sort((a, b) => a.day!.localeCompare(b.day!));

/** BMI, or what replaces it for someone who lifts, with weight and marked levels. */
export function BodyPanel({
  health,
  day,
  onWeight,
  onProfile,
}: {
  health: HealthState;
  day: string;
  onWeight: () => void;
  onProfile: () => void;
}) {
  const t = useT();
  const profile = profileOf(health.records)?.data;
  const kg = weightFor(health.records, day);
  /* None of these figures are meant for pregnancy, whether or not the person lifts. */
  const gym = !!profile?.gym && !profile.expecting;
  const bmi = profile && kg && !profile.expecting && !gym ? bmiOf(kg, profile.heightCm) : undefined;
  const allMeasures = inDayOrder(recordsOf(health.records, "measure"));
  const measured = gym ? latestFor(health.records, "measure", day) : undefined;
  /* Muscle is worked out with the weight of the day it was measured, not with a later one. */
  const figures =
    profile && measured
      ? gymFigures(profile, measured.data, weightFor(health.records, measured.day!))
      : undefined;
  const waist = figures?.ratio === undefined ? undefined : waistBand(figures.ratio);
  const marked = profile ? NUTRIENTS.filter(({ key }) => profile.levels[key]) : [];
  const allWeights = inDayOrder(recordsOf(health.records, "weight"));
  const today = health.today!;
  const [range, setRange] = useRange("weight", "weeks12");
  const { from, to } = rangeDays(range, today);
  const weights = allWeights.filter((r) => r.day! >= from && r.day! <= to);
  const [editDay, setEditDay] = useState<string | null>(null);
  const [measuring, setMeasuring] = useState<{ day: string; editing: boolean } | null>(null);
  /** One weight in words. */
  const weightText = (i: number) => t("body.kg", { n: fmtNumber(weights[i]!.data.kg) });

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{t("body.title")}</h2>
        <button type="button" className="link-btn" onClick={onProfile}>
          {profile ? t("body.profile") : t("body.setUp")}
        </button>
      </div>
      {profile ? (
        <>
          <dl className="health-facts">
            {bmi ? (
              <div>
                <dt>BMI</dt>
                <dd>
                  {fmtNumber(bmi)} <small>{t(`body.band.${bmiBand(bmi)}`)}</small>
                </dd>
              </div>
            ) : null}
            {figures?.ratio === undefined ? null : (
              <div>
                <dt>{t("body.ratio")}</dt>
                <dd>
                  {fmtNumber(figures.ratio)}
                  {waist ? <small> {t(`body.band.${waist}`)}</small> : null}
                </dd>
              </div>
            )}
            {figures?.fat === undefined ? null : (
              <div>
                <dt>{t("body.fat")}</dt>
                <dd>
                  {`${fmtNumber(figures.fat)}%`}
                  {figures.estimated ? <small> {t("body.estimate")}</small> : null}
                </dd>
              </div>
            )}
            {figures?.ffmi === undefined || figures.lean === undefined ? null : (
              <>
                <div>
                  <dt>{t("body.ffmi")}</dt>
                  <dd>{fmtNumber(figures.ffmi)}</dd>
                </div>
                <div>
                  <dt>{t("body.lean")}</dt>
                  <dd>{t("body.kg", { n: fmtNumber(figures.lean) })}</dd>
                </div>
              </>
            )}
            <div>
              <dt>{t("body.weight")}</dt>
              <dd>{kg ? t("body.kg", { n: fmtNumber(kg) }) : "—"}</dd>
            </div>
            {marked.length ? (
              <div>
                <dt>{t("body.levels")}</dt>
                <dd className="health-marks">
                  {marked.map(({ key }) => (
                    <span key={key}>
                      {t(`health.n.${key}`)}{" "}
                      <small>{t(`body.level.${profile.levels[key]!}`)}</small>
                    </span>
                  ))}
                </dd>
              </div>
            ) : null}
          </dl>
          <button type="button" className="link-btn" onClick={onWeight}>
            <Icon name="edit" size={15} /> {t("body.updateWeight")}
          </button>
          {gym ? (
            <button
              type="button"
              className="link-btn"
              onClick={() => setMeasuring({ day, editing: false })}
            >
              <Icon name="edit" size={15} /> {t("body.updateMeasures")}
            </button>
          ) : null}
          {figures && figures.fat === undefined ? (
            <p className="fld-hint">
              {t(profile.sex === "female" ? "body.fatNeedsFemale" : "body.fatNeedsMale")}
            </p>
          ) : null}
          {measured ? (
            <p className="fld-hint">
              {t("body.measuredOn", { day: dayLabel(measured.day!, true) })}
            </p>
          ) : null}
          <p className="fld-hint">
            {t(
              profile.expecting
                ? "body.bmiExpecting"
                : !gym
                  ? "body.bmiNote"
                  : measured
                    ? "body.gymNote"
                    : "body.gymEmpty",
            )}
          </p>
          {allWeights.length > 1 ? (
            <div className="health-chart">
              <RangeHead title={t("body.trend")} range={range} today={today} onChange={setRange} />
              {weights.length > 1 ? (
                <AreaTrend
                  points={weights.map((r) => ({ x: dayLabel(r.day!), v: r.data.kg }))}
                  accent="var(--accent)"
                  min={Math.max(0, Math.floor(Math.min(...weights.map((r) => r.data.kg))) - 1)}
                  showDots={weights.length < 20}
                  tip={(i) => (
                    <>
                      <div className="ctip-day">{dayLabel(weights[i]!.day!, true)}</div>
                      <TipLine name={t("body.weight")} value={weightText(i)} />
                    </>
                  )}
                  label={weights
                    .map((r, i) => `${dayLabel(r.day!)} ${weightText(i)}`)
                    .join(t("common.listSeparator"))}
                />
              ) : (
                <p className="dm-lead">{t("range.fewWeights")}</p>
              )}
            </div>
          ) : null}
        </>
      ) : (
        <p className="dm-lead">{t("body.empty")}</p>
      )}
      <DayHistory
        title={t("body.weightHistory")}
        hint={t("body.weightHistoryHint")}
        rows={allWeights}
        name={(when) => t("body.weightOn", { day: when })}
        text={({ kg }) => t("body.kg", { n: fmtNumber(kg) })}
        onEdit={setEditDay}
      />
      {profile ? (
        <DayHistory
          title={t("body.measureHistory")}
          hint={t("body.measureHistoryHint")}
          rows={allMeasures}
          name={(when) => t("body.measuresOn", { day: when })}
          text={({ waist, fat }) =>
            [
              ...(waist ? [t("body.waistIs", { n: fmtNumber(waist) })] : []),
              ...(fat ? [t("body.fatIs", { n: fmtNumber(fat) })] : []),
            ].join(t("common.listSeparator"))
          }
          onEdit={(when) => setMeasuring({ day: when, editing: true })}
        />
      ) : null}
      {measuring && profile ? (
        <MeasureDialog
          health={health}
          profile={profile}
          day={measuring.day}
          editing={measuring.editing}
          onClose={() => setMeasuring(null)}
        />
      ) : null}
      {editDay ? (
        <WeightDialog health={health} day={editDay} editing onClose={() => setEditDay(null)} />
      ) : null}
    </section>
  );
}
