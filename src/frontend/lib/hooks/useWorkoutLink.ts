import { toast } from "@/frontend/lib/feedback";
import type { DailyState } from "@/frontend/lib/hooks/useDaily";
import type { HealthState } from "@/frontend/lib/hooks/useHealth";
import { useT } from "@/frontend/lib/hooks/useT";
import { clientObjectId } from "@/frontend/lib/sync/object-id";
import { currentPeriod, type DailyRoutine } from "@/lib/daily";
import { planHealthChange, planTick, type HealthChange } from "@/lib/workout-link";
import { useEffect, useRef } from "react";

/**
 * Routine and Exercise with their link applied: every page writes through these, so a workout and
 * its routine agree wherever the change was made. Restoring a backup uses its own writes, which
 * must not log anything twice.
 */
export function useWorkoutLink(daily: DailyState, health: HealthState) {
  const t = useT();
  const latest = useRef({ daily, health });
  useEffect(() => {
    latest.current = { daily, health };
  });

  /* One at a time: a tick and an untick in quick succession must each see the other's result. */
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const inTurn = <T>(run: () => Promise<T>): Promise<T> => {
    const next = queue.current.then(run, run);
    queue.current = next.catch(() => {});

    return next;
  };

  /** Everything the rules read, or null while either side cannot be written. */
  const linkState = () => {
    const { daily, health } = latest.current;
    if (!health.allowed || !health.ready || !daily.ready || !daily.today) return null;

    return {
      records: health.current(),
      routines: daily.routines,
      completions: daily.completions,
      today: daily.today,
    };
  };

  /** Set the check-ins a workout stands for, without logging anything for them again. */
  const setChecks = async (checks: { id: string; done: boolean }[], routines: DailyRoutine[]) => {
    for (const { id, done } of checks) {
      const [routineId, period] = id.split(":") as [string, string];
      const routine = routines.find((r) => r.id === routineId);
      if (!routine) continue;
      /* The workout is saved by now, so a check-in that fails must not report it as lost. */
      await latest.current.daily
        .setHistoricalDone({ routine, period, done })
        .catch(() => toast(t("daily.updateFailed")));
    }
  };

  /** Save or delete health records, then bring the linked routines in line. */
  const change = (wanted: HealthChange) =>
    inTurn(async () => {
      const state = linkState();
      if (!state) return latest.current.health.change(wanted);
      const plan = planHealthChange(wanted, state);
      const saved = await latest.current.health.change(plan.change);
      await setChecks(plan.checks, state.routines);

      return saved;
    });

  /** Log or take back the workout behind a check-in that has just been set. */
  const followTick = async (routine: DailyRoutine, period: string | null, done: boolean) => {
    const state = linkState();
    if (!state || !period) return;
    const log = { id: clientObjectId(), at: new Date().toISOString() };
    const plan = planTick({ routine, period, done }, state, log);
    try {
      if (plan.change) await latest.current.health.change(plan.change);
      await setChecks(plan.checks, state.routines);
    } catch {
      /* The check-in itself is saved, so it must not be reported as failed. */
      toast(t("link.failed"));
    }
    if (plan.kept) toast(t("link.kept"));
  };

  return {
    daily: {
      ...daily,
      setDone: (routine: DailyRoutine, done: boolean, expectedPeriod?: string) =>
        inTurn(async () => {
          const { daily } = latest.current;
          const saved = await daily.setDone(routine, done, expectedPeriod);
          await followTick(
            routine,
            expectedPeriod ?? (daily.today && currentPeriod(routine, daily.today)),
            done,
          );

          return saved;
        }),
      setHistoricalDone: (args: { routine: DailyRoutine; period: string; done: boolean }) =>
        inTurn(async () => {
          const saved = await latest.current.daily.setHistoricalDone(args);
          await followTick(args.routine, args.period, args.done);

          return saved;
        }),
    },
    health: { ...health, change },
  };
}
