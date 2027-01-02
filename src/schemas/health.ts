import { z } from "zod";
import { periodSchema } from "./daily";
import { e2eeVersionSchema, encryptedPayloadSchema } from "./encryption";
import { objectIdSchema } from "./ids";

/**
 * One health record of any type. What it is (food, meal, weight...) is inside the ciphertext;
 * the server only learns the day of a log. Reminders sent by apps before 11.8.0 are ignored.
 */
export const putHealthRecordSchema = z.object({
  day: periodSchema.optional(),
  enc: e2eeVersionSchema,
  payload: encryptedPayloadSchema,
});

export type PutHealthRecord = z.infer<typeof putHealthRecordSchema>;

export const putHealthRecordsSchema = z.object({
  records: z
    .array(putHealthRecordSchema.extend({ id: objectIdSchema }))
    .min(1)
    .max(200),
});
