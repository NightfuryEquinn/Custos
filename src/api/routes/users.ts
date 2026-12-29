import { getClientIp } from "@/api/lib/auth";
import { confirmEmailCode, sendEmailCode } from "@/api/lib/email-verify";
import { refreshDailyTimezone } from "@/api/lib/daily-reminders";
import { refreshHealthTimezone } from "@/api/lib/health-reminders";
import { refreshNudgeTimezone } from "@/api/lib/nudges";
import { scheduleReflections } from "@/api/lib/reflections";
import { forbidden, notFound } from "@/api/lib/errors";
import { serializeDoc } from "@/api/lib/serialize";
import type { SessionVariables } from "@/api/middleware/session";
import { sessionAuth } from "@/api/middleware/session";
import { getCollections, getDb } from "@/db";
import { createUserSchema, emailCodeSchema, updateUserSchema } from "@/schemas/user";
import { zValidator } from "@/api/lib/validator";
import { Hono } from "hono";
import { ObjectId } from "mongodb";

export const usersRoutes = new Hono<{ Variables: SessionVariables }>();

usersRoutes.get("/me", sessionAuth, async (c) => {
  const accountId = c.get("accountId");
  const { users } = getCollections(getDb());
  const user = await users.findOne({ _id: new ObjectId(accountId) });
  if (!user) notFound("User not found");
  return c.json({ user: serializeDoc(user, { keepAddress: true }) });
});

usersRoutes.post("/", sessionAuth, zValidator("json", createUserSchema), async (c) => {
  const body = c.req.valid("json");
  const accountId = c.get("accountId");
  const { users } = getCollections(getDb());
  const sessionUser = await users.findOne({ _id: new ObjectId(accountId) });
  if (!sessionUser) notFound("User not found");
  if (body.address.toLowerCase() !== sessionUser.address) {
    forbidden("Address must match your signed-in session");
  }

  /* Auth verify already created this user — only update the session account. */
  const updated = await users.findOneAndUpdate(
    { _id: new ObjectId(accountId) },
    {
      $set: {
        codename: body.codename,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  );

  if (!updated) notFound("User not found");
  return c.json({ user: serializeDoc(updated, { keepAddress: true }) });
});

usersRoutes.patch("/me", sessionAuth, zValidator("json", updateUserSchema), async (c) => {
  const accountId = c.get("accountId");
  const body = c.req.valid("json");
  const { users } = getCollections(getDb());

  const updated = await users.findOneAndUpdate(
    { _id: new ObjectId(accountId) },
    { $set: { ...body, updatedAt: new Date() } },
    { returnDocument: "after" },
  );

  if (!updated) notFound("User not found");
  if (body.timezone !== undefined)
    await Promise.all([
      refreshDailyTimezone(accountId),
      refreshNudgeTimezone(accountId),
      refreshHealthTimezone(accountId),
    ]);
  if (body.timezone !== undefined || body.reflectTimes !== undefined)
    await scheduleReflections(accountId, true);
  return c.json({ user: serializeDoc(updated, { keepAddress: true }) });
});

/** Mail a confirmation code to the saved notification address. */
usersRoutes.post("/me/email-code", sessionAuth, async (c) => {
  await sendEmailCode(c.get("accountId"), getClientIp(c));

  return c.json({ ok: true });
});

usersRoutes.post(
  "/me/email-verify",
  sessionAuth,
  zValidator("json", emailCodeSchema),
  async (c) => {
    await confirmEmailCode(c.get("accountId"), c.req.valid("json").code);

    return c.json({ ok: true });
  },
);
