import { api } from "@/frontend/lib/api";
import { verifiedEmail } from "@/lib/notify-channel";
import { useEffect, useState } from "react";
import { writeCachedNotifyChannel } from "@/frontend/lib/notify-channel-cache";
import { writeCachedBudgetAlertsEnabled } from "@/frontend/lib/hooks/useBudgetAlertsEnabled";

export const NOTIFY_EMAIL_CHANGED = "ledger:notify-email-changed";
const NOTIFY_EMAIL_KEY = "ledger:notifyEmail";

/** Tell open views to reload the account notify email from the server. */
export function emitNotifyEmailChanged(): void {
  window.dispatchEvent(new Event(NOTIFY_EMAIL_CHANGED));
}

/** Read cached notify email from localStorage (warm UI before /users/me). */
export function readCachedNotifyEmail(): string {
  try {
    return localStorage.getItem(NOTIFY_EMAIL_KEY)?.trim() || "";
  } catch {
    return "";
  }
}

/** Persist notify email locally so restore-after-PWA-clear can warm the field. */
export function writeCachedNotifyEmail(email: string): void {
  try {
    if (email) localStorage.setItem(NOTIFY_EMAIL_KEY, email);
    else localStorage.removeItem(NOTIFY_EMAIL_KEY);
  } catch {
    /* ignore quota / private mode */
  }
}

/** The account's notify email and whether a code confirmed it; refreshes after a save. */
export function useAccountNotifyEmail(): { email: string; confirmed: boolean } {
  const [email, setEmail] = useState(() => readCachedNotifyEmail());
  /* True until the server answers, so a confirmed address never flashes a warning. */
  const [confirmed, setConfirmed] = useState(true);

  useEffect(() => {
    let cancelled = false;

    /** Fetch notify email from the server and refresh local cache. */
    const load = () => {
      void api.users
        .me()
        .then(({ user }) => {
          const next = user.notifyEmail?.trim() || "";
          writeCachedNotifyEmail(next);
          writeCachedBudgetAlertsEnabled(user.budgetAlertsEnabled !== false);
          writeCachedNotifyChannel(user.notifyChannel);
          if (cancelled) return;
          setEmail(next);
          setConfirmed(!next || !!verifiedEmail(user));
        })
        .catch(() => {
          /* Keep the warm cache when the network is unavailable. */
        });
    };

    load();
    window.addEventListener(NOTIFY_EMAIL_CHANGED, load);

    return () => {
      cancelled = true;
      window.removeEventListener(NOTIFY_EMAIL_CHANGED, load);
    };
  }, []);

  return { email, confirmed };
}
