import { forbidden } from "@/api/lib/errors";
import { createMiddleware } from "hono/factory";
import {
  API_CONTENT_SECURITY_POLICY,
  HSTS_VALUE,
  SECURITY_HEADER_NAMES,
  STATIC_SECURITY_HEADERS,
  shouldSetHsts,
} from "@/lib/security-headers";

export const securityHeaders = createMiddleware(async (c, next) => {
  await next();

  for (const [key, value] of Object.entries(STATIC_SECURITY_HEADERS)) {
    c.header(key, value);
  }

  /* Every answer belongs to one account at one moment; the app keeps its own offline copy. */
  c.header("Cache-Control", "no-store");
  c.header(SECURITY_HEADER_NAMES.csp, API_CONTENT_SECURITY_POLICY);

  const proto = c.req.header("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (shouldSetHsts(proto)) {
    c.header(SECURITY_HEADER_NAMES.hsts, HSTS_VALUE);
  }
});

/** The host of a URL, or "" when it has none (an opaque origin is sent as "null"). */
function hostOf(url: string | undefined): string {
  try {
    return new URL(url ?? "").host;
  } catch {
    return "";
  }
}

/**
 * Refuse a change a page on another site asked for. Browsers always name the page's site on these;
 * callers that are not browsers (the cron, the deploy job) send no Origin and carry no cookie.
 */
export const sameOrigin = createMiddleware(async (c, next) => {
  const origin = c.req.header("origin");
  if (origin !== undefined && !["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const own = [c.req.header("host"), hostOf(c.req.url), hostOf(process.env.APP_ORIGIN?.trim())];
    const host = hostOf(origin);
    if (!host || !own.includes(host)) forbidden("This request came from another site.");
  }
  await next();
});
