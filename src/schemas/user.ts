import { timesSpaced } from "@/lib/nudge";
import { NOTIFY_CHANNELS } from "@/lib/notify-channel";
import { isValidTimezone } from "@/lib/timezone";
import { z } from "zod";
import { walletAddressSchema } from "./common";

const timezoneSchema = z
  .string()
  .min(1)
  .refine(isValidTimezone, { message: "Invalid IANA timezone" });

const hhmmSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be HH:mm");
const reflectTimesSchema = z
  .object({ morning: hhmmSchema, night: hhmmSchema })
  .refine(
    ({ morning, night }) => timesSpaced([morning, night]),
    "Night must be at least 15 minutes after morning",
  );

const userSchema = z.object({
  address: walletAddressSchema,
  codename: z.string().min(1).max(64),
  notifyEmail: z.string().email().optional().or(z.literal("")),
  /* The last address confirmed with a code. Mail goes out only while it equals notifyEmail,
     so changing the address needs no reset here. Server-only, as is the pending code. */
  verifiedEmail: z.string().optional(),
  emailVerify: z
    .object({ email: z.string(), hash: z.string(), expiresAt: z.date(), attempts: z.number() })
    .optional(),
  /* IANA timezone for interpreting event times and email reminders. */
  timezone: timezoneSchema.optional(),
  /* Global kill-switch for all reminder emails (default: enabled). */
  emailRemindersEnabled: z.boolean().optional(),
  /* Budget-near-limit emails (default: enabled when notifyEmail is set). */
  budgetAlertsEnabled: z.boolean().optional(),
  /* Where event reminders and budget alerts go. Undefined means never asked: every
     available channel stays on and the app offers the choice once per launch. */
  notifyChannel: z.enum(NOTIFY_CHANNELS).optional(),
  /* When Reflections pushes a quest; undefined means the default times. */
  reflectTimes: reflectTimesSchema.optional(),
  /* Next Reflections push, moved on by the cron. Server-only, null while no quest has a push on. */
  reflectNextAt: z.date().nullable().optional(),
  /* Last authenticated activity (login or session renew); used for stale-account purge. */
  lastSeenAt: z.coerce.date().optional(),
  /* Set only by scripts/grant-supporter.ts — never client-writable (not in
     updateUserSchema). Purely a thank-you chip beside the codename; it gates
     nothing. */
  supporterSince: z.coerce.date().optional(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

export const createUserSchema = z.object({
  address: walletAddressSchema,
  codename: z.string().min(1).max(64),
});

export const updateUserSchema = z
  .object({
    codename: z.string().min(1).max(64).optional(),
    notifyEmail: z.string().email().optional().or(z.literal("")),
    timezone: timezoneSchema.optional(),
    emailRemindersEnabled: z.boolean().optional(),
    budgetAlertsEnabled: z.boolean().optional(),
    notifyChannel: z.enum(NOTIFY_CHANNELS).optional(),
    reflectTimes: reflectTimesSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

export const emailCodeSchema = z.object({
  code: z.string().regex(/^\d{6}$/),
});

export type User = z.infer<typeof userSchema>;
