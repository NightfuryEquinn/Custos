import { ApiError } from "@/frontend/lib/net/api-error";
import { getLocale, t } from "@/lib/i18n";

/**
 * What to tell the user about a caught error. A request that never got an answer throws the
 * browser's own English text ("Failed to fetch"), so it becomes a plain sentence. In Chinese,
 * any other text that was never translated gives way to `fallback`.
 */
export function errorText(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  if (err.name === "TimeoutError" || err.name === "AbortError") return t("shell.unreachable");
  if (err instanceof TypeError) {
    return /fetch|network|load failed/i.test(err.message) ? t("shell.unreachable") : fallback;
  }
  if (err instanceof ApiError || getLocale() === "en") return err.message || fallback;

  return /\p{Script=Han}/u.test(err.message) ? err.message : fallback;
}
