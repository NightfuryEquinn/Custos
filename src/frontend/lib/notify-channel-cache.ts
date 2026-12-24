import { NOTIFY_CHANNELS, type NotifyChannel } from "@/lib/notify-channel";

const NOTIFY_CHANNEL_KEY = "ledger:notifyChannel";

/**
 * Read the cached delivery choice (warm before /users/me resolves). Undefined means the
 * account has not chosen, which leaves every channel on, the same as on the server.
 */
export function readCachedNotifyChannel(): NotifyChannel | undefined {
  try {
    const saved = localStorage.getItem(NOTIFY_CHANNEL_KEY);

    return NOTIFY_CHANNELS.find((channel) => channel === saved);
  } catch {
    return undefined;
  }
}

/** Persist the delivery choice locally so it is available synchronously. */
export function writeCachedNotifyChannel(channel: NotifyChannel | undefined): void {
  try {
    if (channel) localStorage.setItem(NOTIFY_CHANNEL_KEY, channel);
    else localStorage.removeItem(NOTIFY_CHANNEL_KEY);
  } catch {
    /* ignore quota / private mode */
  }
}
