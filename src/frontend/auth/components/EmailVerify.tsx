import { errorText } from "@/frontend/lib/error-text";
import { api } from "@/frontend/lib/api";
import { toast } from "@/frontend/lib/feedback";
import { useT } from "@/frontend/lib/hooks/useT";
import { useState } from "react";

/**
 * Prove the saved address belongs to this account: mail a code, then type it in.
 * Nothing else is mailed until then. Never put this inside a `<label>`: it has its own field.
 */
export function EmailVerify({ email, onVerified }: { email: string; onVerified: () => void }) {
  const t = useT();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  /** Run one step, showing the server's reason when it refuses. */
  const run = async (step: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await step();
    } catch (e) {
      setError(errorText(e, t("error.request")));
    } finally {
      setBusy(false);
    }
  };

  /** Mail a new code, which replaces any earlier one. */
  const send = () =>
    run(async () => {
      await api.users.sendEmailCode();
      setCode("");
      setSent(true);
    });

  /** Check the typed code. */
  const confirm = () =>
    run(async () => {
      await api.users.verifyEmail(code);
      toast(t("verify.done"));
      onVerified();
    });

  return (
    <div className="dm-sec">
      <p className="dm-note" role="status">
        {sent ? t("verify.sent", { email }) : t("verify.needed", { email })}
      </p>
      {sent ? (
        <div className="settings-inline-row">
          <input
            className="text-in"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            aria-label={t("verify.code")}
            placeholder={t("verify.code")}
            value={code}
            disabled={busy}
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, ""));
              setError("");
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              if (code.length === 6) void confirm();
            }}
          />
          <button
            className="ghost-btn"
            type="button"
            disabled={busy || code.length !== 6}
            onClick={() => void confirm()}
          >
            {t("verify.confirm")}
          </button>
        </div>
      ) : null}
      <button
        className={sent ? "link-btn" : "ghost-btn"}
        type="button"
        disabled={busy}
        onClick={() => void send()}
      >
        {sent ? t("verify.resend") : t("verify.send")}
      </button>
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
