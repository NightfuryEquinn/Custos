import { api, apiFetch } from "@/frontend/lib/api";
import {
  decodeDailyCompletion,
  decodeDailyRoutine,
  type DailyCompletionWire,
  type DailyRoutineWire,
} from "@/frontend/lib/crypto/codec";
import { ledgerKeyStore } from "@/frontend/lib/crypto/key-store";
import type { OutboxEntry } from "@/frontend/lib/sync/types";
import {
  QUEST_TEXT_MAX,
  type DailyRoutine,
  type DailyCompletion,
  currentPeriod,
} from "@/lib/daily";
import { zonedTodayIso } from "@/lib/recurring";
import { DEFAULT_TIMEZONE } from "@/lib/timezone";

function reminderColumns(routine: DailyRoutine, today: string) {
  if (routine.quest || routine.archivedOn || routine.reminder?.enabled === false) return null;
  const lastEffective = routine.schedule.findLastIndex((rule) => rule.from <= today);
  return {
    time: routine.reminder?.time || "19:00",
    ...(routine.reminder?.day ? { day: routine.reminder.day } : {}),
    schedule: routine.schedule.slice(Math.max(0, lastEffective)),
  };
}

/** What a quest's push says and when, or null once it is achieved or has no push on. */
function questColumn({ quest, title, notes, archivedOn }: DailyRoutine) {
  if (!quest?.slots.length || archivedOn) return null;
  const text = [title, notes].filter(Boolean).join("\n").slice(0, QUEST_TEXT_MAX);

  /* A cut can land inside an emoji; drop the half that is left. */
  return { slots: quest.slots, text: text.replace(/[\ud800-\udbff]$/, "") };
}

export async function dailyDispatchBody(
  entry: Pick<OutboxEntry, "entity" | "address" | "request">,
) {
  const key = ledgerKeyStore.require(entry.address);
  if (entry.entity === "dailyCompletion") {
    const wire = entry.request.body as DailyCompletionWire;
    const completion = await decodeDailyCompletion(wire, key);
    return { ...wire, reminderDone: completion.done };
  }
  const wire = entry.request.body as DailyRoutineWire;
  const routine = await decodeDailyRoutine(wire, key);
  const { user } = await api.users.me();
  return {
    ...wire,
    reminder: reminderColumns(routine, zonedTodayIso(user.timezone ?? DEFAULT_TIMEZONE)),
    quest: questColumn(routine),
  };
}

/** Conditional writes compare the ciphertext read on unlock, so a newer edit wins. */
export async function initializeDailyReminders(
  routineWires: DailyRoutineWire[],
  routines: DailyRoutine[],
  completionWires: DailyCompletionWire[],
  completions: DailyCompletion[],
) {
  if (!routineWires.some((wire) => !wire.reminderInitialized)) return;
  const { user } = await api.users.me();
  const today = zonedTodayIso(user.timezone ?? DEFAULT_TIMEZONE);
  const periods = new Map(
    completionWires.map((wire, index) => [
      `${wire.routineId}:${wire.period}`,
      { wire, done: completions[index]!.done },
    ]),
  );
  for (const [index, wire] of routineWires.entries()) {
    if (wire.reminderInitialized || !wire.payload) continue;
    const reminder = reminderColumns(routines[index]!, today);
    const period = currentPeriod(routines[index]!, today);
    const completion = period && periods.get(`${wire.id}:${period}`);
    if (
      reminder &&
      completion &&
      completion.wire.reminderDone === undefined &&
      completion.wire.payload
    ) {
      await apiFetch("/daily/completions/reminder", {
        method: "PUT",
        body: {
          routineId: wire.id,
          period,
          payload: completion.wire.payload,
          reminderDone: completion.done,
        },
      });
    }
    await apiFetch(`/daily/routines/${wire.id}/reminder`, {
      method: "PUT",
      body: { reminder, payload: wire.payload },
    });
  }
}
