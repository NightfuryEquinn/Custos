import {
  SESSION_TTL_MS,
  buildAuthMessage,
  clearSessionCookie,
  generateNonce,
  generateToken,
  getClientIp,
  getRequestUri,
  getUserAgent,
  hashToken,
  parseDeviceLabel,
  readDeviceId,
  readSessionToken,
  setDeviceCookie,
  setSessionCookie,
  verifyAuthSignature,
} from "@/api/lib/auth";
import { dropSessionPush } from "@/api/lib/push";
import { badRequest, forbidden, notFound, unauthorized } from "@/api/lib/errors";
import { authChallengeRateLimit, authVerifyRateLimit } from "@/api/middleware/rate-limit";
import type { SessionVariables } from "@/api/middleware/session";
import { sessionAuth } from "@/api/middleware/session";
import type { SessionDocument } from "@/db/collections";
import { getCollections, getDb } from "@/db";
import { purgeAccount } from "@/db/purge-account";
import { authChallengeSchema, authVerifySchema } from "@/schemas/auth";
import { objectIdSchema } from "@/schemas/common";
import { zValidator } from "@/api/lib/validator";
import { getAddress } from "ethers";
import { Hono } from "hono";
import { ObjectId, type Filter } from "mongodb";

export const authRoutes = new Hono<{ Variables: SessionVariables }>();

/**
 * Session ownership filter: prefer accountId, also match legacy address-only rows.
 */
function sessionOwnershipFilter(accountId: string, address?: string): Filter<SessionDocument> {
  if (!address) return { accountId };
  return { $or: [{ accountId }, { address }, { address: address.toLowerCase() }] };
}

/** Atomically use up a challenge so concurrent or repeated requests cannot reuse it. */
async function claimNonce(address: string, message: string, now: Date): Promise<void> {
  const { authNonces } = getCollections(getDb());
  const nonceDoc = await authNonces.findOneAndUpdate(
    { address, message, usedAt: { $exists: false }, expiresAt: { $gt: now } },
    { $set: { usedAt: now } },
  );

  if (!nonceDoc) badRequest("Sign-in challenge expired or invalid. Request a new one.");
}

authRoutes.post(
  "/challenge",
  authChallengeRateLimit,
  zValidator("json", authChallengeSchema),
  async (c) => {
    const { address, brand } = c.req.valid("json");
    const normalized = getAddress(address).toLowerCase();
    const nonce = generateNonce();
    const uri = getRequestUri(c);
    const message = buildAuthMessage(normalized, nonce, uri, !brand);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60_000);

    const { authNonces } = getCollections(getDb());
    await authNonces.insertOne({
      _id: new ObjectId(),
      address: normalized,
      nonce,
      message,
      expiresAt,
      createdAt: now,
    });

    return c.json({ message, nonce, expiresAt: expiresAt.toISOString(), uri });
  },
);

