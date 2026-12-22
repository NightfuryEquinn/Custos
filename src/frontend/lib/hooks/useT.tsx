import { getLocale, onLocaleChange, translators, type Translate } from "@/lib/i18n";
import type { Locale } from "@/lib/i18n/locale";
import { Fragment, useSyncExternalStore, type ReactNode } from "react";

/** The active language; re-renders the component when it changes. */
export function useLocale(): Locale {
  return useSyncExternalStore(onLocaleChange, getLocale);
}

/**
 * The translate function for the active language. Its identity changes with the
 * language, so listing it in a dependency array keeps memoized text current.
 */
export function useT(): Translate {
  return translators[useLocale()];
}

/** Render `<tag>…</tag>` spans in a translated message through the matching function. */
export function rich(
  text: string,
  tags: Record<string, (children: string) => ReactNode>,
): ReactNode[] {
  return text.split(/(<(\w+)>.*?<\/\2>)/g).flatMap((part, index, parts) => {
    if (index % 3 === 2) return [];
    const match = index % 3 === 1 ? /^<(\w+)>(.*)<\/\1>$/.exec(part) : null;
    const tag = match && tags[parts[index + 1]!];

    return [<Fragment key={index}>{tag ? tag(match[2]!) : part}</Fragment>];
  });
}
