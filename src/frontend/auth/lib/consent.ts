/*
 * Local cache of the analytics choice, per address.
 * The server record (GET/PATCH /api/consent) is the source of truth; this cache decides
 * whether the analytics scripts may load before that answer arrives.
 */

const analyticsKey = (addr: string) => `ledger:analytics:${(addr || "").toLowerCase()}`;

const choiceMadeKey = (addr: string) => `ledger:sharing-choice-made:${(addr || "").toLowerCase()}`;

const listeners = new Set<() => void>();

/** Read the cached analytics choice for an address. */
export function getConsent(addr: string): boolean {
  try {
    return localStorage.getItem(analyticsKey(addr)) === "true";
  } catch {
    return false;
  }
}

/** Cache the analytics choice for an address and tell open views. */
export function setConsent(addr: string, value: boolean): void {
  try {
    localStorage.setItem(analyticsKey(addr), value ? "true" : "false");
  } catch {
    /* ignore */
  }
  for (const listener of listeners) listener();
}

/** Subscribe to changes of the cached choice; returns the unsubscribe function. */
export function onConsentChange(listener: () => void): () => void {
  listeners.add(listener);

  return () => void listeners.delete(listener);
}

/** Whether this browser already completed the signup analytics choice for an address. */
export function hasAnalyticsChoiceMade(addr: string): boolean {
  try {
    return localStorage.getItem(choiceMadeKey(addr)) === "1";
  } catch {
    return false;
  }
}

/** Mark that the user completed the signup analytics choice. */
export function markAnalyticsChoiceMade(addr: string): void {
  try {
    localStorage.setItem(choiceMadeKey(addr), "1");
  } catch {
    /* ignore */
  }
}
