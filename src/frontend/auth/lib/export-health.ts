import { buildCsv, downloadCsv } from "@/frontend/auth/lib/csv";
import { round2 } from "@/lib/health";
import type { DayFacts } from "@/lib/progress";

const HEADER = [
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

/** One row for each logged day. A blank cell means nothing was logged to work the figure out. */
export function buildHealthCsv(days: DayFacts[]) {
  return buildCsv(
    HEADER,
    days.map((d) => [
      d.day,
      ...[
        d.workouts,
        d.minutes,
        d.groups.strength,
        d.groups.dynamic,
        d.groups.aerobic,
        d.km,
        d.burned,
        d.eaten,
        d.protein,
        d.water,
        d.weight,
      ].map((n) => (n === undefined ? "" : round2(n))),
    ]),
  );
}

/** Save the health figures as a CSV file. It is not encrypted. */
export function downloadHealthCsv(days: DayFacts[]) {
  const date = new Date().toISOString().slice(0, 10);
  downloadCsv(`ledger-health-${date}.csv`, buildHealthCsv(days));
}
