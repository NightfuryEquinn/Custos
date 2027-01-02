/**
 * Meals, Exercise and Progress: nutrient totals, daily targets, body levels, BMI, body fat and burn
 * as pure functions. General wellness figures only: nothing here diagnoses or treats anything.
 *
 * Sources (figures only, checked 30 December 2026):
 * - Reference intakes and upper limits: US National Academies Dietary Reference Intakes,
 *   adults. Upper limits that cover only part of what a label counts are left out: magnesium
 *   and folate (supplements only) and vitamin A (preformed only, so not carrots).
 * - Water: the same Dietary Reference Intakes (2005), the share that comes from drinks. No
 *   health authority sets it by body weight, and none gives a fixed extra for heat or exercise.
 * - Healthy ranges for protein, carbs and fat, and protein per kg: the same Dietary Reference
 *   Intakes (Acceptable Macronutrient Distribution Ranges; 0.8 g/kg).
 * - Sodium cap and the 10% caps on sugar and saturated fat: World Health Organization.
 * - Daily energy: Estimated Energy Requirement, Dietary Reference Intakes for Energy (2023),
 *   adults 19 and over. The 500 kcal deficit and the lowest targets: 2013 AHA/ACC/TOS guideline.
 * - BMI cut-offs for Asian adults: WHO Expert Consultation, Lancet 2004;363:157-163.
 * - Waist to height, for people who lift: NICE guideline NG246 (2025). One set of cut-offs for
 *   both sexes, every ethnicity and high muscle mass, meant for a BMI under 35.
 * - Body fat from a tape measure: Hodgdon JA, Beckett MB, US Naval Health Research Center
 *   reports 84-11 (men) and 84-29 (women), 1984, with Siri's density to fat conversion (1961).
 * - Activity values: Herrmann SD et al., 2024 Adult Compendium of Physical Activities,
 *   J Sport Health Sci 2024;13(1):6-12, https://pacompendium.com. Its terms ask that values
 *   are not changed and activities are not merged, so each entry keeps its own code.
 * - Walking and running at a typed speed and incline: the metabolic equations in the American
 *   College of Sports Medicine's Guidelines for Exercise Testing and Prescription. Cycling,
 *   rowing and swimming at a typed speed use the Compendium entry for that speed or power.
 *   Rowing pace becomes watts by Concept2's formula, 2.80 / (seconds per metre)^3.
 */
import type { DailySchedule } from "@/lib/daily";

/** Two decimals: every stored and shown health figure uses the same rounding. */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/* ---------- nutrients ---------- */

/** `reach` nutrients have a daily target; `limit` ones have a cap to stay under. */
export const NUTRIENTS = [
  { key: "protein", unit: "g", kind: "reach", group: "main", macro: true },
  { key: "carbs", unit: "g", kind: "reach", group: "main", macro: true },
  { key: "fat", unit: "g", kind: "reach", group: "main", macro: true },
  { key: "fibre", unit: "g", kind: "reach", group: "main" },
  { key: "sugar", unit: "g", kind: "limit", group: "limits" },
  { key: "satFat", unit: "g", kind: "limit", group: "limits" },
  { key: "sodium", unit: "mg", kind: "limit", group: "limits" },
  { key: "potassium", unit: "mg", kind: "reach", group: "minerals" },
  { key: "calcium", unit: "mg", kind: "reach", group: "minerals" },
  { key: "iron", unit: "mg", kind: "reach", group: "minerals" },
  { key: "magnesium", unit: "mg", kind: "reach", group: "minerals" },
  { key: "zinc", unit: "mg", kind: "reach", group: "minerals" },
  { key: "vitA", unit: "µg", kind: "reach", group: "vitamins" },
  { key: "vitC", unit: "mg", kind: "reach", group: "vitamins" },
  { key: "vitD", unit: "µg", kind: "reach", group: "vitamins" },
  { key: "vitB12", unit: "µg", kind: "reach", group: "vitamins" },
  { key: "folate", unit: "µg", kind: "reach", group: "vitamins" },
] as const satisfies ReadonlyArray<{
  key: string;
  unit: string;
  kind: "reach" | "limit";
  group: "main" | "limits" | "minerals" | "vitamins";
  macro?: boolean;
}>;

