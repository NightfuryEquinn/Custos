import { notFound } from "@/api/lib/errors";
import { serializeDoc } from "@/api/lib/serialize";
import type { SessionVariables } from "@/api/middleware/session";
import { sessionAuth } from "@/api/middleware/session";
import { getCollections, getDb } from "@/db";
import { healthConsentSchema, updateConsentSchema } from "@/schemas/consent";
import { zValidator } from "@/api/lib/validator";
import { Hono } from "hono";
import { ObjectId } from "mongodb";

export const consentRoutes = new Hono<{ Variables: SessionVariables }>();

consentRoutes.use("*", sessionAuth);

/** Load or create the consent record for an account. */
async function getOrCreateConsent(accountId: string) {
  const { consent } = getCollections(getDb());
  const existing = await consent.findOne({ accountId });
  if (existing) return existing;

  const now = new Date();
  /* Upsert, not insert: two concurrent first loads would otherwise race the
     unique accountId index into E11000. */
  await consent.updateOne(
    { accountId },
    {
      $setOnInsert: {
        _id: new ObjectId(),
        accountId,
        createdAt: now,
        updatedAt: now,
      },
    },
    { upsert: true },
  );

  const created = await consent.findOne({ accountId });
  if (!created) throw new Error("Failed to create consent record");
  return created;
}

consentRoutes.get("/", async (c) => {
  const accountId = c.get("accountId");
  const record = await getOrCreateConsent(accountId);
  return c.json({ consent: serializeDoc(record) });
});

consentRoutes.patch("/", zValidator("json", updateConsentSchema), async (c) => {
  const accountId = c.get("accountId");
  const { analyticsOptedIn } = c.req.valid("json");
  const { consent } = getCollections(getDb());

  await getOrCreateConsent(accountId);

  const updated = await consent.findOneAndUpdate(
    { accountId },
    /* `optedIn` answered an older question about sharing data, so it never counts as this one. */
    { $set: { analyticsOptedIn, updatedAt: new Date() }, $unset: { optedIn: "" } },
    { returnDocument: "after" },
  );

  if (!updated) notFound("Consent record not found");
  return c.json({ consent: serializeDoc(updated) });
});

/** Agree to health data being stored. Separate from `analyticsOptedIn`: neither one turns the other on. */
consentRoutes.put("/health", zValidator("json", healthConsentSchema), async (c) => {
  const accountId = c.get("accountId");
  const { consent } = getCollections(getDb());
  const now = new Date();

  await getOrCreateConsent(accountId);

  const updated = await consent.findOneAndUpdate(
    { accountId },
    { $set: { healthVersion: c.req.valid("json").version, healthAt: now, updatedAt: now } },
    { returnDocument: "after" },
  );

  if (!updated) notFound("Consent record not found");
  return c.json({ consent: serializeDoc(updated) });
});

/**
 * Withdraw health consent and erase everything it covered. Consent goes first, so no other
 * device can add a row while the rest are being deleted; a repeat call finishes the job.
 */
consentRoutes.delete("/health", async (c) => {
  const accountId = c.get("accountId");
  const { consent, healthRecords } = getCollections(getDb());
  const now = new Date();

  await getOrCreateConsent(accountId);

  const updated = await consent.findOneAndUpdate(
    { accountId },
    { $set: { healthWithdrawnAt: now, updatedAt: now }, $unset: { healthVersion: "" } },
    { returnDocument: "after" },
  );
  await healthRecords.deleteMany({ accountId });

  if (!updated) notFound("Consent record not found");
  return c.json({ consent: serializeDoc(updated) });
});
