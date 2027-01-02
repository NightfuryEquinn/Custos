import { getCollections, getDb } from "@/db";
import { DEFAULT_REFLECT_TIMES, QUEST_SLOTS, type QuestSlot } from "@/lib/daily";
import { nextDailyReminder } from "@/lib/daily-reminder";
import { NUDGE_STALE_MS } from "@/lib/nudge";
import { zonedTodayIso } from "@/lib/recurring";
import { DEFAULT_TIMEZONE } from "@/lib/timezone";
import type { User } from "@/schemas/user";
import { ObjectId } from "mongodb";
import { pushConfigured, sendPushToAccount } from "./push";
import { mapPool } from "./map-pool";

const TITLES: Record<QuestSlot, string> = {
  morning: "Morning Reflection",
  night: "Night Reflection",
};

type Clock = Pick<User, "timezone" | "reflectTimes">;

/** The first of the given slots at or after `from`, in the account's own times and timezone. */
function nextReflection(user: Clock, from: Date, slots: readonly QuestSlot[] = QUEST_SLOTS) {
  const times = user.reflectTimes ?? DEFAULT_REFLECT_TIMES;
  const zone = user.timezone ?? DEFAULT_TIMEZONE;
  const schedule = [{ from: "2000-01-01", kind: "daily" as const }];
  const next = slots.flatMap(
    (slot) => nextDailyReminder({ time: times[slot], schedule }, zone, from) ?? [],
  );

  return next.length ? new Date(Math.min(...next.map(Number))) : null;
}

/** Set the account's next Reflections push. `restart` moves one that is already set. */
export async function scheduleReflections(accountId: string, restart = false) {
  const { users } = getCollections(getDb());
  const _id = new ObjectId(accountId);
  const user = await users.findOne({ _id }, { projection: { timezone: 1, reflectTimes: 1 } });
  if (!user) return;

  await users.updateOne(
    { _id, reflectNextAt: restart ? { $type: "date" } : { $not: { $type: "date" } } },
    { $set: { reflectNextAt: nextReflection(user, new Date()) } },
  );
}

/**
 * Send one quest to every account whose morning or night time has come. The account is claimed
 * by moving `reflectNextAt` with the old value as the filter, so overlapping passes never send
 * twice. Quests take turns by day, and night starts one further along, so a quest set to both
 * is not repeated the same day while there is another to show.
 */
export async function processDueReflections(now = new Date()) {
  if (!pushConfigured()) return { due: 0, sent: 0, skipped: 0 };

  const { users, dailyRoutines } = getCollections(getDb());
  const due = await users
    .find({ reflectNextAt: { $type: "date", $lte: now } })
    .sort({ reflectNextAt: 1 })
    .limit(200)
    .toArray();

  const outcomes = await mapPool(due, 5, async (user) => {
    const at = user.reflectNextAt!;
    const accountId = user._id.toHexString();
    const quests = await dailyRoutines
      .find({ accountId, quest: { $type: "object" } }, { projection: { quest: 1 } })
      .sort({ _id: 1 })
      .toArray();

    const claim = await users.updateOne(
      { _id: user._id, reflectNextAt: at },
      { $set: { reflectNextAt: quests.length ? nextReflection(user, new Date(+now + 1)) : null } },
    );
    if (!claim.modifiedCount) return false;
    if (!quests.length) {
      /* A quest saved between the read and the claim saw a time already set and left it alone. */
      if (await dailyRoutines.findOne({ accountId, quest: { $type: "object" } }))
        await scheduleReflections(accountId);
      return false;
    }
    if (now.getTime() - at.getTime() > NUDGE_STALE_MS) return false;

    const slot = QUEST_SLOTS.find((name) => +(nextReflection(user, at, [name]) ?? 0) === +at);
    const turn = quests.filter(({ quest }) => slot && quest!.slots.includes(slot));
    if (!slot || !turn.length) return false;

    const day = Date.parse(zonedTodayIso(user.timezone ?? DEFAULT_TIMEZONE, at)) / 86_400_000;
    const { quest } = turn[(day + QUEST_SLOTS.indexOf(slot)) % turn.length]!;
    const push = await sendPushToAccount(accountId, {
      title: TITLES[slot],
      body: quest!.text,
      tag: `reflection|${slot}`,
      url: "/#reflections",
    });

    return push.sent > 0;
  });

  const sent = outcomes.filter(Boolean).length;

  return { due: due.length, sent, skipped: due.length - sent };
}