export type NutrientKey = (typeof NUTRIENTS)[number]["key"];
/** Everything a target can be set for: energy, water in ml, and every nutrient. */
export type TargetKey = NutrientKey | "kcal" | "water";
/** Amounts per serving. A key that is absent was left blank, which is not the same as zero. */
export type NutrientValues = Partial<Record<NutrientKey, number>>;

/** What the person says about their own body before any food is logged. Absent reads as normal. */
export type BodyLevel = "low" | "high";
export type BodyLevels = Partial<Record<NutrientKey, BodyLevel>>;

/** Sugar and saturated fat have no amount anyone needs to reach, so "too little" is not offered. */
export const canBeLow = (key: NutrientKey) => key !== "sugar" && key !== "satFat";

/* ---------- records ---------- */

export const MEAL_SLOTS = [
  "breakfast",
  "brunch",
  "lunch",
  "teaTime",
  "dinner",
  "supper",
  "snack",
] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];
/** A meal template describes a day of eating, so one meal is not enough. */
export const TEMPLATE_MIN_MEALS = 2;

export type FoodFacts = { name: string; serving: string; kcal: number; n: NutrientValues };
/** A food inside a meal keeps its own numbers, so editing the saved food never rewrites a past day. */
export type FoodItem = FoodFacts & { qty: number };

export type Exercise = {
  activity: ActivityId;
  /** The person's own name for it, such as "Dumbbell press". */
  name?: string;
  minutes: number;
  sets?: number;
  reps?: number;
  kg?: number;
  /** Speed, kept unrounded so a pace typed as 6:30 reads back as 6:30. */
  kmh?: number;
  /** Uphill slope in percent. Counts only together with a speed. */
  incline?: number;
  /** The speed was typed as minutes per km, so it is shown that way. */
  pace?: true;
};

export type ReminderRule = {
  enabled: boolean;
  kind: "daily" | "weekdays";
  weekdays?: number[];
  /** First day the rule applies. */
  from: string;
};

export type TemplateMeal = { slot: MealSlot; items: FoodItem[]; time?: string };

export type Sex = "female" | "male";
export type Activity = "low" | "light" | "moderate" | "high";
export type Goal = "lose" | "keep" | "gain";

export type HealthProfile = {
  k: "profile";
  birthYear: number;
  sex: Sex;
  heightCm: number;
  activity: Activity;
  goal: Goal;
  /** Pregnant or breastfeeding: reference values differ, so only typed targets are used. */
  expecting?: boolean;
  /** Lifts weights regularly: waist, body fat and muscle are shown in place of BMI. */
  gym?: boolean;
  levels: BodyLevels;
  overrides: Partial<Record<TargetKey, number>>;
};

/** Tape measurements in cm, and a body fat percentage from a scan. At least waist or fat is set. */
export type Measures = { waist?: number; neck?: number; hip?: number; fat?: number };

export type HealthData =
  | HealthProfile
  /** A scanned food keeps its barcode, so scanning it again finds this record. */
  | ({ k: "food"; code?: string } & FoodFacts)
  | { k: "meal"; slot: MealSlot; items: FoodItem[] }
  | { k: "weight"; kg: number }
  | ({ k: "measure" } & Measures)
  /** Everything drunk in one day. */
  | { k: "water"; ml: number }
  | {
      k: "session";
      name: string;
      exercises: Exercise[];
      /** Body weight on that day, so a later one never rewrites it; absent when none was known. */
      kg?: number;
      /** Before 10.1.0: the burn itself, resting energy included. Read through `sessionBurn`. */
      kcal?: number;
      templateId?: string;
      /** Daily check-ins (`routineId:period`) this workout ticked, undone if it is deleted. */
      ticked?: string[];
      /** The Daily check-in that created this workout. Dropped once the workout is edited. */
      fromTick?: string;
    }
  | { k: "mealTemplate"; name: string; meals: TemplateMeal[]; reminder?: ReminderRule }
  | {
      k: "workoutTemplate";
      name: string;
      exercises: Exercise[];
      time?: string;
      reminder?: ReminderRule;
    };