authRoutes.post("/verify", authVerifyRateLimit, zValidator("json", authVerifySchema), async (c) => {
  const { address, message, signature } = c.req.valid("json");
  const normalized = getAddress(address).toLowerCase();

  if (!verifyAuthSignature(message, signature, normalized)) {
    badRequest("Signature verification failed. Make sure you signed with the correct wallet.");
  }

  const now = new Date();
  const { sessions, users } = getCollections(getDb());
  await claimNonce(normalized, message, now);

  /* Upsert user first so the session can store the opaque accountId. */
  const user = await users.findOneAndUpdate(
    { address: normalized },
    {
      $set: { lastSeenAt: now },
      $setOnInsert: {
        address: normalized,
        codename: normalized.slice(0, 6),
        notifyEmail: "",
        createdAt: now,
        updatedAt: now,
      },
    },
    { upsert: true, returnDocument: "after" },
  );

  if (!user) badRequest("Could not create account. Try again.");

  const accountId = user._id.toHexString();
  const token = generateToken();
  const tokenHash = hashToken(token);
  const ip = getClientIp(c);
  const userAgent = getUserAgent(c);
  const existingDeviceId = readDeviceId(c);
  const deviceId = existingDeviceId || generateToken();

  /* Revoke this browser profile's previous session before inserting a fresh
     one. The device cookie tells Safari apart from an installed app: they
     share a User-Agent but not a cookie jar. A profile that has no device
     cookie yet still replaces a legacy row with the same User-Agent and no
     device id, so a lost cookie does not leave an orphaned Active Session. */
  await sessions.updateMany(
    {
      $and: [
        sessionOwnershipFilter(accountId, normalized),
        { revokedAt: { $exists: false } },
        existingDeviceId
          ? { deviceId: existingDeviceId }
          : { userAgent, deviceId: { $exists: false } },
      ],
    },
    { $set: { revokedAt: now } },
  );

  const sessionResult = await sessions.insertOne({
    _id: new ObjectId(),
    accountId,
    tokenHash,
    deviceId,
    userAgent,
    ip,
    createdAt: now,
    lastSeenAt: now,
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
  });

  setDeviceCookie(c, deviceId);
  setSessionCookie(c, token);

  return c.json({
    account: {
      address: normalized,
      codename: user.codename || normalized.slice(0, 6),
      injected: false,
    },
    session: {
      id: sessionResult.insertedId.toHexString(),
      device: parseDeviceLabel(userAgent),
      current: true,
      createdAt: now.toISOString(),
      lastSeenAt: now.toISOString(),
    },
  });
});

authRoutes.get("/me", sessionAuth, async (c) => {
  const accountId = c.get("accountId");
  const sessionId = c.get("sessionId");
  const { users, sessions } = getCollections(getDb());

  const user = await users.findOne({ _id: new ObjectId(accountId) });
  const session = await sessions.findOne({ _id: new ObjectId(sessionId) });

  if (!user || !session || session.revokedAt)
    unauthorized("Session expired or invalid. Sign in again.");

  return c.json({
    account: {
      address: user.address,
      codename: user.codename || user.address.slice(0, 6),
      injected: false,
    },
    session: {
      id: sessionId,
      device: parseDeviceLabel(session.userAgent),
      current: true,
      createdAt: session.createdAt.toISOString(),
      lastSeenAt: session.lastSeenAt.toISOString(),
    },
  });
});

authRoutes.post("/logout", async (c) => {
  const token = readSessionToken(c);
  if (token) {
    const { sessions } = getCollections(getDb());
    const tokenHash = hashToken(token);
    const now = new Date();
    /* Same match as sessionAuth, so a cookie still inside the rotation grace
       window (prevTokenHash) also revokes its session. */
    const session = await sessions.findOneAndUpdate(
      {
        $or: [{ tokenHash }, { prevTokenHash: tokenHash, prevTokenValidUntil: { $gt: now } }],
        revokedAt: { $exists: false },
      },
      { $set: { revokedAt: now } },
    );
    if (session?.accountId) await dropSessionPush(session.accountId, session);
  }
  clearSessionCookie(c);
  return c.json({ ok: true });
});

authRoutes.get("/sessions", sessionAuth, async (c) => {
  const accountId = c.get("accountId");
  const sessionId = c.get("sessionId");
  const { sessions, users } = getCollections(getDb());
  const user = await users.findOne({ _id: new ObjectId(accountId) });

  const docs = await sessions
    .find({
      ...sessionOwnershipFilter(accountId, user?.address),
      revokedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    })
    .sort({ lastSeenAt: -1 })
    .toArray();

  return c.json({
    sessions: docs.map((s) => ({
      id: s._id.toHexString(),
      device: parseDeviceLabel(s.userAgent),
      ip: s.ip === "unknown" ? "" : s.ip.replace(/\d+$/, "•••"),
      current: s._id.toHexString() === sessionId,
      createdAt: s.createdAt.toISOString(),
      lastSeenAt: s.lastSeenAt.toISOString(),
    })),
  });
});

