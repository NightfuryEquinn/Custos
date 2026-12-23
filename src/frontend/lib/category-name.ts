import { t, type MessageKey } from "@/lib/i18n";
import { messages } from "@/lib/i18n/messages";

type Named = { id: string; name: string };

/**
 * The message key of a built-in name, or null once it was renamed. The Built-in
 * chip and the translation both ask here, so they always appear together.
 */
function builtinKey(prefix: "category" | "subcategory", entry: Named): MessageKey | null {
  const key = `${prefix}.${entry.id}` as MessageKey;

  return messages[key]?.[0] === entry.name ? key : null;
}

/** Translate a built-in name for display while it still has its original English text. */
function builtinName(prefix: "category" | "subcategory", entry: Named): string {
  const key = builtinKey(prefix, entry);

  return key ? (t as (key: MessageKey) => string)(key) : entry.name;
}

/** Whether a category still has its built-in name. */
export const isBuiltinCategory = (entry: Named): boolean => builtinKey("category", entry) !== null;

/** Whether a subcategory still has its built-in name. */
export const isBuiltinSubcategory = (entry: Named): boolean =>
  builtinKey("subcategory", entry) !== null;

/** Display name of a category. Names a person typed are never translated. */
export const categoryName = (entry: Named): string => builtinName("category", entry);

/** Display name of a subcategory. Names a person typed are never translated. */
export const subcategoryName = (entry: Named): string => builtinName("subcategory", entry);

/**
 * The name to store for an edited field. A built-in name left as displayed keeps
 * its stored English text, so opening an editor in Chinese never renames data.
 */
export function nameToStore(entry: Named | undefined, displayed: string, typed: string): string {
  return entry && typed === displayed ? entry.name : typed;
}