export type HealthKind = HealthData["k"];
/** `day` is set on logs (meal, weight, measure, water, session); `at` orders records and is encrypted. */
export type HealthRecord = { id: string; day?: string; at: string; data: HealthData };
export type RecordOf<K extends HealthKind> = HealthRecord & {
  data: Extract<HealthData, { k: K }>;
};

/** The records of one kind, oldest first. */
export const recordsOf = <K extends HealthKind>(records: HealthRecord[], kind: K) =>
  (records.filter((r) => r.data.k === kind) as RecordOf<K>[]).sort((a, b) =>
    a.at.localeCompare(b.at),
  );

export type FoodOrder = "recent" | "az" | "za" | "newest" | "oldest";

/** Saved foods in the order asked for. They arrive with the last eaten first, which is "recent". */
export function orderFoods(
  recent: RecordOf<"food">[],
  order: FoodOrder,
  locale: string,
): RecordOf<"food">[] {
  if (order === "recent") return recent;
  const way = order === "az" || order === "oldest" ? 1 : -1;
  const names = new Intl.Collator(locale, { sensitivity: "base", numeric: true });

  return recent.toSorted(
    (a, b) =>
      way *
      (order === "az" || order === "za"
        ? names.compare(a.data.name, b.data.name)
        : a.at.localeCompare(b.at)),
  );
}

/** Records of one kind by the day they are for, so a page scans them once. */
export function byDay<T extends HealthRecord>(rows: T[]): Map<string, T[]> {
  const days = new Map<string, T[]>();
  for (const row of rows) {
    const day = days.get(row.day!);
    if (day) day.push(row);
    else days.set(row.day!, [row]);
  }

  return days;
}

/* ---------- totals ---------- */

export type Totals = {
  kcal: number;
  /** Sum of the amounts that were filled in. */
  n: Record<NutrientKey, number>;
  /** Nutrients left blank on at least one food, so the sum is only a lower bound. */
  partial: Set<NutrientKey>;
};

/** Add up foods. A blank amount marks the nutrient partial instead of counting as zero. */
export function sumFoods(items: FoodItem[]): Totals {
  const n = Object.fromEntries(NUTRIENTS.map(({ key }) => [key, 0])) as Totals["n"];
  const partial = new Set<NutrientKey>();
  let kcal = 0;

  for (const item of items) {
    kcal += item.kcal * item.qty;
    for (const { key } of NUTRIENTS) {
      const amount = item.n[key];
      if (amount === undefined) partial.add(key);
      else n[key] += amount * item.qty;
    }
  }

  return { kcal, n, partial };
}

/** Next servings for a − or + press: 0.5, 1, then whole numbers up to 100. 0 means remove it. */
export function stepServings(now: number, by: 1 | -1): number {
  if (by > 0) return now > 0 && now < 0.5 ? 0.5 : Math.min(100, Math.floor(now) + 1);
  if (now > 1) return Math.ceil(now) - 1;

  return now > 0.5 ? 0.5 : 0;
}

/* ---------- body ---------- */

export type BmiBand = "under" | "healthy" | "over" | "high";

/** Body mass index to two decimals. */
export const bmiOf = (kg: number, heightCm: number) => round2(kg / (heightCm / 100) ** 2);

/** Band for the rounded figure, so the label always matches the number beside it. */
export function bmiBand(bmi: number): BmiBand {
  if (bmi < 18.5) return "under";
  if (bmi < 23) return "healthy";

  return bmi < 27.5 ? "over" : "high";
}

/** What holds on a day: the latest record of a kind logged by then, or the first one after it. */
export function latestFor<K extends "weight" | "measure">(
  records: HealthRecord[],
  kind: K,
  day: string,
): RecordOf<K> | undefined {
  const rows = recordsOf(records, kind).sort(
    (a, b) => a.day!.localeCompare(b.day!) || a.at.localeCompare(b.at),
  );

  return rows.findLast((r) => r.day! <= day) ?? rows[0];
}