authRoutes.delete("/sessions", sessionAuth, async (c) => {
  const accountId = c.get("accountId");
  const sessionId = c.get("sessionId");
  const { sessions, users, pushSubscriptions } = getCollections(getDb());
  const user = await users.findOne({ _id: new ObjectId(accountId) });

  await sessions.updateMany(
    {
      ...sessionOwnershipFilter(accountId, user?.address),
      _id: { $ne: new ObjectId(sessionId) },
      revokedAt: { $exists: false },
    },
    { $set: { revokedAt: new Date() } },
  );
  /* A row with no device id goes too; this device adds its own again when the app next opens. */
  const deviceId = readDeviceId(c);
  await pushSubscriptions.deleteMany({
    accountId,
    ...(deviceId ? { deviceId: { $ne: deviceId } } : {}),
  });

  return c.json({ ok: true });
});

authRoutes.delete("/sessions/:id", sessionAuth, async (c) => {
  const accountId = c.get("accountId");
  const sessionId = c.get("sessionId");
  const parsed = objectIdSchema.safeParse(c.req.param("id"));
  if (!parsed.success) notFound("Session not found");

  const targetId = parsed.data;
  if (targetId === sessionId)
    badRequest("Cannot revoke your current session from here. Sign out instead.");

  const { sessions, users } = getCollections(getDb());
  const user = await users.findOne({ _id: new ObjectId(accountId) });
  const revoked = await sessions.findOneAndUpdate(
    {
      _id: new ObjectId(targetId),
      ...sessionOwnershipFilter(accountId, user?.address),
      revokedAt: { $exists: false },
    },
    { $set: { revokedAt: new Date() } },
  );

  if (!revoked) notFound("Session not found");
  await dropSessionPush(accountId, revoked);
  return c.json({ ok: true });
});

authRoutes.post("/clear", sessionAuth, async (c) => {
  const accountId = c.get("accountId");
  const { sessions, users, pushSubscriptions } = getCollections(getDb());
  const user = await users.findOne({ _id: new ObjectId(accountId) });
  const now = new Date();

  await sessions.updateMany(
    {
      ...sessionOwnershipFilter(accountId, user?.address),
      revokedAt: { $exists: false },
    },
    { $set: { revokedAt: now } },
  );
  await pushSubscriptions.deleteMany({ accountId });

  clearSessionCookie(c);
  return c.json({ ok: true, cleared: ["session", "cookie"] });
});

/**
 * Delete the signed-in account and everything it owns. A session is not enough: the request also
 * carries a fresh challenge signed with the account's key, so a stolen cookie cannot do this.
 */
authRoutes.post(
  "/delete-account",
  sessionAuth,
  authVerifyRateLimit,
  zValidator("json", authVerifySchema),
  async (c) => {
    const accountId = c.get("accountId");
    const { address, message, signature } = c.req.valid("json");
    const { sessions, users } = getCollections(getDb());
    const user = await users.findOne({ _id: new ObjectId(accountId) });

    if (!user || user.address !== address.toLowerCase())
      forbidden("Address must match your signed-in session");
    if (!verifyAuthSignature(message, signature, user.address))
      badRequest("Signature verification failed. Make sure you signed with the correct wallet.");
    await claimNonce(user.address, message, new Date());

    /* Other devices go first, so none of them writes new rows during the purge. This session
       goes near the end of it, so a purge that fails part-way can be tried again. */
    await sessions.deleteMany({
      ...sessionOwnershipFilter(accountId, user.address),
      _id: { $ne: new ObjectId(c.get("sessionId")) },
    });
    await purgeAccount(getDb(), { accountId, address: user.address, dryRun: false });

    clearSessionCookie(c);
    return c.json({ ok: true });
  },
);
