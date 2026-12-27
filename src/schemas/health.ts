import { MEAL_SLOTS } from "@/lib/health";
import { timesSpaced } from "@/lib/nudge";
import { z } from "zod";
import { periodSchema } from "./daily";
import { e2eeVersionSchema, encryptedPayloadSchema } from "./encryption";
import { objectIdSchema } from "./ids";

/** Up to one time per meal of the day, in order and far enough apart for the cron to tell apart. */
const timesSchema = z
  .array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/))
  .min(1)
  .max(MEAL_SLOTS.length)
  .refine(timesSpaced, "Reminder times must be at least 15 minutes apart");

const reminderDoneSchema = z.object({
  day: periodSchema,
  times: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).max(MEAL_SLOTS.length),
});

const reminderSchema = z.object({
  topic: z.enum(["meal", "workout"]),
  times: timesSchema,
  schedule: z
    .array(
      z.object({
        from: periodSchema,
        kind: z.enum(["daily", "weekdays"]),
        weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
      }),
    )
    .length(1),
});

/**
 * One health record of any type. What it is (food, meal, weight...) is inside the ciphertext;
 * the server only learns the day of a log and, while a reminder is on, when to send it.
 */
export const putHealthRecordSchema = z.object({
  day: periodSchema.optional(),
  enc: e2eeVersionSchema,
  payload: encryptedPayloadSchema,
  reminder: reminderSchema.nullable().optional(),
  reminderDone: reminderDoneSchema.nullable().optional(),
});

export type PutHealthRecord = z.infer<typeof putHealthRecordSchema>;

export const putHealthRecordsSchema = z.object({
  records: z
    .array(putHealthRecordSchema.extend({ id: objectIdSchema }))
    .min(1)
    .max(200),
});

export const healthReminderDoneSchema = reminderDoneSchema;