/** Weight for a day. */
export const weightFor = (records: HealthRecord[], day: string): number | undefined =>
  latestFor(records, "weight", day)?.data.kg;

/** Band for the rounded waist to height ratio. Under 0.4 the guideline gives no reading. */
export function waistBand(ratio: number): BmiBand | undefined {
  if (ratio < 0.4) return undefined;
  if (ratio < 0.5) return "healthy";

  return ratio < 0.6 ? "over" : "high";
}

/** The body fat range that can be typed, and outside which a tape reading must be a mistake. */
export const FAT_RANGE = [3, 60] as const;

/** Body fat in percent from a tape measure, or undefined when a figure is missing or wrong. */
function tapeFat(
  { sex, heightCm }: Pick<HealthProfile, "sex" | "heightCm">,
  { waist, neck, hip }: Measures,
): number | undefined {
  if (!waist || !neck || (sex === "female" && !hip)) return undefined;
  const density =
    sex === "male"
      ? 1.032 - 0.191 * Math.log10(waist - neck) + 0.155 * Math.log10(heightCm)
      : 1.296 - 0.35 * Math.log10(waist + hip! - neck) + 0.221 * Math.log10(heightCm);
  const fat = round2(495 / density - 450);

  return fat >= FAT_RANGE[0] && fat <= FAT_RANGE[1] ? fat : undefined;
}

/**
 * What stands in for BMI when someone lifts: waist to height, body fat, lean mass and fat-free
 * mass index. `kg` is the weight on the day of the measurements. A figure that cannot be worked
 * out is left out.
 */
export function gymFigures(
  body: Pick<HealthProfile, "sex" | "heightCm">,
  measures: Measures,
  kg: number | undefined,
) {
  const { waist } = measures;
  const fat = measures.fat ?? tapeFat(body, measures);
  const lean = fat !== undefined && kg ? kg * (1 - fat / 100) : undefined;

  return {
    ...(waist ? { ratio: round2(waist / body.heightCm) } : {}),
    ...(fat === undefined ? {} : { fat, estimated: measures.fat === undefined }),
    ...(lean ? { lean: round2(lean), ffmi: round2(lean / (body.heightCm / 100) ** 2) } : {}),
  };
}

/** Estimated Energy Requirement: [constant, per year of age, per cm, per kg]. */
const ENERGY: Record<Sex, Record<Activity, readonly [number, number, number, number]>> = {
  male: {
    low: [753.07, -10.83, 6.5, 14.1],
    light: [581.47, -10.83, 8.3, 14.94],
    moderate: [1004.82, -10.83, 6.52, 15.91],
    high: [-517.88, -10.83, 15.61, 19.11],
  },
  female: {
    low: [584.9, -7.01, 5.72, 11.71],
    light: [575.77, -7.01, 6.6, 12.14],
    moderate: [710.25, -7.01, 6.54, 12.34],
    high: [511.83, -7.01, 9.07, 12.56],
  },
};
/** Water from drinks of every kind, in ml a day. Food brings the rest. */
const WATER_ML: Record<Sex, number> = { male: 3000, female: 2200 };
const GOAL_KCAL: Record<Goal, number> = { lose: -500, keep: 0, gain: 300 };
const KCAL_FLOOR: Record<Sex, number> = { female: 1200, male: 1500 };

/** `lower` is where "low" starts when it is not a share of the target. */
export type Target = { target?: number; upper?: number; lower?: number };
export type Targets = Partial<Record<TargetKey, Target>>;

/** Micronutrient reference intakes for an adult. */
function microTargets(sex: Sex, age: number): Targets {
  const male = sex === "male";

  return {
    potassium: { target: male ? 3400 : 2600 },
    calcium: {
      target: age >= (male ? 71 : 51) ? 1200 : 1000,
      upper: age >= 51 ? 2000 : 2500,
    },
    iron: { target: male || age >= 51 ? 8 : 18, upper: 45 },
    magnesium: { target: male ? (age >= 31 ? 420 : 400) : age >= 31 ? 320 : 310 },
    zinc: { target: male ? 11 : 8, upper: 40 },
    vitA: { target: male ? 900 : 700 },
    vitC: { target: male ? 90 : 75, upper: 2000 },
    vitD: { target: age >= 71 ? 20 : 15, upper: 100 },
    vitB12: { target: 2.4 },
    folate: { target: 400 },
  };
}

