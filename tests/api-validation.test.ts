import { expect, test } from "bun:test";
import { zValidator } from "@/api/lib/validator";
import { updateProfileSchema } from "@/schemas/profile";
import { updateUserSchema } from "@/schemas/user";
import { TERMS_VERSION } from "@/lib/legal";
import { Hono } from "hono";

const app = new Hono()
  .patch("/profile", zValidator("json", updateProfileSchema), (c) => c.json({ ok: true }))
  .patch("/user", zValidator("json", updateUserSchema), (c) => c.json(c.req.valid("json")));

/** PATCH a JSON body and return the status with the parsed answer. */
async function patch(path: string, body: unknown) {
  const res = await app.request(path, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

test("an app with old Terms is told to update, in words", async () => {
  const old = await patch("/profile", { termsVersion: "2025-01-01" });
  expect(old.status).toBe(400);
  expect(old.body.error).toStartWith("Custos has been updated.");
  expect((await patch("/profile", { termsVersion: TERMS_VERSION })).status).toBe(200);
});

test("every rejected body gets a string error", async () => {
  for (const [path, body] of [
    ["/profile", { accent: "not-a-colour" }],
    ["/profile", { termsVersion: 5 }],
    ["/user", {}],
    ["/user", { notifyChannel: "sms" }],
    ["/user", "text"],
  ] as const) {
    const result = await patch(path, body);
    expect(result.status).toBe(400);
    expect(result.body.error).toBeString();
  }
  expect((await patch("/user", { notifyChannel: "push" })).body).toEqual({ notifyChannel: "push" });
});
