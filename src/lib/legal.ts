import { formatLocale } from "@/lib/i18n";

/** Bump when the Terms text changes in a way that needs re-acceptance. */
export const TERMS_VERSION = "2026-12-23";
/** The date TERMS_VERSION names, in the active language. */
export const termsUpdated = () =>
  new Date(`${TERMS_VERSION}T00:00:00`).toLocaleDateString(formatLocale(), { dateStyle: "long" });