/** Whether the "lose" goal applies: never from a weight that is already under the healthy band. */
export const canLose = (kg: number, heightCm: number) => bmiBand(bmiOf(kg, heightCm)) !== "under";

/** Automatic daily energy: what keeps weight steady, moved by the goal, never under the floor. */
export function dailyKcal(profile: HealthProfile, kg: number, year: number): number {
  const age = year - profile.birthYear;
  const [base, perYear, perCm, perKg] = ENERGY[profile.sex][profile.activity];
  const steady = base + perYear * age + perCm * profile.heightCm + perKg * kg;
  const goal = profile.goal === "lose" && !canLose(kg, profile.heightCm) ? "keep" : profile.goal;

  return Math.max(KCAL_FLOOR[profile.sex], round2(steady + GOAL_KCAL[goal]));
}

/** Energy per gram, the target share of energy, and the healthy range around it. */
const MACROS = [
  { key: "protein", perGram: 4, share: 0.2, low: 0.1, high: 0.35 },
  { key: "carbs", perGram: 4, share: 0.5, low: 0.45, high: 0.65 },
  { key: "fat", perGram: 9, share: 0.3, low: 0.2, high: 0.35 },
] as const;
/** The least protein an adult needs, in grams per kg of body weight. */
const PROTEIN_PER_KG = 0.8;

/**
 * Daily targets. A typed target always wins. With the expecting switch on only typed targets
 * are used, because the reference values below are not meant for pregnancy or breastfeeding.
 */
export function targetsFor(
  profile: HealthProfile | undefined,
  kg: number | undefined,
  year: number,
): Targets {
  if (!profile) return {};
  const { overrides, expecting } = profile;
  const out: Targets = {};
  const kcal = overrides.kcal ?? (expecting || !kg ? undefined : dailyKcal(profile, kg, year));

  if (kcal) {
    out.kcal = { target: kcal, upper: kcal * 1.1 };
    if (!expecting) {
      const share = (part: number, perGram: number) => round2((kcal * part) / perGram);
      for (const macro of MACROS) {
        /* A share of a small energy target can be less protein than the body weight needs. */
        const least = macro.key === "protein" ? round2(PROTEIN_PER_KG * (kg ?? 0)) : 0;
        out[macro.key] = {
          target: Math.max(share(macro.share, macro.perGram), least),
          lower: Math.max(share(macro.low, macro.perGram), least),
          upper: Math.max(share(macro.high, macro.perGram), least),
        };
      }
      out.fibre = { target: round2((kcal * 14) / 1000) };
      out.sugar = { upper: share(0.1, 4) };
      out.satFat = { upper: share(0.1, 9) };
    }
  }
  if (!expecting) {
    /* The target is used only by someone who marked sodium low. */
    out.sodium = { target: 1500, upper: 2000 };
    Object.assign(out, microTargets(profile.sex, year - profile.birthYear));
  }
  const water = overrides.water ?? (expecting ? undefined : WATER_ML[profile.sex]);
  if (water) out.water = { target: water };

  for (const nutrient of NUTRIENTS) {
    const { key, kind } = nutrient;
    const typed = overrides[key];
    if (typed === undefined) continue;
    const upper = out[key]?.upper;
    out[key] =
      kind === "limit"
        ? { target: typed, upper: typed }
        : "macro" in nutrient
          ? /* A typed macro is a plan to follow: held to 10%, not to the healthy range. */
            { target: typed, upper: round2(typed * 1.1) }
          : { target: typed, ...(upper ? { upper: Math.max(upper, typed) } : {}) };
  }

  return out;
}

/* ---------- high, low and fit ---------- */

export type Status = "ok" | "low" | "high" | "unknown";
export type Reading = {
  key: NutrientKey;
  amount: number;
  partial: boolean;
  level?: BodyLevel;
  /** The figure shown after the slash: the target, or the cap for a limit nutrient. */
  goal?: number;
  status: Status;
};

