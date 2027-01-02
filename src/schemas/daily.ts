import { DAILY_KINDS, QUEST_SLOTS, QUEST_TEXT_MAX } from "@/lib/daily";
import { z } from "zod";
import { isoDateSchema } from "./common";
import { e2eeVersionSchema, encryptedPayloadSchema } from "./encryption";
import { objectIdSchema } from "./ids";

/**
 * A period key must be a real calendar day. Kept to routines on purpose: the shared
 * isoDateSchema also guards live expense and event writes and is left as it is.
 */
export const periodSchema = isoDateSchema.refine((day) => {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const at = new Date(Date.UTC(y, m - 1, d));

  return at.getUTCFullYear() === y && at.getUTCMonth() === m - 1 && at.getUTCDate() === d;
}, "Not a real calendar date");

const reminderSchema = z
  .object({
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    schedule: z
      .array(
        z.object({
          from: periodSchema,
          kind: z.enum(DAILY_KINDS),
          weekdays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
        }),
      )
      .min(1)
      .max(2),
    /** Days into the period; 30 is the 31st of a month. */
    day: z.number().int().min(0).max(30).optional(),
  })
  .nullable();

/**
 * Server-readable copy of a Reflections quest, sent only while the quest has a push on. The
 * notification body is plaintext, so picking Morning or Night is the consent point.
 */
const questSchema = z
  .object({
    slots: z
      .array(z.enum(QUEST_SLOTS))
      .min(1)
      .refine((slots) => new Set(slots).size === slots.length, "Slots must be different"),
    text: z.string().trim().min(1).max(QUEST_TEXT_MAX),
  })
  .nullable();

export const initDailyReminderSchema = z.object({
  reminder: reminderSchema,
  payload: encryptedPayloadSchema,
});

/** A routine: title, notes, recurrence and archive state all live inside the ciphertext. */
export const createDailyRoutineSchema = z.object({
  /** Optional client-minted id (offline write queue) — see expense.ts's `id`. */
  id: objectIdSchema.optional(),
  reminder: reminderSchema.optional(),
  quest: questSchema.optional(),
  enc: e2eeVersionSchema,
  payload: encryptedPayloadSchema,
});

export const updateDailyRoutineSchema = z.object({
  reminder: reminderSchema.optional(),
  quest: questSchema.optional(),
  enc: e2eeVersionSchema,
  payload: encryptedPayloadSchema,
});

/**
 * Set one routine's checkbox for one period. `period` is a calendar key (a day,
 * or the first day of a week, two weeks or a month) and stays in the clear so one row per routine and period
 * can be enforced; the done state is inside the ciphertext.
 */
export const putDailyCompletionSchema = z.object({
  /* Lower-cased so one routine can never appear under two spellings of its id. */
  routineId: objectIdSchema.transform((id) => id.toLowerCase()),
  period: periodSchema,
  reminderDone: z.boolean().optional(),
  enc: e2eeVersionSchema,
  payload: encryptedPayloadSchema,
});

export const initDailyCompletionReminderSchema = putDailyCompletionSchema
  .pick({ routineId: true, period: true, payload: true })
  .extend({ reminderDone: z.boolean() });
