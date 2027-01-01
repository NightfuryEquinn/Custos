import { buildCsv, downloadCsv } from "@/frontend/auth/lib/csv";
import { AreaTrend, MoMBars, TipLine } from "@/frontend/charts";
import { profileOf } from "@/frontend/components/health/Body";
import { asText } from "@/frontend/components/health/HealthDialog";
import { EmptyState, Icon, Segmented } from "@/frontend/components/ui";
import { dayLabel, fmtNumber, monthLabel } from "@/frontend/lib/data";
import { exerciseName, speedText } from "@/frontend/lib/exercise-text";
import type { HealthState } from "@/frontend/lib/hooks/useHealth";
import { useT } from "@/frontend/lib/hooks/useT";
import { round2, targetsFor, weightFor, type ExerciseGroup } from "@/lib/health";
import { t } from "@/lib/i18n";
import { healthProgress, PERIODS, type DayFacts, type Mark, type Period } from "@/lib/progress";
import { useMemo, useState, type ReactNode } from "react";

const GROUPS: ExerciseGroup[] = ["strength", "dynamic", "aerobic"];
const CSV_HEADER = [
  "Date",
  "Workouts",
  "ExerciseMinutes",
  "StrengthMinutes",
  "DynamicMinutes",
  "AerobicMinutes",
  "DistanceKm",
  "BurnedKcal",
  "EatenKcal",
  "ProteinG",
  "WaterMl",
  "WeightKg",
];

/** Figures rounded for a spreadsheet; a blank cell means nothing was logged. */
const cells = (values: (number | undefined)[]) =>
  values.map((n) => (n === undefined ? "" : round2(n)));

/** One row for each day with a log in the period. */
const csvOf = (days: DayFacts[]) =>
  buildCsv(
    CSV_HEADER,
    days.map((d) => [
      d.day,
      ...cells([
        d.workouts,
        d.minutes,
        ...GROUPS.map((group) => d.groups[group]),
        d.km,
        d.burned,
        d.eaten,
        d.protein,
        d.water,
        d.weight,
      ]),
    ]),
  );

/** What an exercise was done at: "15 kg", or "4.8 km/h · 12% incline". */
const markText = (mark: Mark) =>
  mark.kg
    ? t("body.kg", { n: asText(mark.kg) })
    : [speedText(mark), mark.incline ? t("ex.atIncline", { n: asText(mark.incline) }) : ""]
        .filter(Boolean)
        .join(" · ");

type Compared = { now: number; before: number | undefined; format?: (n: number) => string };

/** Which way a figure moved and by how much, or null when there is nothing to compare it with. */
function changeOf({ now, before, format = String }: Compared) {
  if (before === undefined) return null;
  const by = round2(now - before);

  return { way: by > 0 ? "more" : by < 0 ? "less" : "same", by: format(Math.abs(by)) } as const;
}

/** A figure with its change in words under it. */
function Fact({ label, unit, ...figure }: Compared & { label: string; unit?: string }) {
  const t = useT();
  const change = changeOf(figure);
  const value = (figure.format ?? String)(figure.now);

  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {value}
        {unit ? ` ${unit}` : ""}
      </dd>
      {change ? <small>{t(`pg.${change.way}`, { n: change.by })}</small> : null}
    </div>
  );
}

