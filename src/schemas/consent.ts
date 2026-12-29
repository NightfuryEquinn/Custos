import { z } from "zod";
import { HEALTH_NOTICE_VERSION } from "@/lib/legal";
import { accountIdSchema } from "./common";

const consentSchema = z.object({
  accountId: accountIdSchema,
  /** Visit and speed statistics (Vercel). Absent = never asked, which counts as no. */
  analyticsOptedIn: z.boolean().optional(),
  /** Health data notice this account agreed to; absent = never agreed, or withdrawn. */
  healthVersion: z.string().optional(),
  healthAt: z.coerce.date().optional(),
  /** Kept after a withdrawal, as proof of when it happened. */
  healthWithdrawnAt: z.coerce.date().optional(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

export const updateConsentSchema = z.object({
  analyticsOptedIn: z.boolean(),
});

/** Explicit opt-in to health data, given for one exact version of the notice by an adult. */
export const healthConsentSchema = z.object({
  version: z
    .string()
    .refine(
      (version) => version === HEALTH_NOTICE_VERSION,
      "Hushkeibo has been updated. Close every Hushkeibo tab, reopen it, then accept again.",
    ),
  adult: z.literal(true),
});

export type Consent = z.infer<typeof consentSchema>;
