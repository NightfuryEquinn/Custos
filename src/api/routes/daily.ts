import { awaitsReminder, dailyReminderColumns } from "@/api/lib/daily-reminders";
import { scheduleReflections } from "@/api/lib/reflections";
import { badRequest, notFound } from "@/api/lib/errors";
import { randomObjectId } from "@/api/lib/ids";
import { insertOwned } from "@/api/lib/insert-idempotent";
import { serializeDoc, serializeDocs } from "@/api/lib/serialize";
import type { SessionVariables } from "@/api/middleware/session";
import { sessionAuth } from "@/api/middleware/session";
import { getCollections, getDb } from "@/db";
import {
  createDailyRoutineSchema,
  initDailyReminderSchema,
  initDailyCompletionReminderSchema,
  putDailyCompletionSchema,
  updateDailyRoutineSchema,
} from "@/schemas/daily";
import { objectIdSchema } from "@/schemas/ids";
import { zValidator } from "@/api/lib/validator";
import { Hono } from "hono";
import { ObjectId } from "mongodb";

/** Rows in one page of history; about 700 KB. */
const COMPLETIONS_PAGE = 2000;

export const dailyRoutes = new Hono<{ Variables: SessionVariables }>();

dailyRoutes.use("*", sessionAuth);

/** Midnight UTC of a moment: completion timestamps keep the day, not the time of the tick. */
const dayOf = (at: Date) =>
  new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));

dailyRoutes.get("/routines", async (c) => {
  const accountId = c.get("accountId");
  const { dailyRoutines } = getCollections(getDb());
  const docs = await dailyRoutines.find({ accountId }).sort({ createdAt: 1 }).toArray();
  return c.json({
    routines: docs.map((doc) => ({
      ...serializeDoc(doc),
      reminderInitialized: doc.reminder !== undefined,
    })),
  });
});

dailyRoutes.post("/routines", zValidator("json", createDailyRoutineSchema), async (c) => {
  const accountId = c.get("accountId");
  const body = c.req.valid("json");
  const { dailyRoutines } = getCollections(getDb());
  const now = new Date();

  const { doc, created } = await insertOwned(dailyRoutines, {
    _id: body.id ? new ObjectId(body.id) : randomObjectId(),
    accountId,
    enc: body.enc,
    payload: body.payload,
    ...(body.reminder !== undefined ? await dailyReminderColumns(accountId, body.reminder) : {}),
    ...(body.quest ? { quest: body.quest } : {}),
    createdAt: now,
    updatedAt: now,
  });

  if (body.quest) await scheduleReflections(accountId);

  return c.json({ routine: serializeDoc(doc) }, created ? 201 : 200);
});

dailyRoutes.patch("/routines/:id", zValidator("json", updateDailyRoutineSchema), async (c) => {
  const accountId = c.get("accountId");
  const id = objectIdSchema.safeParse(c.req.param("id"));
  if (!id.success) notFound("Routine not found");

  const body = c.req.valid("json");
  const { dailyRoutines } = getCollections(getDb());
  const updated = await dailyRoutines.findOneAndUpdate(
    { _id: new ObjectId(id.data), accountId },
    {
      $set: {
        enc: body.enc,
        payload: body.payload,
        updatedAt: new Date(),
        ...(body.reminder !== undefined
          ? await dailyReminderColumns(accountId, body.reminder)
          : {}),
        ...(body.quest ? { quest: body.quest } : {}),
      },
      $unset: {
        ...(body.reminder === undefined
          ? { reminder: "" as const, nextReminderAt: "" as const }
          : {}),
        ...(body.quest ? {} : { quest: "" as const }),
      },
    },
    { returnDocument: "after" },
  );

  if (!updated) notFound("Routine not found");
  if (body.quest) await scheduleReflections(accountId);

  return c.json({ routine: serializeDoc(updated) });
});

/* Archiving keeps history and points; deleting an archived routine removes both, so its completions go with it. */
dailyRoutes.delete("/routines/:id", async (c) => {
  const accountId = c.get("accountId");
  const id = objectIdSchema.safeParse(c.req.param("id"));
  if (!id.success) notFound("Routine not found");

  const { dailyRoutines, dailyCompletions } = getCollections(getDb());
  const result = await dailyRoutines.deleteOne({ _id: new ObjectId(id.data), accountId });
  if (result.deletedCount === 0) notFound("Routine not found");

  /* Completions store the routine id lower-cased (see putDailyCompletionSchema). */
  await dailyCompletions.deleteMany({ accountId, routineId: id.data.toLowerCase() });

  return c.json({ ok: true });
});