/** Under this share of a target reads as low, unless the person marked the nutrient low. */
const LOW_SHARE = 0.8;

/**
 * Compare totals with targets and body levels. A partial sum can already be too high, but it can
 * never be called low. With `open` (today, still being logged) nothing is called low either.
 */
export function readNutrients(
  totals: Totals,
  targets: Targets,
  levels: BodyLevels = {},
  open = false,
): Reading[] {
  return NUTRIENTS.map(({ key, kind }) => {
    const amount = totals.n[key];
    const partial = totals.partial.has(key);
    const level = levels[key];
    const { target, upper, lower } = targets[key] ?? {};
    const cap = level === "high" ? (target ?? upper) : upper;
    const least =
      level === "high"
        ? undefined
        : level === "low"
          ? target
          : kind === "reach" && target
            ? (lower ?? target * LOW_SHARE)
            : undefined;
    const goal = level === "high" ? cap : kind === "limit" && level !== "low" ? upper : target;

    const status: Status =
      target === undefined && upper === undefined
        ? "unknown"
        : cap !== undefined && amount > cap
          ? "high"
          : partial
            ? "unknown"
            : !open && least !== undefined && amount < least
              ? "low"
              : "ok";

    return { key, amount, partial, level, goal, status };
  });
}

export type Fit =
  | { state: "fits" | "unknown" | "unmarked" }
  | { state: "clash"; clashes: { key: NutrientKey; status: "low" | "high"; level: BodyLevel }[] };

/** Whether marked nutrients go the way the person needs. Unmarked ones never affect the answer. */
export function fitOf(readings: Reading[]): Fit {
  const marked = readings.filter((r) => r.level);
  if (!marked.length) return { state: "unmarked" };

  const clashes = marked.flatMap((r) =>
    r.status === "low" || r.status === "high"
      ? [{ key: r.key, status: r.status, level: r.level! }]
      : [],
  );
  if (clashes.length) return { state: "clash", clashes };

  return { state: marked.some((r) => r.status === "unknown") ? "unknown" : "fits" };
}

/* ---------- exercise ---------- */

export type ExerciseGroup = "strength" | "dynamic" | "aerobic";

/** 2024 Adult Compendium entries: [id, group, code, MET]. */
export const ACTIVITIES = [
  ["weights", "strength", "02054", 3.5],
  ["weightsHard", "strength", "02050", 6],
  ["squats", "strength", "02052", 5],
  ["supersets", "strength", "02055", 5.8],
  ["kettlebell", "strength", "02058", 9.8],
  ["bodyweight", "dynamic", "02056", 3],
  ["bodyweightHard", "dynamic", "02057", 6.5],
  ["circuit", "dynamic", "02040", 7.5],
  ["hiit", "dynamic", "02210", 7],
  ["hiitHard", "dynamic", "02214", 11],
  ["yoga", "dynamic", "02150", 2.3],
  ["pilates", "dynamic", "02105", 2.8],
  ["stretching", "dynamic", "02101", 2.3],
  ["walk", "aerobic", "17190", 3.8],
  ["walkBrisk", "aerobic", "17200", 4.8],
  ["hike", "aerobic", "17080", 6],
  ["jog", "aerobic", "12020", 7.5],
  ["run", "aerobic", "12150", 8],
  ["run8", "aerobic", "12030", 8.5],
  ["run10", "aerobic", "12050", 9.3],
  ["cycle", "aerobic", "01015", 4.3],
  ["cycleFast", "aerobic", "01030", 8],
  ["bike", "aerobic", "01200", 6.8],
  ["spin", "aerobic", "01270", 9],
  ["elliptical", "aerobic", "02048", 5],
  ["row", "aerobic", "02071", 5],
  ["rowHard", "aerobic", "02070", 7.3],
  ["swim", "aerobic", "18240", 5.8],
  ["swimFast", "aerobic", "18230", 9.8],
  ["rope", "aerobic", "15551", 11.8],
  ["badminton", "aerobic", "15030", 5.5],
  ["football", "aerobic", "15610", 7],
  ["basketball", "aerobic", "15055", 7.5],
  /* Effort bands for anything not listed: our own round figures, not Compendium entries. */
  ["otherLight", "dynamic", null, 2.5],
  ["otherModerate", "dynamic", null, 4.5],
  ["otherVigorous", "dynamic", null, 7],
] as const satisfies ReadonlyArray<
  readonly [id: string, group: ExerciseGroup, code: string | null, met: number]
