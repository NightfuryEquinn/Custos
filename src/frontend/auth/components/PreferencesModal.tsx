import { useT } from "@/frontend/lib/hooks/useT";
import { Icon } from "@/frontend/components/ui";
import { useModalMotion } from "@/frontend/lib/animate";
import {
  disablePush,
  enablePush,
  PUSH_FAILURE_NOTE,
  pushStatus,
  type PushStatus,
} from "@/frontend/lib/push/subscribe";
import type { Account } from "@/frontend/lib/types";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  biometricEnrolled,
  biometricSupported,
  disableBiometric,
  enrollBiometric,
} from "../lib/biometric";
import { keepUnlockedEnabled, setKeepUnlocked } from "@/frontend/lib/crypto/unlock-persist";
import { unwrapSecrets } from "../lib/device-vault";
import { AppearanceSettings } from "./AppearanceSettings";
import { identityStorage } from "../lib/identity-storage";
import { codenameFor } from "../lib/codename";

/*
 * Preferences modal
 * ──────────────────
 * Language and colors, then per-device settings:
 *   1. Push notifications — Web Push reminders for this device
 *   2. Stay unlocked      — keep the unlock keys on this device for 12 hours
 *   3. Face ID            — biometric unlock instead of the device passphrase
 */

type PreferencesModalProps = {
  account: Account;
  onClose: () => void;
};

