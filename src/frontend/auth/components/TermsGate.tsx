import { errorText } from "@/frontend/lib/error-text";
import { useT } from "@/frontend/lib/hooks/useT";
import { Brand } from "@/frontend/components/Brand";
import { useEnter } from "@/frontend/lib/animate";
import { api, ApiError } from "@/frontend/lib/api";
import { updateApp } from "@/frontend/lib/pwa/update";
import { TERMS_VERSION, termsUpdated } from "@/lib/legal";
import { useRef, useState } from "react";
import { PrivacyModal, TermsModal } from "./LegalModals";

type TermsGateProps = {
  /** Called with the accepted version straight from the PATCH response —
      the caller must not re-GET, since /profile's 30s cache can still hold
      the pre-accept value for a few seconds after this write lands. */
  onAccepted: (termsVersion: string | undefined) => void;
  onSignOut: () => void;
  signingOut?: boolean;
};

/**
 * Blocking re-acceptance screen shown when the signed-in account's stored
 * `termsVersion` does not match the current `TERMS_VERSION` — covers both a
 * brand-new profile and an existing account after a Terms update, on every
 * device, because the record lives on the profile rather than in
 * localStorage.
 */
export function TermsGate({ onAccepted, onSignOut, signingOut = false }: TermsGateProps) {
  const t = useT();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /* The server only rejects the Terms version itself when this copy of the app is old. */
  const [outdated, setOutdated] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  useEnter(cardRef);

  const accept = async () => {
    if (!checked || busy) return;
    setBusy(true);
    setError("");
    try {
      const { profile } = await api.profile.update({ termsVersion: TERMS_VERSION });
      onAccepted(profile.termsVersion);
    } catch (e) {
      const old = e instanceof ApiError && e.status === 400;
      setOutdated(old);
      setError(old ? t("terms.outdated") : errorText(e, t("error.save")));
      setBusy(false);
    }
  };

  /** Load the current release; the page reloads unless the update could not be fetched. */
  const update = async () => {
    setUpdating(true);
    try {
      await updateApp();
    } catch {
      setError(t("terms.updateFailed"));
    }
    setUpdating(false);
  };

  return (
    <>
      <div className="auth-wrap">
        <div ref={cardRef} className="auth-card">
          <Brand />
          <h1 className="auth-h1">{t("terms.changed")}</h1>
          <p className="auth-lead">{t("terms.changedNote", { TERMS_UPDATED: termsUpdated() })}</p>
          <button type="button" className="link-btn u-gap-top" onClick={() => setTermsOpen(true)}>
            {t("terms.readFull")}
          </button>
          <button type="button" className="link-btn u-gap-top" onClick={() => setPrivacyOpen(true)}>
            {t("terms.readPrivacy")}
          </button>
          <label className="toggle-line auth-terms-line u-gap-top">
            <input
              type="checkbox"
              checked={checked}
              disabled={busy}
              onChange={(e) => setChecked(e.target.checked)}
            />
            <span className="toggle-ui" />
            <span>{t("terms.agree")}</span>
          </label>
          {error ? (
            <div className="auth-error" role="alert">
              {error}
            </div>
          ) : null}
          {outdated ? (
            <button
              className="primary-btn lg full"
              type="button"
              disabled={updating}
              onClick={() => void update()}
            >
              {updating ? t("terms.updating") : t("terms.update")}
            </button>
          ) : (
            <button
              className="primary-btn lg full"
              type="button"
              disabled={!checked || busy}
              onClick={() => void accept()}
            >
              {busy ? t("state.saving") : t("action.continue")}
            </button>
          )}
          <button
            className="ghost-btn full u-gap-top"
            type="button"
            disabled={busy || signingOut}
            onClick={onSignOut}
          >
            {signingOut ? t("state.signingOut") : t("action.signOut")}
          </button>
        </div>
      </div>
      {termsOpen ? <TermsModal onClose={() => setTermsOpen(false)} /> : null}
      {privacyOpen ? <PrivacyModal onClose={() => setPrivacyOpen(false)} /> : null}
    </>
  );
}