>;

export type ActivityId = (typeof ACTIVITIES)[number][0];

const ACTIVITY_BY_ID = new Map(ACTIVITIES.map((row) => [row[0] as string, row]));

/** Group and MET of an activity, or undefined for an id this version does not know. */
export function activityOf(id: string) {
  const row = ACTIVITY_BY_ID.get(id);

  return row && { group: row[1] as ExerciseGroup, met: row[3] as number };
}

/** Named by a speed, from before speed could be typed. Kept for old records, not offered anew. */
export const RETIRED_ACTIVITIES: readonly string[] = ["run8", "run10"];

/** How each way of covering ground is typed: km/h limits, metres in its pace, and what else fits. */
const SPEED = {
  walk: { range: [1, 8], per: 1000, hill: true, units: true },
  run: { range: [5, 25], per: 1000, hill: true, units: true },
  cycle: { range: [5, 60], per: 1000, hill: false, units: true },
  /* Rowing machines and pools only ever speak in pace, so there is no km/h to switch to. */
  row: { range: [6, 24], per: 500, hill: false, units: false },
  swim: { range: [1, 8], per: 100, hill: false, units: false },
} as const;
export type SpeedKind = keyof typeof SPEED;

/** Activities with a published figure for each speed. */
const SPEED_KIND: Partial<Record<ActivityId, SpeedKind>> = {
  walk: "walk",
  walkBrisk: "walk",
  hike: "walk",
  jog: "run",
  run: "run",
  cycle: "cycle",
  cycleFast: "cycle",
  row: "row",
  rowHard: "row",
  swim: "swim",
  swimFast: "swim",
};
export const MAX_INCLINE = 40;

/** What can be typed about the speed of an activity, or undefined when nothing can. */
export function speedRules(id: ActivityId) {
  const kind = SPEED_KIND[id];

  return kind && { kind, ...SPEED[kind] };
}

/** Oxygen used per metre on the flat, and per metre climbed. */
const MOVING = { walk: [0.1, 1.8], run: [0.2, 0.9] } as const;

/** 2024 Adult Compendium entries that name a speed or a power: [from, code, MET], fastest first. */
export const SPEED_BANDS = {
  /** Cycling on the road, from km/h. */
  cycle: [
    [32.2, "01060", 16.8],
    [25.7, "01050", 12],
    [22.5, "01040", 10],
    [19.3, "01030", 8],
    [16.1, "01020", 6.8],
    [12, "01019", 5.8],
    [0, "01018", 3.5],
  ],
  /** Rowing machine, from watts. */
  row: [
    [200, "02074", 14],
    [150, "02073", 11],
    [100, "02072", 7.5],
    [0, "02071", 5],
  ],
  /** Front crawl, from km/h. */
  swim: [
    [4.94, "18294", 14.5],
    [3.43, "18280", 10.5],
    [2.6, "18290", 8],
    [0, "18292", 5.8],
  ],
} as const;

/** Power on a rowing machine at a speed, by Concept2's formula. */
const rowingWatts = (kmh: number) => 2.8 / (3.6 / kmh) ** 3;

/** MET of an exercise: from its speed and incline when a speed was typed, else the usual value. */
export function metOf({ activity, kmh, incline = 0 }: Exercise): number {
  const kind = SPEED_KIND[activity];
  if (!kind || !kmh) return activityOf(activity)?.met ?? 0;
  if (kind === "walk" || kind === "run") {
    const [flat, climb] = MOVING[kind];
    const perMinute = (kmh * 1000) / 60;

    return (flat * perMinute + climb * perMinute * (incline / 100) + 3.5) / 3.5;
  }
  const effort = kind === "row" ? rowingWatts(kmh) : kmh;

  return SPEED_BANDS[kind].find(([from]) => effort >= from)![2];
}