dailyRoutes.get("/completions", async (c) => {
  const accountId = c.get("accountId");
  const { dailyCompletions } = getCollections(getDb());
  /* Apps before 11.6.0 do not ask for pages and expect the whole history in one answer. */
  if (c.req.query("paged") === undefined) {
    const docs = await dailyCompletions.find({ accountId }).sort({ period: 1 }).toArray();
    return c.json({ completions: serializeDocs(docs) });
  }

  const after = objectIdSchema.optional().safeParse(c.req.query("after"));
  if (!after.success) badRequest("Invalid history cursor");
  const docs = await dailyCompletions
    .find({ accountId, ...(after.data ? { _id: { $gt: new ObjectId(after.data) } } : {}) })
    .sort({ _id: 1 })
    .limit(COMPLETIONS_PAGE)
    .toArray();
  return c.json({
    completions: serializeDocs(docs),
    after: docs.length === COMPLETIONS_PAGE ? docs.at(-1)!._id.toHexString() : null,
  });
});

/**
 * Idempotent set-state: the unique (accountId, routineId, period) index keeps
 * one row, and the last accepted write wins. Replays and rapid toggles can
 * never create a second row, so a period can never be rewarded twice.
 */
dailyRoutes.put("/completions", zValidator("json", putDailyCompletionSchema), async (c) => {
  const accountId = c.get("accountId");
  const body = c.req.valid("json");
  const { dailyRoutines, dailyCompletions } = getCollections(getDb());

  const routine = await dailyRoutines.findOne({ _id: new ObjectId(body.routineId), accountId });
  if (!routine) notFound("Routine not found");

  const filter = { accountId, routineId: body.routineId, period: body.period };
  /* The server can see when a row was written; day granularity is all it needs to. */
  const now = dayOf(new Date());
  const reminderDone =
    body.reminderDone !== undefined &&
    (await awaitsReminder(accountId, routine.reminder, body.period))
      ? body.reminderDone
      : undefined;
  const set = {
    ...(reminderDone !== undefined ? { reminderDone } : {}),
    enc: body.enc,
    payload: body.payload,
    updatedAt: now,
  };

  let doc;
  try {
    doc = await dailyCompletions.findOneAndUpdate(
      filter,
      {
        $set: set,
        ...(reminderDone === undefined ? { $unset: { reminderDone: "" } } : {}),
        $setOnInsert: { _id: randomObjectId(), createdAt: now },
      },
      { upsert: true, returnDocument: "after" },
    );
  } catch (err) {
    /* Two first writes for the same period raced: the unique index let one insert win,
       so apply this one as a plain update to the row that now exists. */
    if ((err as { code?: number }).code !== 11000) throw err;
    doc = await dailyCompletions.findOneAndUpdate(
      filter,
      { $set: set, ...(reminderDone === undefined ? { $unset: { reminderDone: "" } } : {}) },
      { returnDocument: "after" },
    );
  }

  if (!doc) throw new Error("Failed to save completion");
  return c.json({ completion: serializeDoc(doc) });
});

dailyRoutes.put(
  "/routines/:id/reminder",
  zValidator("json", initDailyReminderSchema),
  async (c) => {
    const accountId = c.get("accountId");
    const id = objectIdSchema.safeParse(c.req.param("id"));
    if (!id.success) notFound("Routine not found");
    const { payload, reminder } = c.req.valid("json");
    await getCollections(getDb()).dailyRoutines.updateOne(
      { _id: new ObjectId(id.data), accountId, payload, reminder: { $exists: false } },
      { $set: await dailyReminderColumns(accountId, reminder) },
    );
    return c.json({ ok: true });
  },
);

dailyRoutes.put(
  "/completions/reminder",
  zValidator("json", initDailyCompletionReminderSchema),
  async (c) => {
    const { routineId, period, payload, reminderDone } = c.req.valid("json");
    const accountId = c.get("accountId");
    const { dailyRoutines, dailyCompletions } = getCollections(getDb());
    const routine = await dailyRoutines.findOne(
      { _id: new ObjectId(routineId), accountId },
      { projection: { reminder: 1 } },
    );
    if (!(await awaitsReminder(accountId, routine?.reminder, period))) return c.json({ ok: true });
    await dailyCompletions.updateOne(
      {
        accountId,
        routineId,
        period,
        payload,
        reminderDone: { $exists: false },
      },
      { $set: { reminderDone } },
    );
    return c.json({ ok: true });
  },
);
