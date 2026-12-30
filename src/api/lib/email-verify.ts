import { hashToken } from "@/api/lib/auth";
import { emailConfigured, sendEmail } from "@/api/lib/email";
import { wrapEmailBody } from "@/api/lib/email-layout";
import { badRequest, tooManyRequests } from "@/api/lib/errors";
import { checkLimit } from "@/api/middleware/rate-limit";
import { getCollections, getDb } from "@/db";
import { verifiedEmail } from "@/lib/notify-channel";
import type { User } from "@/schemas/user";
import { ObjectId } from "mongodb";
import { randomInt } from "node:crypto";
import { HTTPException } from "hono/http-exception";

const CODE_TTL_MINUTES = 15;
const MAX_ATTEMPTS = 5;
const HOUR_MS = 60 * 60_000;

/** Hash a code with its account, so equal codes never look equal in the database. */
export function hashEmailCode(accountId: string, code: string): string {
  return hashToken(`${accountId}:${code}`);
}

/** Judge a typed code against the pending one. `attempts` already includes this try. */
export function checkEmailCode(
  pending: NonNullable<User["emailVerify"]>,
  input: { accountId: string; notifyEmail?: string; code: string; now: Date },
): "ok" | "wrong" | "expired" {
  if (
    pending.attempts > MAX_ATTEMPTS ||
    pending.expiresAt <= input.now ||
    pending.email !== input.notifyEmail?.trim()
  )
    return "expired";

  return pending.hash === hashEmailCode(input.accountId, input.code) ? "ok" : "wrong";
}

/**
 * Mail a fresh code to the account's address. The address is still unproven here, so the mail
 * holds nothing the account can choose, and sends are capped per account, sender and recipient.
 */
export async function sendEmailCode(accountId: string, ip: string): Promise<void> {
  const { users } = getCollections(getDb());
  const _id = new ObjectId(accountId);
  const user = await users.findOne({ _id });
  const email = user?.notifyEmail?.trim();
  if (!email) badRequest("Add an email address first.");
  if (verifiedEmail(user)) return;
  if (!emailConfigured()) {
    throw new HTTPException(503, { message: "Email is unavailable right now. Try again later." });
  }

  const recipient = hashToken(email.toLowerCase());
  const limits = await Promise.all([
    checkLimit(`email-code:account:${accountId}`, 5, HOUR_MS),
    checkLimit(`email-code:ip:${ip}`, 20, HOUR_MS),
    checkLimit(`email-code:to:${recipient}`, 5, 24 * HOUR_MS),
  ]);
  if (limits.some((wait) => wait !== null)) {
    tooManyRequests("Too many codes requested. Try again later.");
  }

  const code = String(randomInt(1_000_000)).padStart(6, "0");
  await users.updateOne(
    { _id },
    {
      $set: {
        emailVerify: {
          email,
          hash: hashEmailCode(accountId, code),
          expiresAt: new Date(Date.now() + CODE_TTL_MINUTES * 60_000),
          attempts: 0,
        },
      },
    },
  );

  const intro = `Enter this code in Hushkeibo to receive reminders at this address. It works for ${CODE_TTL_MINUTES} minutes. If you did not ask for it, ignore this email and nothing more will be sent.`;
  const sent = await sendEmail({
    to: email,
    subject: `${code} is your Hushkeibo code`,
    html: wrapEmailBody({
      heading: "Confirm your email",
      introHtml: intro,
      detailRows: [{ label: "Code", value: code, strong: true }],
    }),
    text: `${intro}\n\nCode: ${code}`,
  });
  if (!sent.ok) {
    throw new HTTPException(502, { message: "Email is unavailable right now. Try again later." });
  }
}

/** Accept a typed code, or throw. The try is counted before the check, so guesses cannot race it. */
export async function confirmEmailCode(accountId: string, code: string): Promise<void> {
  const { users } = getCollections(getDb());
  const _id = new ObjectId(accountId);
  const user = await users.findOneAndUpdate(
    { _id, emailVerify: { $exists: true } },
    { $inc: { "emailVerify.attempts": 1 } },
    { returnDocument: "after" },
  );
  const pending = user?.emailVerify;
  const result = pending
    ? checkEmailCode(pending, { accountId, notifyEmail: user.notifyEmail, code, now: new Date() })
    : "expired";

  if (!pending || result === "expired") badRequest("This code has expired. Send a new one.");
  if (result === "wrong") badRequest("That code is not right. Check the email and try again.");

  const updated = await users.findOneAndUpdate(
    { _id, "emailVerify.hash": pending.hash },
    { $set: { verifiedEmail: pending.email, updatedAt: new Date() }, $unset: { emailVerify: "" } },
    { returnDocument: "after" },
  );
  if (!updated) badRequest("This code has expired. Send a new one.");
}
