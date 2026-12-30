import { z } from "zod";
import { AUTH_BRAND } from "@/lib/auth-message";
import { walletAddressSchema } from "./common";

export const authChallengeSchema = z.object({
  address: walletAddressSchema,
  /** Sent from 11.0.0 on; absent means the app only accepts the old name. */
  brand: z.literal(AUTH_BRAND).optional(),
});

export const authVerifySchema = z.object({
  address: walletAddressSchema,
  message: z.string().min(1).max(4096),
  signature: z
    .string()
    .max(4096)
    .regex(/^0x[a-fA-F0-9]+$/, "Invalid signature"),
});
