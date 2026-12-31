import { toast } from "@/frontend/lib/feedback";
import type { DailyState } from "@/frontend/lib/hooks/useDaily";
import type { HealthState } from "@/frontend/lib/hooks/useHealth";
import type { NudgesState } from "@/frontend/lib/hooks/useNudges";
import type { CategoryIndex } from "@/frontend/lib/categories";
import { classifyTx } from "@/frontend/lib/stats";
import type { Expense } from "@/frontend/lib/types";
import { lifeScore, type LifeScore } from "@/lib/level";
import { t } from "@/lib/i18n";
import { useEffect, useMemo } from "react";

/** How long a level must hold before it is announced, so a list still filling in is not news. */
const SETTLE_MS = 1000;

/** Highest level this device has announced. `ledger:` keys are cleared with the other local data. */
const levelKey = (address: string) => `ledger:level:${address.toLowerCase()}`;

/** Say a level once, the first time it is reached. The first level seen here is only noted. */
function announce(address: string, level: number) {
  try {
    const seen = Number(localStorage.getItem(levelKey(address)) ?? 0);
    if (level <= seen) return;
    localStorage.setItem(levelKey(address), String(level));
    if (seen) toast(t("level.up", { n: level }));
  } catch {
    /* Storage unavailable: the dashboard still shows the level. */
  }
}

/**
 * The life level, or null until every source has loaded, so a half-loaded account never shows a
 * lower level than it has. Health records count only while the current notice is agreed to.
 */
export function useLifeScore(
  address: string,
  daily: DailyState,
  nudges: NudgesState,
  health: HealthState,
  /** Every wallet's full history, or null until it and the categories have loaded. */
  expenses: Expense[] | null,
  categories: CategoryIndex,
): LifeScore | null {
  const { routines, completions, quests, questCompletions, today, timeZone } = daily;
  const ready = daily.ready && nudges.ready && nudges.settled && health.ready;
  const savings = useMemo(
    () =>
      expenses?.flatMap((e) => {
        const kind = classifyTx(e, categories);
        if (kind !== "savings" && kind !== "withdrawal") return [];

        return {
          wallet: e.walletId,
          day: e.date,
          amount: kind === "savings" ? e.amount : -e.amount,
        };
      }),
    [expenses, categories],
  );
  const records = health.allowed ? health.records : undefined;

  const score = useMemo(
    () =>
      ready && savings && today && timeZone
        ? lifeScore(
            {
              routines,
              completions,
              quests,
              questCompletions,
              nudges: nudges.nudges,
              savings,
              health: records ?? [],
            },
            today,
            timeZone,
          )
        : null,
    [
      ready,
      today,
      timeZone,
      routines,
      completions,
      quests,
      questCompletions,
      nudges.nudges,
      savings,
      records,
    ],
  );

  const level = score?.level;
  useEffect(() => {
    if (!level) return;
    const timer = setTimeout(() => announce(address, level), SETTLE_MS);

    return () => clearTimeout(timer);
  }, [address, level]);

  return score;
}
