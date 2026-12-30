/**
 * What an account may still carry from when the app was called Custos. Everything here only
 * reads or removes the old names; nothing is ever written under them.
 */

/** The app's old address. It stays online so that people can move off it. */
export const OLD_APP_HOST = "custos.nightfuryequinn.app";
export const APP_URL = "https://hushkeiboapp.nightfuryequinn.app/";

export const OLD_DB_NAME = "custos-cache";
export const OLD_SETTINGS_PREFIX = "custos:";
export const SETTINGS_PREFIX = "hushkeibo:";

/** Give saved settings their new names. Call once at start, before anything reads them. */
export function adoptOldSettings(): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(OLD_SETTINGS_PREFIX)) continue;
      const next = SETTINGS_PREFIX + key.slice(OLD_SETTINGS_PREFIX.length);
      const value = localStorage.getItem(key);
      /* The key-generation map also names the key itself. */
      if (value !== null && localStorage.getItem(next) === null) {
        localStorage.setItem(next, value.replaceAll('"custos"', '"current"'));
      }
      localStorage.removeItem(key);
    }
  } catch {
    /* Storage is off or full: the old names stay and the next start tries again. */
  }
}
