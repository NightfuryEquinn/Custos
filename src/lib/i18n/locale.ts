/** The two interface languages. */
export const LOCALES = ["en", "zh-Hans"] as const;
export type Locale = (typeof LOCALES)[number];

/** Locale tags for Intl formatters. Money keeps its own formatter in both languages. */
export const FORMAT_LOCALE: Record<Locale, string> = { en: "en-MY", "zh-Hans": "zh-Hans-MY" };

/** Each language named in itself, for the language selector. */
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", "zh-Hans": "简体中文" };

/** Whether a string is one of the supported language identifiers. */
export function isLocale(value: unknown): value is Locale {
  return LOCALES.includes(value as Locale);
}
