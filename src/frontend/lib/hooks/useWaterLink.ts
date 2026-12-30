import type { HealthState } from "@/frontend/lib/hooks/useHealth";
import type { NudgesState } from "@/frontend/lib/hooks/useNudges";
import { clientObjectId } from "@/frontend/lib/sync/object-id";
import { byDay, recordsOf, targetsFor, weightFor, type HealthRecord } from "@/lib/health";
import type { HealthChange } from "@/lib/workout-link";
import { useEffect, useMemo, useRef } from "react";

export type WaterState = ReturnType<typeof useWaterLink>["water"];

/** How long counts must hold before they are copied, so a run of taps is one write. */
const COPY_MS = 1500;

/** Water logged per day, in ml. Two devices can each make a record offline; the newest wins. */
const loggedIn = (records: HealthRecord[]): Record<string, number> =>
  Object.fromEntries(recordsOf(records, "water").map((r) => [r.day!, r.data.ml]));

/** Set what was drunk on some days, folding duplicate records into one. */
function waterChange(records: HealthRecord[], amounts: [day: string, ml: number][]) {
  const saved = byDay(recordsOf(records, "water"));
  const save: HealthRecord[] = [];
  const remove: string[] = [];
  for (const [day, ml] of amounts) {
    const [first, ...rest] = saved.get(day) ?? [];
    save.push({
      id: first?.id ?? clientObjectId(),
      day,
      at: new Date().toISOString(),
      data: { k: "water", ml },
    });
    remove.push(...rest.map((r) => r.id));
  }

  return { save, remove };
}

/** The automatic or typed water goal from the body profile, as a whole number of ml. */
function goalIn(records: HealthRecord[], today: string | null): number | undefined {
  if (!today) return undefined;
  const goal = targetsFor(
    recordsOf(records, "profile").at(-1)?.data,
    weightFor(records, today),
    Number(today.slice(0, 4)),
  ).water?.target;

  return goal && Math.round(goal);
}

/**
 * Water in Meals, with its optional link to one nudge. While linked the nudge holds the count, and
 * is copied into the health records, so unlinking keeps every past day.
 */
export function useWaterLink(nudges: NudgesState, health: HealthState) {
  const { records, today, allowed } = health;
  const nudge = allowed ? nudges.nudges.find((row) => row.water) : undefined;
  const logged = useMemo(() => loggedIn(records), [records]);
  const counts = useMemo(
    () => nudge && { ...nudge.history, [nudge.progress.day]: nudge.progress.count },
    [nudge],
  );
  const ready = allowed && health.ready && nudges.ready && nudges.settled;

  const latest = useRef(health);
  useEffect(() => {
    latest.current = health;
  });
  useEffect(() => {
    if (!ready || !counts) return;
    const timer = setTimeout(() => {
      const { allowed, current, change } = latest.current;
      if (!allowed) return;
      const saved = loggedIn(current());
      const behind = Object.entries(counts).filter(([day, ml]) => ml !== (saved[day] ?? 0));
      /* A copy that fails is tried again the next time either side changes or the app opens. */
      if (behind.length) void change(waterChange(current(), behind)).catch(() => {});
    }, COPY_MS);

    return () => clearTimeout(timer);
  }, [ready, counts, logged]);

  /** Save health records; a body profile that changes the water goal changes the nudge's too. */
  const change = async (wanted: HealthChange) => {
    const before = goalIn(health.current(), today);
    const saved = await health.change(wanted);
    const goal = goalIn(health.current(), today);
    if (nudge && goal && goal !== before) await nudges.saveNudge({ ...nudge, target: goal });

    return saved;
  };

  return {
    health: { ...health, change },
    water: {
      ready,
      nudge,
      /** The calculated or typed goal, before any change made to it in Nudge. */
      suggested: goalIn(records, today),
      goal: nudge?.target ?? goalIn(records, today),
      step: nudge?.step ?? 250,
      logged,
      on: (day: string) => (counts ? (counts[day] ?? logged[day]) : logged[day]) ?? 0,
      /** Add to one day, or take away with a negative amount. Never goes below zero. */
      add: async (day: string, amount: number) => {
        if (nudge) return nudges.recordCheckIn(nudge, amount, day);
        const ml = Math.max(0, (loggedIn(health.current())[day] ?? 0) + amount);
        await health.change(waterChange(health.current(), [[day, ml]]));
      },
    },
  };
}
