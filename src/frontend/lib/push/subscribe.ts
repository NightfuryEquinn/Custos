import { t } from "@/lib/i18n";
import { api } from "@/frontend/lib/api";

/**
 * Web Push subscription for this device.
 * The subscription itself is the opt-in — enabling registers the endpoint with
 * the server, disabling removes it. Other devices are unaffected either way.
 */

export type PushStatus = {
  supported: boolean;
  permission: NotificationPermission;
  subscribed: boolean;
};

/** Whether this browser can do Web Push at all (iOS needs an installed PWA). */
function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    typeof Notification !== "undefined"
  );
}

/** Longest wait for a first install, which downloads the offline app before it activates. */
const WORKER_READY_MS = 20_000;

/** The active registration, or null when there is none; `ready` alone would never settle. */
async function workerReady(): Promise<ServiceWorkerRegistration | null> {
  if (!(await navigator.serviceWorker.getRegistration())) return null;

  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), WORKER_READY_MS)),
  ]);
}

/** VAPID keys arrive base64url-encoded; subscribe() needs raw bytes. */
function urlBase64ToBuffer(base64: string): ArrayBuffer {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(padded);
  const buffer = new ArrayBuffer(raw.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);

  return buffer;
}

/** Whether a subscription was made with another key; push services refuse every send to those. */
function hasOldKey(sub: PushSubscription, key: ArrayBuffer): boolean {
  const used = sub.options.applicationServerKey;
  if (!used) return false;
  const now = new Uint8Array(key);
  const old = new Uint8Array(used);

  return old.length !== now.length || old.some((byte, i) => byte !== now[i]);
}

/** Current push state for this device. */
export async function pushStatus(): Promise<PushStatus> {
  if (!pushSupported()) {
    return { supported: false, permission: "default", subscribed: false };
  }

  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();

  return { supported: true, permission: Notification.permission, subscribed: Boolean(sub) };
}

type EnablePushResult =
  { ok: true } | { ok: false; reason: "unsupported" | "denied" | "unconfigured" | "failed" };

/** Request permission, subscribe, and register the endpoint with the server. */
export async function enablePush(): Promise<EnablePushResult> {
  if (!pushSupported()) return { ok: false, reason: "unsupported" };

  const permission =
    Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  /* "denied" is a dead end — only the browser's site settings can undo it. */
  if (permission !== "granted") return { ok: false, reason: "denied" };

  const { key } = await api.push.publicKey();
  if (!key) return { ok: false, reason: "unconfigured" };

  try {
    const reg = await workerReady();
    if (!reg) return { ok: false, reason: "failed" };
    const serverKey = urlBase64ToBuffer(key);
    let existing = await reg.pushManager.getSubscription();
    if (existing && hasOldKey(existing, serverKey)) {
      await disablePush();
      existing = null;
    }
    const sub =
      existing ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: serverKey,
      }));

    const { endpoint, keys } = sub.toJSON() as {
      endpoint: string;
      keys: { p256dh: string; auth: string };
    };
    await api.push.subscribe({ endpoint, keys });

    return { ok: true };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

/**
 * Repair push on a device that already has it on: renew a subscription made with an old server
 * key, and register it again in case the server lost it. Never asks for permission or turns push
 * on by itself. If the server cannot be reached, the next start tries again.
 */
export async function renewPush(): Promise<void> {
  try {
    const { permission, subscribed } = await pushStatus();
    if (subscribed && permission === "granted") await enablePush();
  } catch {
    /* Offline or signed out. */
  }
}

/** Unsubscribe this device and drop the endpoint server-side. */
export async function disablePush(): Promise<boolean> {
  if (!pushSupported()) return false;

  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return true;

  const { endpoint } = sub;
  await sub.unsubscribe();
  /* Drop the row even if unsubscribe already invalidated the endpoint. */
  await api.push.unsubscribe(endpoint).catch(() => {});

  return true;
}

/* Unlike the other preference toggles, a failure here is not silently reverted:
   a denied permission can only be undone in the browser's site settings. */
export const PUSH_FAILURE_NOTE: Record<string, string> = {
  get unsupported() {
    return t("push.unsupported");
  },
  get denied() {
    return t("push.denied");
  },
  get unconfigured() {
    return t("push.unconfigured");
  },
  get failed() {
    return t("push.failed");
  },
};
