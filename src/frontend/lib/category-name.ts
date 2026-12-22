import { getLocale, t, type MessageKey } from "@/lib/i18n";
import { messages } from "@/lib/i18n/messages";

type Named = { id: string; name: string };

/** Translate a built-in name for display while it still has its original English text. */
function builtinName(prefix: "category" | "subcategory", entry: Named): string {
  const key = `${prefix}.${entry.id}` as MessageKey;

  return messages[key]?.[0] === entry.name ? (t as (key: MessageKey) => string)(key) : entry.name;
}

/** Display name of a category. Names a person typed are never translated. */
export const categoryName = (entry: Named): string => builtinName("category", entry);

/** Display name of a subcategory. Names a person typed are never translated. */
export const subcategoryName = (entry: Named): string => builtinName("subcategory", entry);

/**
 * The name to store for an edited field. A built-in name left as displayed keeps
 * its stored English text, so opening an editor in Chinese never renames data.
 */
export function nameToStore(entry: Named | undefined, displayed: string, typed: string): string {
  return entry && getLocale() !== "en" && typed === displayed ? entry.name : typed;
}