/** A section with its heading. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{title}</h2>
      </div>
      {children}
    </section>
  );
}

/** Progress: how meals and exercise changed, each period against the one before it. */
export function Progress({ health }: { health: HealthState }) {
  const t = useT();
  const { records } = health;
  const today = health.today!;
  const [period, setPeriod] = useState<Period>("weeks4");
  const { from, days, now, before, trainedBefore, bars, lifts, weights } = useMemo(
    () => healthProgress(records, period, today),
    [records, period, today],
  );
  const target = targetsFor(
    profileOf(records)?.data,
    weightFor(records, today),
    Number(today.slice(0, 4)),
  ).kcal?.target;
  /** A workout figure of the period before, or undefined when none were logged back then. */
  const earlier = (n: number | undefined) => (trainedBefore ? (n ?? 0) : undefined);
  const byKcal = now.burned !== undefined;
  const length = t(`pg.before.${period}`);

  /** Name of a bar: its month, its day, or in full the week it starts. */
  const barName = (key: string, full = false) => {
    if (period === "months12") return monthLabel(key.slice(0, 7), full);

    return full && period === "weeks12" ? t("pg.weekFrom", { day: dayLabel(key) }) : dayLabel(key);
  };
  /** Bars of one figure, with the figure in words for a hover and a screen reader. */
  const chart = (
    figure: (bar: (typeof bars)[number]) => number | undefined,
    name: string,
    format: (n: number) => string,
    budget?: number,
  ) => {
    const text = (bar: (typeof bars)[number]) => {
      const n = figure(bar);

      return n === undefined ? t("pg.nothing") : format(n);
    };

    return (
      <MoMBars
        months={bars.map((bar) => ({
          key: bar.key,
          label: barName(bar.key),
          spent: figure(bar) ?? 0,
        }))}
        accent="var(--accent)"
        activeKey={bars.at(-1)!.key}
        budget={budget}
        tip={(key) => <TipLine name={name} value={text(bars.find((bar) => bar.key === key)!)} />}
        label={bars
          .map((bar) => `${barName(bar.key, true)} ${text(bar)}`)
          .join(t("common.listSeparator"))}
      />
    );
  };

  const workouts = changeOf({ now: now.workouts, before: earlier(before.workouts) });
  const eaten =
    now.eaten === undefined
      ? null
      : changeOf({ now: now.eaten, before: before.eaten, format: fmtNumber });
  const moved = lifts.find((lift) => markText(lift.first) !== markText(lift.last));
  const [firstWeight, lastWeight] = [weights[0], weights.at(-1)];
  /** The main changes, in sentences. */
  const changes = [
    now.workouts || trainedBefore
      ? t(`pg.workouts.${workouts?.way ?? "new"}`, {
          n: now.workouts,
          by: workouts?.by ?? "",
          length,
        })
      : null,
    now.eaten === undefined
      ? null
      : t(`pg.eaten.${eaten?.way ?? "new"}`, {
          n: fmtNumber(now.eaten),
          by: eaten?.by ?? "",
          length,
        }),
    moved
      ? t("pg.moved", {
          name: exerciseName(moved),
          first: markText(moved.first),
          last: markText(moved.last),
        })
      : null,
  ].filter((line) => line !== null);

  return (
    <div className="view health-view">
      <div className="daily-top" data-tour="tour-progress-period">
        <Segmented<Period>
          label={t("pg.period")}
          value={period}
          onChange={setPeriod}
          options={PERIODS.map((v) => ({ v, label: t(`pg.${v}`) }))}
        />
      </div>

      <section className="panel" data-tour="tour-progress-changes">
        <div className="panel-head">
          <h2>{t("pg.changes")}</h2>
        </div>
        {changes.length ? (
          <ul className="pg-changes">
            {changes.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : (
          <EmptyState title={t("pg.none")} sub={t("pg.noneHint")} />
        )}
      </section>

      {days.length ? (
        <div className="pg-columns">
          <div className="pg-column">
            {now.workouts ? (
              <Section title={t("nav.exercise")}>
                {byKcal
                  ? chart(
                      (bar) => bar.burned,
                      t("meals.burned"),
                      (n) => t("health.kcal", { n: fmtNumber(n) }),
                    )
                  : chart(
                      (bar) => bar.minutes || undefined,
                      t("ex.minutesLabel"),
                      (n) => t("health.minutes", { n: fmtNumber(n) }),
                    )}
                <dl className="health-facts">
                  <Fact
                    label={t("ex.sessions")}
                    now={now.workouts}
                    before={earlier(before.workouts)}
                  />
                  <Fact
                    label={t("ex.minutesLabel")}
                    now={now.minutes}
                    before={earlier(before.minutes)}
                    format={fmtNumber}
                  />
                  {byKcal ? (
                    <Fact
                      label={t("meals.burned")}
                      unit={t("pg.kcal")}
                      now={now.burned!}
                      before={earlier(before.burned)}
                      format={fmtNumber}
                    />
                  ) : null}
                  {now.km || before.km ? (
                    <Fact
                      label={t("ex.distance")}
                      unit={t("pg.km")}
                      now={now.km}
                      before={earlier(before.km)}
                      format={fmtNumber}
                    />
                  ) : null}
                </dl>
                <ul className="health-rows">
                  {GROUPS.filter((group) => now.groups[group] || before.groups[group]).map(
                    (group) => (
                      <li key={group} className="pg-row">
                        <span>{t(`ex.group.${group}`)}</span>
                        <span>{t("health.minutes", { n: fmtNumber(now.groups[group]) })}</span>
                      </li>
                    ),
                  )}
                </ul>
              </Section>
            ) : null}
            {lifts.length ? (
              <Section title={t("pg.yours")}>
                <ul className="health-rows">
                  {lifts.map((lift) => (
                    <li key={`${lift.activity}|${lift.name ?? ""}`} className="pg-row">
                      <span>{exerciseName(lift)}</span>
                      <span>
                        {markText(lift.first) === markText(lift.last)
                          ? markText(lift.last)
                          : t("pg.fromTo", {
                              first: markText(lift.first),
                              last: markText(lift.last),
                            })}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="fld-hint">{t("pg.yoursNote")}</p>
              </Section>
            ) : null}
          </div>
          <div className="pg-column">
            {now.eaten === undefined ? null : (
              <Section title={t("nav.meals")}>
                {chart(
                  (bar) => bar.eaten,
                  t("meals.eaten"),
                  (n) => t("health.kcal", { n: fmtNumber(n) }),
                  target,
                )}
                <dl className="health-facts">
                  <Fact
                    label={t("pg.perDay")}
                    unit={t("pg.kcal")}
                    now={now.eaten}
                    before={before.eaten}
                    format={fmtNumber}
                  />
                  {now.protein === undefined ? null : (
                    <Fact
                      label={t("health.n.protein")}
                      unit={t("pg.g")}
                      now={now.protein}
                      before={before.protein}
                      format={fmtNumber}
                    />
                  )}
                  {now.water === undefined ? null : (
                    <Fact
                      label={t("water.title")}
                      unit={t("water.ml")}
                      now={now.water}
                      before={before.water}
                      format={fmtNumber}
                    />
                  )}
                  <Fact
                    label={t("pg.daysLogged")}
                    now={now.mealDays}
                    before={before.mealDays || undefined}
                  />
                </dl>
                <p className="fld-hint">
                  {t("pg.mealsNote")} {target ? t("pg.targetNote") : ""}
                </p>
              </Section>
            )}
            {weights.length > 1 ? (
              <Section title={t("body.weight")}>
                <AreaTrend
                  points={weights.map((w) => ({ x: dayLabel(w.day), v: w.kg }))}
                  accent="var(--accent)"
                  min={Math.max(0, Math.floor(Math.min(...weights.map((w) => w.kg))) - 1)}
                  showDots={weights.length < 20}
                  tip={(i) => (
                    <>
                      <div className="ctip-day">{dayLabel(weights[i]!.day, true)}</div>
                      <TipLine
                        name={t("body.weight")}
                        value={t("body.kg", { n: fmtNumber(weights[i]!.kg) })}
                      />
                    </>
                  )}
                  label={weights
                    .map((w) => `${dayLabel(w.day)} ${t("body.kg", { n: fmtNumber(w.kg) })}`)
                    .join(t("common.listSeparator"))}
                />
                <p className="pg-line">
                  {t("pg.fromTo", {
                    first: t("body.kg", { n: fmtNumber(firstWeight!.kg) }),
                    last: t("body.kg", { n: fmtNumber(lastWeight!.kg) }),
                  })}
                </p>
              </Section>
            ) : null}
          </div>
        </div>
      ) : null}

      {days.length ? (
        <section className="health-day">
          <button
            type="button"
            className="ghost-btn"
            onClick={() => downloadCsv(`hushkeibo-progress-${from}-${today}.csv`, csvOf(days))}
          >
            <Icon name="download" size={16} /> {t("pg.csv")}
          </button>
          <p className="fld-hint">{t("pg.csvNote")}</p>
        </section>
      ) : null}

      <p className="health-disclaimer">{t("health.note")}</p>
    </div>
  );
}
