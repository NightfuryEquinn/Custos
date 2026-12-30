import { errorText } from "@/frontend/lib/error-text";
import { PasswordInput } from "@/frontend/components/PasswordInput";
import { useT } from "@/frontend/lib/hooks/useT";
import { useState } from "react";
import { biometricEnrolled } from "../lib/biometric";
import { resetPassphrase, type ResetIdentity } from "../lib/passphrase-reset";

type PassphraseResetProps = {
  address: string;
  onBack: () => void;
  /** Continue with the unlocked identity; a rejection is shown here for a retry. */
  onReset: (identity: ResetIdentity) => Promise<void>;
};

/** Set a new device passphrase with the recovery phrase. Rendered inside an auth card. */
export function PassphraseReset({ address, onBack, onReset }: PassphraseResetProps) {
  const t = useT();
  const [phrase, setPhrase] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hadFaceId] = useState(() => biometricEnrolled(address));

  /** Seal the key under the new passphrase, then hand the identity on. */
  const submit = async () => {
    if (busy) return;
    if (passphrase !== confirm) {
      setError(t("auth.passphraseMismatch"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onReset(await resetPassphrase(address, phrase, passphrase));
    } catch (e) {
      setError(errorText(e, t("error.save")));
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <button className="auth-back" type="button" disabled={busy} onClick={onBack}>
        {t("auth.back")}
      </button>
      <h2 className="auth-h2">{t("reset.title")}</h2>
      <p className="auth-lead">{t("reset.lead")}</p>
      <label className="fld-label" htmlFor="reset-phrase">
        {t("account.recoveryPhrase")}
      </label>
      <textarea
        id="reset-phrase"
        className="phrase-in"
        placeholder={t("auth.phrasePlaceholder")}
        value={phrase}
        onChange={(e) => setPhrase(e.target.value)}
        autoComplete="off"
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
      />
      <label className="fld-label">
        {t("auth.newPassphrase")}
        <PasswordInput
          autoComplete="new-password"
          value={passphrase}
          onChange={(e) => setPassphrase(e.target.value)}
        />
      </label>
      <label className="fld-label">
        {t("auth.passphraseConfirm")}
        <PasswordInput
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </label>
      <p className="rec-note2">{t("auth.passphraseRule")}</p>
      {hadFaceId ? <p className="rec-note2">{t("reset.faceId")}</p> : null}
      {error ? (
        <div className="auth-error" role="alert">
          {error}
        </div>
      ) : null}
      <button
        className="primary-btn lg full"
        type="submit"
        disabled={busy || !phrase.trim() || !passphrase || !confirm}
      >
        {busy ? t("state.saving") : t("reset.submit")}
      </button>
    </form>
  );
}
