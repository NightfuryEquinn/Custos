import { errorText } from "@/frontend/lib/error-text";
import { t as translate } from "@/lib/i18n";
import { api } from "@/frontend/lib/api";
import { toast } from "@/frontend/lib/feedback";
import {
  emitNotifyEmailChanged,
  writeCachedNotifyEmail,
} from "@/frontend/lib/hooks/useAccountNotifyEmail";
import { useT } from "@/frontend/lib/hooks/useT";
import { writeCachedNotifyChannel } from "@/frontend/lib/notify-channel-cache";
import {
  enablePush,
  PUSH_FAILURE_NOTE,
  pushStatus,
  type PushStatus,
} from "@/frontend/lib/push/subscribe";
import { allowsEmail, allowsPush, type NotifyChannel } from "@/lib/notify-channel";
import { useEffect, useId, useState } from "react";
import { EmailVerify } from "./EmailVerify";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Draft of the account's delivery choice, loaded from what is already set up. */
export function useNotifyChannelDraft() {
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState<{ channel?: NotifyChannel; email: string }>({ email: "" });
  const [channel, setChannel] = useState<NotifyChannel | undefined>();
  const [email, setEmail] = useState("");
  const [verified, setVerified] = useState("");
  const [push, setPush] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    const off: PushStatus = { supported: false, permission: "default", subscribed: false };
    void Promise.all([api.users.me(), pushStatus().catch(() => off)])
      .then(([{ user }, status]) => {
        if (!live) return;
        const address = user.notifyEmail?.trim() || "";
        const working = address
          ? status.subscribed
            ? "both"
            : "email"
          : status.subscribed
            ? "push"
            : undefined;
        setPush(status);
        setSaved({ channel: user.notifyChannel, email: address });
        setEmail(address);
        setVerified(user.verifiedEmail ?? "");
        setChannel(user.notifyChannel ?? working);
      })
      .catch(() => {
        if (live) setError(translate("channel.loadFailed"));
      })
      .finally(() => {
        if (live) setLoading(false);
      });

    return () => {
      live = false;
    };
  }, []);

  /**
   * Save the choice; null means it stayed as it was and the reason is on screen. Call it
   * straight from a click: the browser only shows its permission prompt inside one.
   */
  const save = async (): Promise<{ needsCode: boolean } | null> => {
    if (!channel || busy) return null;
    const address = email.trim();
    if (allowsEmail(channel) && !EMAIL_PATTERN.test(address)) {
      setError(translate("privacy.emailInvalid"));
      return null;
    }

    setBusy(true);
    setError("");
    try {
      let pushNote = "";
      if (allowsPush(channel) && !push?.subscribed) {
        const result = await enablePush();
        if (!result.ok) pushNote = PUSH_FAILURE_NOTE[result.reason] ?? PUSH_FAILURE_NOTE.failed!;
        else setPush(await pushStatus());
      }
      /* Device only, on a device that cannot be reached, would mean no reminders at all. */
      if (pushNote && channel === "push") {
        setError(pushNote);
        return null;
      }

      const { user } = await api.users.updateMe({
        notifyChannel: channel,
        ...(allowsEmail(channel) ? { notifyEmail: address, emailRemindersEnabled: true } : {}),
      });
      const stored = user.notifyEmail?.trim() || "";
      writeCachedNotifyChannel(user.notifyChannel);
      writeCachedNotifyEmail(stored);
      emitNotifyEmailChanged();
      setSaved({ channel: user.notifyChannel, email: stored });
      setVerified(user.verifiedEmail ?? "");
      if (pushNote) toast(translate("channel.emailOnlyHere"));

      return { needsCode: allowsEmail(channel) && stored !== user.verifiedEmail };
    } catch (e) {
      setError(errorText(e, translate("error.save")));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const dirty =
    !loading &&
    !!channel &&
    (channel !== saved.channel || (allowsEmail(channel) && email.trim() !== saved.email));

  /** The saved address, while email is in use and no code has confirmed it yet. */
  const unverified =
    !loading && !dirty && allowsEmail(saved.channel) && saved.email !== verified ? saved.email : "";

  return {
    loading,
    channel,
    setChannel,
    email,
    setEmail,
    unverified,
    setVerified,
    busy,
    error,
    setError,
    dirty,
    save,
  };
}

/** Email, this device, or both, plus the address when email is included. */
export function NotifyChannelFields({
  draft,
}: {
  draft: ReturnType<typeof useNotifyChannelDraft>;
}) {
  const t = useT();
  const uid = useId();
  const { loading, channel, setChannel, email, setEmail, busy, error, setError } = draft;
  const options: { id: NotifyChannel; label: string; hint: string }[] = [
    { id: "email", label: t("channel.email"), hint: t("channel.emailHint") },
    { id: "push", label: t("channel.push"), hint: t("channel.pushHint") },
    { id: "both", label: t("channel.both"), hint: t("channel.bothHint") },
  ];

  return (
    <>
      <p className="dm-lead" id={`${uid}-lead`}>
        {t("channel.lead")}
      </p>
      <fieldset className="choice-list" aria-labelledby={`${uid}-lead`} disabled={loading || busy}>
        {options.map((option) => (
          <label key={option.id} className="choice-row">
            <input
              type="radio"
              name={`${uid}-channel`}
              checked={channel === option.id}
              onChange={() => {
                setChannel(option.id);
                setError("");
              }}
            />
            <span>
              <strong>{option.label}</strong>
              <small>{option.hint}</small>
            </span>
          </label>
        ))}
      </fieldset>
      {channel && allowsEmail(channel) ? (
        <label className="fld-label">
          {t("privacy.email")}
          <input
            className="text-in"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            disabled={loading || busy}
            onChange={(e) => {
              setEmail(e.target.value);
              setError("");
            }}
          />
        </label>
      ) : null}
      {draft.unverified ? (
        <EmailVerify
          key={draft.unverified}
          email={draft.unverified}
          onVerified={() => draft.setVerified(draft.unverified)}
        />
      ) : null}
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}
