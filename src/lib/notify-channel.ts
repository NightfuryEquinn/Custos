/** Where an account wants event reminders and budget alerts delivered. */
export const NOTIFY_CHANNELS = ["email", "push", "both"] as const;

export type NotifyChannel = (typeof NOTIFY_CHANNELS)[number];

/** Whether the choice includes email. No choice yet keeps every channel on. */
export function allowsEmail(channel: NotifyChannel | undefined): boolean {
  return channel !== "push";
}

/** Whether the choice includes device notifications. No choice yet keeps every channel on. */
export function allowsPush(channel: NotifyChannel | undefined): boolean {
  return channel !== "email";
}
