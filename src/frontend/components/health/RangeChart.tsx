import { MoMBars, TipLine } from "@/frontend/charts";
import { RangePicker, rangeText } from "@/frontend/components/DateTimePicker";
import { dayLabel, fmtNumber, monthLabel } from "@/frontend/lib/data";
import { useT } from "@/frontend/lib/hooks/useT";
import { PRESETS, rangeDays, type healthProgress, type Preset, type Range } from "@/lib/progress";
import { useState } from "react";

type Progress = ReturnType<typeof healthProgress>;
type Bar = Progress["bars"][number];

const DAY = /^\d{4}-\d\d-\d\d$/;

/** A stored range, or null when it is missing or does not read as one. */
function readRange(key: string): Range | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null") as Range | null;
    if (typeof value === "string") return PRESETS.includes(value) ? value : null;

    return value && DAY.test(value.from) && DAY.test(value.to) && value.from <= value.to
      ? { from: value.from, to: value.to }
      : null;
  } catch {
    return null;
  }
}

/** The dates one graph shows, remembered on this device. */
export function useRange(
  graph: "meals" | "exercise" | "weight" | "progress" | "daily",
  initial: Preset,
) {
  const key = `hushkeibo:range:${graph}`;
  const [range, setRange] = useState<Range>(() => readRange(key) ?? initial);

  /** Show other dates, and keep them for the next visit where storage allows it. */
  const pick = (next: Range) => {
    setRange(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* Private windows can refuse storage; the graph still changes. */
    }
  };

  return [range, pick] as const;
}

/** A graph's heading with the dates it covers, and the button that changes them. */
export function RangeHead({
  title,
  range,
  today,
  earliest,
  onChange,
}: {
  title: string;
  range: Range;
  today: string;
  /** First day that can be picked; a range that starts sooner is shown from here. */
  earliest?: string;
  onChange: (range: Range) => void;
}) {
  const { from, to } = rangeDays(range, today, earliest);

  return (
    <div className="panel-head range-head">
      <div>
        <h2>{title}</h2>
        <p className="fld-hint">{rangeText(from, to)}</p>
      </div>
      <RangePicker value={range} today={today} earliest={earliest} onChange={onChange} />
    </div>
  );
}

/** Bars of one figure over a range, with the figures in words for a hover and a screen reader. */
function RangeBars({
  progress: { bars, unit },
  figure,
  name,
  format,
  note,
  budget,
  activeKey = bars.at(-1)!.key,
  onSelect,
}: {
  progress: Progress;
  figure: (bar: Bar) => number | undefined;
  name: string;
  format: (n: number) => string;
  /** What a bar longer than a day stands for. */
  note: "average" | "total";
  budget?: number;
  activeKey?: string;
  onSelect?: (key: string) => void;
}) {
  const t = useT();
  if (bars.every((bar) => figure(bar) === undefined))
    return <p className="dm-lead">{t("range.none")}</p>;

  /** A bar's figure in words. */
  const text = (bar: Bar) => {
    const n = figure(bar);

    return n === undefined ? t("pg.nothing") : format(n);
  };
  /** A bar's dates: its day, its week or its month. */
  const dates = (bar: Bar) =>
    unit === "month"
      ? monthLabel(bar.key.slice(0, 7), true)
      : bar.key === bar.to
        ? dayLabel(bar.key)
        : `${dayLabel(bar.key)} – ${dayLabel(bar.to)}`;

  return (
    <>
      <MoMBars
        months={bars.map((bar) => ({
          key: bar.key,
          label: unit === "month" ? monthLabel(bar.key.slice(0, 7)) : dayLabel(bar.key),
          title: dates(bar),
          spent: figure(bar) ?? 0,
        }))}
        accent="var(--accent)"
        activeKey={activeKey}
        budget={budget}
        onSelect={unit === "day" ? onSelect : undefined}
        tip={(key) => <TipLine name={name} value={text(bars.find((bar) => bar.key === key)!)} />}
        label={bars.map((bar) => `${dates(bar)} ${text(bar)}`).join(t("common.listSeparator"))}
      />
      {unit === "day" ? null : <p className="fld-hint">{t(`range.${note}.${unit}`)}</p>}
    </>
  );
}

/** Calories eaten over a range, with the target as a dashed line. */
export function MealBars({
  target,
  ...props
}: {
  progress: Progress;
  target?: number;
  activeKey?: string;
  onSelect?: (key: string) => void;
}) {
  const t = useT();

  return (
    <RangeBars
      {...props}
      figure={(bar) => bar.eaten}
      name={t("meals.eaten")}
      format={(n) => t("health.kcal", { n: fmtNumber(n) })}
      note="average"
      budget={target}
    />
  );
}

/** Calories burned over a range, or minutes when there was no weight to work them out from. */
export function ExerciseBars({ progress }: { progress: Progress }) {
  const t = useT();
  const byKcal = progress.now.burned !== undefined;

  return (
    <RangeBars
      progress={progress}
      figure={(bar) => (byKcal ? bar.burned : bar.minutes || undefined)}
      name={t(byKcal ? "meals.burned" : "ex.minutesLabel")}
      format={(n) => t(byKcal ? "health.kcal" : "health.minutes", { n: fmtNumber(n) })}
      note="total"
    />
  );
}
