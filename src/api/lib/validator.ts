import { zValidator as baseValidator } from "@hono/zod-validator";
import type { Context } from "hono";
import type { z } from "zod";

type ValidationResult = {
  success: boolean;
  error?: { issues: readonly Pick<z.core.$ZodIssue, "code" | "message">[] };
};

/**
 * Answer a rejected request with `{ error: string }`, the shape every other API error has.
 * The library default sends the validator's own object, which older clients print as
 * "[object Object]". Only messages written in our schemas are shown; Zod's own wording is not.
 */
function rejectInvalid(result: ValidationResult, c: Context) {
  if (result.success) return;
  const own = result.error?.issues.find((issue) => issue.code === "custom" && issue.message);

  return c.json({ error: own?.message ?? "Invalid request" }, 400);
}

/** `zValidator` with string errors. Routes use this instead of the library's export. */
export const zValidator = ((target: "json", schema: z.ZodType) =>
  baseValidator(target, schema, rejectInvalid)) as unknown as typeof baseValidator;
