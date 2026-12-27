import { conflict, notFound } from "@/api/lib/errors";
import { nextHealthReminder } from "@/api/lib/health-reminders";
import { accountTimezone } from "@/api/lib/nudges";
import { serializeDoc } from "@/api/lib/serialize";
import { zValidator } from "@/api/lib/validator";
import type { SessionVariables } from "@/api/middleware/session";
import { sessionAuth } from "@/api/middleware/session";
import { getCollections, getDb } from "@/db";
import { zonedTodayIso } from "@/lib/recurring";
import { healthReminderDoneSchema, putHealthRecordSchema } from "@/schemas/health";
import { objectIdSchema } from "@/schemas/ids";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { ObjectId } from "mongodb";

const PAGE = 500;

/** Encrypted foods, meals, weights, sessions, templates and the body profile, in one shape. */
export const healthRecordsRoutes = new Hono<{ Variables: SessionVariables }>();

healthRecordsRoutes.use("*", sessionAuth);
healthRecordsRoutes.use("*", async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
});

/** Whether the account currently agrees to Custos storing its health data. */
async function hasHealthConsent(accountId: string): Promise<boolean> {
  const { consent } = getCollections(getDb());

  return !!(await consent.findOne({ accountId }, { projection: { healthVersion: 1 } }))
    ?.healthVersion;
}

/**
 * 412, not 403: the offline queue pauses every kind of write on a 403, while this must fail
 * only the health write and let money and schedule changes keep syncing.
 */
function consentRequired(): never {
  throw new HTTPException(412, { message: "Health data is off for this account" });
}

/** The id in the path, or a 404 for anything that is not one. */
function pathId(value: string): ObjectId {
  const id = objectIdSchema.safeParse(value);
  if (!id.success) notFound("Health record not found");

  return new ObjectId(id.data);
}

/* ponytail: the app loads every record; about three years of heavy logging before it is worth
   loading logs by date range instead. */
healthRecordsRoutes.get("/", async (c) => {
  const accountId = c.get("accountId");
  if (!(await hasHealthConsent(accountId))) return c.json({ records: [], after: null });
  const after = c.req.query("after");
  const { healthRecords } = getCollections(getDb());
  const docs = await healthRecords
    .find({ accountId, ...(after ? { _id: { $gt: pathId(after) } } : {}) })
    .sort({ _id: 1 })
    .limit(PAGE)
    .toArray();

  return c.json({
    records: docs.map(({ nextReminderAt: _next, ...doc }) => serializeDoc(doc)),
    after: docs.length === PAGE ? docs.at(-1)!._id.toHexString() : null,
  });
});

/** Create or replace a record. Idempotent, so a replayed offline write lands once. */
healthRecordsRoutes.put("/:id", zValidator("json", putHealthRecordSchema), async (c) => {
  const accountId = c.get("accountId");
  const _id = pathId(c.req.param("id"));
  const { day, enc, payload, reminder, reminderDone } = c.req.valid("json");
  if (!(await hasHealthConsent(accountId))) consentRequired();

  const { healthRecords } = getCollections(getDb());
  /* The server sees when a row is written; the day is all it needs to keep. */
  const today = new Date(new Date().toISOString().slice(0, 10));
  const zone = reminder ? await accountTimezone(accountId) : "";
  const done = reminder && reminderDone?.day === zonedTodayIso(zone) ? reminderDone : null;

  try {
    await healthRecords.updateOne(
      { _id, accountId },
      {
        $set: {
          enc,
          payload,
          updatedAt: today,
          ...(day ? { day } : {}),
          ...(reminder
            ? { reminder, nextReminderAt: nextHealthReminder(reminder, zone, new Date()) }
            : {}),
          ...(done ? { reminderDone: done } : {}),
        },
        $unset: {
          ...(day ? {} : { day: "" }),
          ...(reminder ? {} : { reminder: "", nextReminderAt: "" }),
          ...(done ? {} : { reminderDone: "" }),
        },
        $setOnInsert: { createdAt: today },
      },
      { upsert: true },
    );
  } catch (err) {
    /* The id belongs to another account, or two first writes raced: the retry settles the race. */
    if ((err as { code?: number }).code === 11000) conflict("Duplicate id");
    throw err;
  }

  /* Withdrawing clears consent first and then deletes every row. A write that passed the check
     above just before that must not leave a row behind. */
  if (!(await hasHealthConsent(accountId))) {
    await healthRecords.deleteOne({ _id, accountId });
    consentRequired();
  }

  return c.json({ ok: true });
});

/** Say which of today's reminders on a template are already logged, so they are not sent. */
healthRecordsRoutes.put(
  "/:id/reminder-done",
  zValidator("json", healthReminderDoneSchema),
  async (c) => {
    const accountId = c.get("accountId");
    const done = c.req.valid("json");
    if (done.day !== zonedTodayIso(await accountTimezone(accountId))) return c.json({ ok: true });

    /* Only a template with a reminder on has anything to hold back; otherwise nothing is kept. */
    await getCollections(getDb()).healthRecords.updateOne(
      { _id: pathId(c.req.param("id")), accountId, reminder: { $type: "object" } },
      { $set: { reminderDone: done } },
    );

    return c.json({ ok: true });
  },
);

healthRecordsRoutes.delete("/:id", async (c) => {
  const { healthRecords } = getCollections(getDb());
  const { deletedCount } = await healthRecords.deleteOne({
    _id: pathId(c.req.param("id")),
    accountId: c.get("accountId"),
  });
  if (!deletedCount) notFound("Health record not found");

  return c.json({ ok: true });
});
