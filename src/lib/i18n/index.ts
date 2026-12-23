import { FORMAT_LOCALE, isLocale, type Locale } from "./locale";
import { messages } from "./messages";
import { API_ERRORS_ZH } from "./messages/api-errors";

export type Messages = typeof messages;
export type MessageKey = keyof Messages;

/** Names used as `{name}` or `{name#one|other}` in a message. */
type Names<S extends string> = S extends `${string}{${infer Slot}}${infer Rest}`
  ? (Slot extends `${infer Name}#${string}` ? Name : Slot) | Names<Rest>
  : never;

type Params<K extends MessageKey> = Names<Messages[K][0]>;
type Args<K extends MessageKey> = [Params<K>] extends [never]
  ? []
  : [params: Record<Params<K>, string | number>];

export type Translate = <K extends MessageKey>(key: K, ...args: Args<K>) => string;

const SLOT = /\{(\w+)(?:#([^|}]*)\|([^}]*))?\}/g;

/**
 * Render one message. `{name}` inserts a value; `{n#task|tasks}` inserts the
 * first word when n is 1 and the second otherwise. English fills in for a
 * missing translation.
 */
export function translate<K extends MessageKey>(locale: Locale, key: K, ...args: Args<K>): string {
  const [en, zh] = messages[key] as readonly [string, string?];
  const text = locale === "zh-Hans" && zh ? zh : en;
  const params = args[0] as Record<string, string | number> | undefined;
  if (!params) return text;

  return text.replace(SLOT, (_slot, name: string, one?: string, other?: string) =>
    one === undefined ? String(params[name]) : Number(params[name]) === 1 ? one : other!,
  );
}

const STORAGE_KEY = "ledger:lang";
const listeners = new Set<() => void>();

/* The inline script in index.html resolves the language before first paint and
   leaves the answer on <html lang>, so there is only one resolver to keep right. */
const initial = typeof document === "undefined" ? "en" : document.documentElement.lang;
let current: Locale = isLocale(initial) ? initial : "en";

/** The active interface language. */
export function getLocale(): Locale {
  return current;
}

/** The active locale tag for Intl date, time and number formatters. */
export function formatLocale(): string {
  return FORMAT_LOCALE[current];
}

/** Switch language in place: components re-render, nothing remounts. */
export function setLocale(next: Locale): void {
  if (next === current) return;
  current = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* Storage unavailable: the choice lasts for this visit. */
  }
  document.documentElement.lang = next;
  for (const listener of listeners) listener();
}

/** Subscribe to language changes; returns the unsubscribe function. */
export function onLocaleChange(listener: () => void): () => void {
  listeners.add(listener);

  return () => void listeners.delete(listener);
}

/** Translate into the active language. Inside a component, use `useT` so it re-renders. */
export const t: Translate = (key, ...args) => translate(current, key, ...args);

/** An API error in the active language; unrecognized text becomes a generic message in Chinese. */
export function apiErrorText(message: unknown): string {
  /* A rejected field answers with the validator's object rather than a sentence. */
  if (typeof message !== "string" || !message) return t("error.request");

  return current === "en" ? message : (API_ERRORS_ZH[message] ?? t("error.request"));
}

/** One translate function per language, so its identity changes only with the language. */
export const translators: Record<Locale, Translate> = {
  en: (key, ...args) => translate("en", key, ...args),
  "zh-Hans": (key, ...args) => translate("zh-Hans", key, ...args),
};