/** Minutes and seconds to cover `per` metres. */
export function paceOf(kmh: number, per = 1000): { min: number; sec: number } {
  const seconds = Math.round((3.6 * per) / kmh);

  return { min: Math.floor(seconds / 60), sec: seconds % 60 };
}

/** Speed for a pace per `per` metres, or NaN when it is zero. */
export const kmhOf = (min: number, sec: number, per = 1000) =>
  (3.6 * per) / (min * 60 + sec || NaN);

/** Distance in km, or 0 when no speed was typed. */
export const kmOf = ({ kmh = 0, minutes }: Exercise) => (kmh * minutes) / 60;

/** Minutes to suggest for a number of strength sets, rest included. */
export const minutesForSets = (sets: number) => sets * 2;

/** Total minutes of a workout. */
export const minutesOf = (exercises: Exercise[]) =>
  exercises.reduce((sum, e) => sum + e.minutes, 0);

/**
 * Estimated extra energy used, (MET − 1) × kg × hours, or undefined without a weight. One MET is
 * what the body uses at rest, which the daily target already covers.
 */
export function burnOf(exercises: Exercise[], kg: number | undefined): number | undefined {
  if (!kg) return undefined;

  return round2(
    exercises.reduce((sum, e) => sum + (Math.max(0, metOf(e) - 1) * kg * e.minutes) / 60, 0),
  );
}

export type Session = Extract<HealthData, { k: "session" }>;

/**
 * Burn of a logged workout at the weight kept with it. A workout from before 10.1.0 kept the
 * burn with resting energy included, which gives that day's weight back. One logged with no
 * weight at all uses `fallbackKg`.
 */
export function sessionBurn(
  { exercises, kg, kcal }: Session,
  fallbackKg: number | undefined,
): number | undefined {
  if (kg || kcal === undefined) return burnOf(exercises, kg ?? fallbackKg);
  const metHours = exercises.reduce((sum, e) => sum + (metOf(e) * e.minutes) / 60, 0);

  return metHours ? burnOf(exercises, kcal / metHours) : kcal;
}

/* ---------- reminders ---------- */

/** What the server needs to send a template's reminders. It never carries a name. */
export type HealthReminder = {
  topic: "meal" | "workout";
  /** Local `HH:mm` times in order. */
  times: string[];
  schedule: DailySchedule[];
};

/** The readable half of a template, or null while its reminders are off. */
export function reminderColumn(data: HealthData): HealthReminder | null {
  if (data.k !== "mealTemplate" && data.k !== "workoutTemplate") return null;
  const { reminder } = data;
  const times =
    data.k === "mealTemplate"
      ? data.meals.flatMap((meal) => meal.time ?? []).sort()
      : data.time
        ? [data.time]
        : [];
  if (!reminder?.enabled || !times.length) return null;
  if (reminder.kind === "weekdays" && !reminder.weekdays?.length) return null;

  return {
    topic: data.k === "mealTemplate" ? "meal" : "workout",
    times,
    schedule: [
      {
        from: reminder.from,
        kind: reminder.kind,
        ...(reminder.kind === "weekdays" ? { weekdays: reminder.weekdays } : {}),
      },
    ],
  };
}

/**
 * Which of a template's reminder times are already covered on `day`: a meal time once anything
 * is logged for that meal, a workout time once a session from that template is logged.
 */
export function doneTimes(template: HealthRecord, records: HealthRecord[], day: string): string[] {
  const { data, id } = template;
  if (data.k === "mealTemplate") {
    const logged = new Set(
      recordsOf(records, "meal")
        .filter((r) => r.day === day)
        .map((r) => r.data.slot),
    );

    return data.meals.flatMap((m) => (m.time && logged.has(m.slot) ? m.time : [])).sort();
  }
  if (data.k !== "workoutTemplate" || !data.time) return [];

  return recordsOf(records, "session").some((r) => r.day === day && r.data.templateId === id)
    ? [data.time]
    : [];
}
