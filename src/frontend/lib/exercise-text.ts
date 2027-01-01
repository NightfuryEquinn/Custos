import { asText } from "@/frontend/components/health/HealthDialog";
import { fmtNumber } from "@/frontend/lib/data";
import { activityOf, kmOf, paceOf, speedRules, type Exercise } from "@/lib/health";
import { t } from "@/lib/i18n";

/** What an exercise is called: the person's own name for it, or its activity. */
export const exerciseName = ({ name, activity }: Pick<Exercise, "name" | "activity">): string =>
  name?.trim() || (activityOf(activity) ? t(`act.${activity}`) : activity);

/** A speed the way it was typed: "4.8 km/h", or "6:30 min/km". */
export function speedText(e: Pick<Exercise, "activity" | "kmh" | "pace">): string {
  if (!e.pace) return t("ex.atKmh", { n: asText(e.kmh) });
  const per = speedRules(e.activity)?.per ?? 1000;
  const { min, sec } = paceOf(e.kmh!, per);

  return t(`ex.atPace.${per}`, { pace: `${min}:${String(sec).padStart(2, "0")}` });
}

/** Distance covered, or null when no speed was typed. */
export function kmTotal(exercises: Exercise[]): string | null {
  const km = exercises.reduce((sum, e) => sum + kmOf(e), 0);

  return km ? t("ex.km", { n: fmtNumber(km) }) : null;
}

/**
 * The figures of one exercise, short enough to sit beside its name. Minutes are left to the
 * workout's total unless there is nothing else to say, or `timed` asks for them.
 */
export function exerciseFigures(e: Exercise, timed = false): string[] {
  const lifted = [
    e.sets && e.reps ? t("ex.setsReps", { sets: e.sets, reps: e.reps }) : null,
    e.kg ? t("body.kg", { n: asText(e.kg) }) : null,
  ].filter((figure) => figure !== null);

  return [
    ...lifted,
    ...(e.kmh ? [speedText(e)] : []),
    ...(e.incline ? [t("ex.atIncline", { n: asText(e.incline) })] : []),
    ...(e.minutes && (timed || !lifted.length)
      ? [t("health.minutes", { n: asText(e.minutes) })]
      : []),
  ];
}