export function PreferencesModal({ account, onClose }: PreferencesModalProps) {
  const t = useT();
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const uid = useId();
  const [note, setNote] = useState("");

  const idn = identityStorage.find(account.address);
  const hasVault = !!idn?.vault;
  const [bioSupported, setBioSupported] = useState(false);
  const [bioOn, setBioOn] = useState(() => biometricEnrolled(account.address));
  const [bioBusy, setBioBusy] = useState(false);
  const [bioError, setBioError] = useState("");
  const [bioConfirmPass, setBioConfirmPass] = useState("");
  const [bioConfirming, setBioConfirming] = useState(false);

  useEffect(() => {
    pushStatus()
      .then(setStatus)
      .catch(() => setStatus({ supported: false, permission: "default", subscribed: false }));
    void biometricSupported().then(setBioSupported);
  }, []);

  const toggle = async () => {
    if (!status) return;
    setBusy(true);
    setNote("");
    try {
      if (status.subscribed) {
        await disablePush();
      } else {
        const result = await enablePush();
        if (!result.ok) setNote(PUSH_FAILURE_NOTE[result.reason] ?? PUSH_FAILURE_NOTE.failed!);
      }
      setStatus(await pushStatus());
    } catch {
      setNote(PUSH_FAILURE_NOTE.failed!);
    } finally {
      setBusy(false);
    }
  };

  const startBioEnroll = () => {
    setBioError("");
    setBioConfirmPass("");
    setBioConfirming(true);
  };

  /** Confirm the passphrase and enroll Face ID without waiting out PBKDF2 first. */
  const confirmBioEnroll = async () => {
    if (!idn?.vault) return;
    setBioBusy(true);
    setBioError("");
    /* Start WebAuthn in this click turn, before PBKDF2 can spend the gesture. */
    const enrollPromise = enrollBiometric(
      account.address,
      idn.codename || codenameFor(account.address),
      bioConfirmPass,
    );
    try {
      await unwrapSecrets(bioConfirmPass, idn.vault);
    } catch {
      try {
        const ok = await enrollPromise;
        if (ok) disableBiometric(account.address);
      } catch {
        /* Prompt cancelled or unavailable; nothing was saved. */
      }
      setBioError(t("auth.wrongPassphrase"));
      setBioBusy(false);
      return;
    }
    try {
      const ok = await enrollPromise;
      if (ok) {
        setBioOn(true);
        setBioConfirming(false);
        setBioConfirmPass("");
      } else {
        setBioError(t("auth.faceIdUnavailable"));
      }
    } catch {
      setBioError(t("auth.faceIdFailed"));
    } finally {
      setBioBusy(false);
    }
  };

  const disableBio = () => {
    disableBiometric(account.address);
    setBioOn(false);
  };

  const [keepOn, setKeepOn] = useState(() => keepUnlockedEnabled(account.address));
  const toggleKeepUnlocked = () => {
    const next = !keepOn;
    setKeepOn(next);
    void setKeepUnlocked(account.address, next);
  };

  const on = status?.subscribed === true;
  const unsupported = status !== null && !status.supported;
  const modalBusy = busy || bioBusy;
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const { dismiss } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    onDismiss: modalBusy ? false : onClose,
  });

  return createPortal(
    <div
      ref={scrimRef}
      className="modal-scrim center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div
        ref={panelRef}
        className="modal sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="preferences-title"
      >
        <div className="modal-head">
          <h3 id="preferences-title">{t("account.preferences")}</h3>
          <button
            className="icon-btn"
            type="button"
            onClick={dismiss}
            aria-label={t("action.close")}
            disabled={modalBusy}
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="modal-body modal-scroll">
          <AppearanceSettings />
          <div className="dm-div" />
          <div className="dm-sec">
            <div className="consent-card">
              <div className="consent-top">
                <div>
                  <div className="consent-title" id={`${uid}-push`}>
                    {t("prefs.push")}
                  </div>
                  <p className="consent-desc">{t("prefs.pushHint")}</p>
                  <p className="consent-desc">{t("prefs.pushContent")}</p>
                </div>
                <label className="switch">
                  <input
                    type="checkbox"
                    aria-labelledby={`${uid}-push`}
                    checked={on}
                    disabled={busy || status === null || unsupported}
                    onChange={toggle}
                  />
                  <span className="toggle-ui" />
                </label>
              </div>
              <div className={`consent-status ${on ? "cs-on" : "cs-off"}`}>
                <span className="cs-dot" />
                {status === null
                  ? t("prefs.pushChecking")
                  : unsupported
                    ? t("prefs.pushUnsupported")
                    : on
                      ? t("prefs.pushOn")
                      : t("prefs.pushOff")}
              </div>
            </div>
            {note ? <p className="dm-note">{note}</p> : null}
            {unsupported ? <p className="dm-note">{PUSH_FAILURE_NOTE.unsupported}</p> : null}
          </div>

          <div className="dm-div" />
          <div className="dm-sec">
            <div className="consent-card">
              <div className="consent-top">
                <div>
                  <div className="consent-title" id={`${uid}-keep`}>
                    {t("prefs.stay")}
                  </div>
                  <p className="consent-desc">{t("prefs.stayHint")}</p>
                </div>
                <label className="switch">
                  <input
                    type="checkbox"
                    aria-labelledby={`${uid}-keep`}
                    checked={keepOn}
                    onChange={toggleKeepUnlocked}
                  />
                  <span className="toggle-ui" />
                </label>
              </div>
              <div className={`consent-status ${keepOn ? "cs-on" : "cs-off"}`}>
                <span className="cs-dot" />
                {keepOn ? t("prefs.stayOn") : t("prefs.stayOff")}
              </div>
            </div>
          </div>

          {hasVault ? (
            <>
              <div className="dm-div" />
              <div className="dm-sec">
                <div className="consent-card">
                  <div className="consent-top">
                    <div>
                      <div className="consent-title" id={`${uid}-bio`}>
                        {t("prefs.faceId")}
                      </div>
                      <p className="consent-desc">{t("prefs.faceIdHint")}</p>
                    </div>
                    <label className="switch">
                      <input
                        type="checkbox"
                        aria-labelledby={`${uid}-bio`}
                        checked={bioOn}
                        disabled={bioBusy || !bioSupported}
                        onChange={() => (bioOn ? disableBio() : startBioEnroll())}
                      />
                      <span className="toggle-ui" />
                    </label>
                  </div>
                  <div className={`consent-status ${bioOn ? "cs-on" : "cs-off"}`}>
                    <span className="cs-dot" />
                    {!bioSupported
                      ? t("prefs.faceIdUnsupported")
                      : bioOn
                        ? t("prefs.faceIdOn")
                        : t("prefs.faceIdOff")}
                  </div>
                </div>
                {bioConfirming ? (
                  <label className="fld u-gap-top">
                    <p className="dm-subhead">{t("prefs.confirmPassphrase")}</p>
                    <div className="settings-inline-row">
                      <input
                        className="text-in"
                        type="password"
                        autoComplete="current-password"
                        value={bioConfirmPass}
                        onChange={(e) => setBioConfirmPass(e.target.value)}
                        disabled={bioBusy}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void confirmBioEnroll();
                        }}
                      />
                      <button
                        className="ghost-btn"
                        type="button"
                        disabled={bioBusy || !bioConfirmPass}
                        onClick={() => void confirmBioEnroll()}
                      >
                        {bioBusy ? t("state.checking") : t("action.confirm")}
                      </button>
                    </div>
                  </label>
                ) : null}
                {bioError ? <p className="dm-note">{bioError}</p> : null}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
