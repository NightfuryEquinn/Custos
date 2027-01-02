import { Icon } from "@/frontend/components/ui";
import { FUEL_MIN_FILLS } from "@/frontend/lib/fuelInsights";
import { useT } from "@/frontend/lib/hooks/useT";
import { INCOME_MIN_EVENTS, INCOME_MIN_MONTHS } from "@/frontend/lib/incomeProfile";
import { HABIT_MIN_ACTIVE_DAYS } from "@/frontend/lib/spendingHabits";
import { DEFAULT_BUDGET_ALERT_THRESHOLD } from "@/lib/budget-alerts";
import { DAILY_POINTS } from "@/lib/daily";
import { ACTIVITIES, round2, SPEED_BANDS } from "@/lib/health";
import { t } from "@/lib/i18n";
import { ACHIEVED_POINTS, NUDGE_STEP_POINTS } from "@/lib/level";

/** Lines of text in each group, in order. */
const GROUPS = {
  money: [
    "balance",
    "monthLeft",
    "budgetLeft",
    "reserved",
    "alerts",
    "line",
    "recurring",
    "fx",
    "calculator",
  ],
  savings: ["saved", "goal", "finish", "needed", "rate", "unspent", "savemo"],
  insights: ["spending", "income", "confidence"],
  vehicles: ["use", "perkm", "price", "monthly"],
  habits: ["points", "nudgePoints", "savedPoints", "level", "streak"],
  health: [
    "kcal",
    "macros",
    "limits",
    "micros",
    "own",
    "water",
    "bmi",
    "waist",
    "fat",
    "ffmi",
    "status",
    "progress",
  ],
  exercise: ["burn", "example", "walking", "running", "distance"],
} as const;
type GroupId = keyof typeof GROUPS;

/** Figures the lines quote, read from the code that uses them. */
const QUOTED = {
  warn: DEFAULT_BUDGET_ALERT_THRESHOLD * 100,
  days: HABIT_MIN_ACTIVE_DAYS,
  events: INCOME_MIN_EVENTS,
  months: INCOME_MIN_MONTHS,
  fills: FUEL_MIN_FILLS,
  daily: DAILY_POINTS,
  achieved: ACHIEVED_POINTS,
  step: NUDGE_STEP_POINTS,
};

/** MET less the one that is spent at rest anyway: kcal per kg of body weight per hour. */
const perKgHour = (met: number) => String(round2(met - 1));

/** The slowest pace that reaches a band, such as "2:31 /500 m". */
function bandPace(kind: "row" | "swim", from: number) {
  const seconds = Math.floor(kind === "row" ? 500 * Math.cbrt(2.8 / from) : 360 / from);
  const pace = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return t(`ex.atPace.${kind === "row" ? 500 : 100}`, { pace });
}

/** Every speed band of an activity in one line, slowest first. */
const bandsText = (kind: keyof typeof SPEED_BANDS) =>
  [...SPEED_BANDS[kind]]
    .reverse()
    .map(([from, , met]) =>
      from
        ? t("calc.from", {
            from: kind === "cycle" ? t("ex.atKmh", { n: from }) : bandPace(kind, from),
            n: perKgHour(met),
          })
        : t("calc.slower", { n: perKgHour(met) }),
    )
    .join(" · ");

/** A name and how it is worked out. */
function Row({ name, children }: { name: string; children: string }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** How every figure in the app is worked out: one fold for each part of it. */
export function Calculations() {
  const t = useT();

  return (
    <section className="panel" data-tour="tour-transparency-calculations">
      <div className="panel-head" data-animate="fade-up">
        <h2>{t("calc.title")}</h2>
      </div>
      <p className="panel-sub">{t("calc.lead")}</p>
      {(Object.keys(GROUPS) as GroupId[]).map((group) => (
        <details key={group} className="calc-group">
          <summary>
            {t(`calc.${group}`)}
            <Icon name="chevD" size={16} />
          </summary>
          <dl className="calc-rows">
            {GROUPS[group].map((id) => (
              <Row key={id} name={t(`calc.${id}`)}>
                {t(`calc.${id}.text`, QUOTED)}
              </Row>
            ))}
            {group === "exercise"
              ? (["cycle", "row", "swim"] as const).map((kind) => (
                  <Row key={kind} name={t(`calc.${kind}`)}>
                    {bandsText(kind)}
                  </Row>
                ))
              : null}
          </dl>
          {group === "exercise" ? (
            <>
              <h3>{t("calc.numbers")}</h3>
              <dl className="calc-numbers">
                {ACTIVITIES.map(([id, , , met]) => (
                  <Row key={id} name={t(`act.${id}`)}>
                    {perKgHour(met)}
                  </Row>
                ))}
              </dl>
            </>
          ) : null}
        </details>
      ))}
    </section>
  );
}
