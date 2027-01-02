import { formatLocale } from "@/lib/i18n";

/** The public website, which also publishes the Terms and the Privacy Policy. */
export const WEBSITE = "https://hushkeibo.nightfuryequinn.app/";
/** Bump when the Terms or Privacy Policy change in a way that needs re-acceptance. */
export const TERMS_VERSION = "2026-12-31";
/** Bump when the health data notice changes; every account that opted in is asked again. */
export const HEALTH_NOTICE_VERSION = "2027-01-03";
/** The date TERMS_VERSION names, in the active language. */
export const termsUpdated = (locale = formatLocale()) =>
  new Date(`${TERMS_VERSION}T00:00:00`).toLocaleDateString(locale, { dateStyle: "long" });
