import { errorText } from "@/frontend/lib/error-text";
import { useT } from "@/frontend/lib/hooks/useT";
import { t } from "@/lib/i18n";
import { useEnter, useRevealMotion } from "@/frontend/lib/animate";
import { Brand } from "@/frontend/components/Brand";
import { PasswordInput } from "@/frontend/components/PasswordInput";
import { Icon } from "@/frontend/components/ui";
import { PassphraseReset } from "@/frontend/auth/components/PassphraseReset";
import type { ResetIdentity } from "@/frontend/auth/lib/passphrase-reset";
import { identityStorage } from "@/frontend/auth/lib/identity-storage";
import {
  unwrapSecrets,
  wrapSecrets,
  isValidPassphrase,
  needsRewrap,
} from "@/frontend/auth/lib/device-vault";
import {
  biometricEnrolled,
  biometricSupported,
  enrollBiometric,
  markAskedToEnrollBiometric,
  unlockWithBiometric,
  wasAskedToEnrollBiometric,
} from "@/frontend/auth/lib/biometric";
import { codenameFor } from "@/frontend/auth/lib/codename";
import { sessionSecrets } from "@/frontend/auth/lib/session-secrets";
import { walletClient } from "@/frontend/auth/lib/wallet";
import { unlockLedgerKey } from "@/frontend/lib/crypto/unlock";
import type { Account, IdentityRecord } from "@/frontend/lib/types";
import { useEffect, useRef, useState } from "react";

type UnlockScreenProps = {
  account: Account;
  onUnlocked: () => void;
  onSignOut: () => void;
  signingOut?: boolean;
};

/** Resolve signing material for unlock (session, vault, or one-shot legacy migration). */
async function materializeIdentity(
  idn: IdentityRecord,
  passphrase: string,
): Promise<IdentityRecord> {
  const session = sessionSecrets.get(idn.address);
  if (session) {
    return { ...idn, mnemonic: session.mnemonic, privateKey: session.privateKey };
  }

  if (idn.vault) {
    if (!passphrase) throw new Error(t("auth.enterPassphrase"));
    const secrets = await unwrapSecrets(passphrase, idn.vault);
    sessionSecrets.set(idn.address, secrets);

    /* Silently raise an older vault (weaker PBKDF2 iteration count) to the
       current format now that we already have the passphrase in hand —
       never re-prompt just for this. Best-effort: a failure here still
       leaves the account usable at its current (still valid) vault. */
    let vault = idn.vault;
    if (needsRewrap(idn.vault)) {
      try {
        vault = await wrapSecrets(passphrase, secrets);
        identityStorage.upsert({ ...idn, vault });
      } catch {
        /* Keep the existing vault; try again on a future unlock. */
      }
    }

    return { ...idn, vault, ...secrets };
  }

  /* Legacy plaintext in memory only — require passphrase to vault before unlock. */
  if (idn.privateKey && idn.mnemonic) {
    if (!passphrase) {
      throw new Error(t("auth.setPassphrase"));
    }
    if (!isValidPassphrase(passphrase)) {
      throw new Error(t("auth.passphraseShort"));
    }
    const vault = await wrapSecrets(passphrase, {
      mnemonic: idn.mnemonic,
      privateKey: idn.privateKey,
    });
    identityStorage.upsert({
      address: idn.address,
      codename: idn.codename,
      vault,
      injected: false,
      lastSeen: Date.now(),
    });
    sessionSecrets.set(idn.address, {
      mnemonic: idn.mnemonic,
      privateKey: idn.privateKey,
    });

    return { ...idn, vault, mnemonic: idn.mnemonic, privateKey: idn.privateKey };
  }

  return idn;
}

export function UnlockScreen({
  account,
  onUnlocked,
  onSignOut,
  signingOut = false,
}: UnlockScreenProps) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [resetting, setResetting] = useState(false);
  const [canBiometricUnlock, setCanBiometricUnlock] = useState(false);
  const [showOffer, setShowOffer] = useState(false);
  const [offerBusy, setOfferBusy] = useState(false);
  const [offerError, setOfferError] = useState("");
  const idn = identityStorage.find(account.address);
  const idnAddress = idn?.address;
  const idnInjected = idn?.injected;
  const session = idn ? sessionSecrets.get(idn.address) : undefined;
  const needsWalletSign = !!idn?.injected || (!session && !idn?.privateKey && !idn?.vault);
  const needsPassphrase = !!idn && !idn.injected && !session && (!!idn.vault || !!idn.privateKey);
  const migrating = !!idn && !idn.injected && !idn.vault && !!idn.privateKey && !!idn.mnemonic;
  const cardRef = useRef<HTMLDivElement>(null);
  const biometricAbort = useRef<AbortController | null>(null);
  useEnter(cardRef);
  useRevealMotion(cardRef);

  useEffect(() => {
    if (!idnAddress || idnInjected) {
      setCanBiometricUnlock(false);
      return;
    }
    let live = true;
    void biometricSupported().then((supported) => {
      if (live) setCanBiometricUnlock(supported && biometricEnrolled(idnAddress));
    });
    return () => {
      live = false;
    };
  }, [idnAddress, idnInjected]);

  async function unlock(passphraseOverride?: string, viaBiometric = false) {
    if (!idn) {
      setError(t("auth.noIdentity"));
      return;
    }
    setError("");
    setBusy(true);
    try {
      const passValue = passphraseOverride ?? passphrase;
      const ready = await materializeIdentity(idn, passValue);
      await unlockLedgerKey(ready);
      if (
        !viaBiometric &&
        needsPassphrase &&
        (await biometricSupported()) &&
        !wasAskedToEnrollBiometric(idn.address)
      ) {
        setBusy(false);
        setShowOffer(true);
        return;
      }
      onUnlocked();
    } catch (e) {
      setError(errorText(e, t("auth.keyFailed")));
    }
    setBusy(false);
  }

  /** Face ID button. A tap cancels a silent prompt already in flight. */
  async function biometricUnlock(silent = false) {
    if (!idn) return;
    biometricAbort.current?.abort();
    const controller = new AbortController();
    biometricAbort.current = controller;
    setError("");
    if (!silent) setBusy(true);
    let pass: string;
    try {
      pass = await unlockWithBiometric(idn.address, controller.signal);
    } catch (e) {
      if (controller.signal.aborted) return;
      if (!silent) setError(errorText(e, t("auth.faceIdUnlockFailed")));
      setBusy(false);
      return;
    }
    if (controller.signal.aborted) return;
    await unlock(pass, true);
  }

  /* Prompt as soon as the screen is ready. Browsers that demand a user gesture
     (WebKit) reject instantly — the button below stays as the fallback. */
  const autoTried = useRef(false);
  useEffect(() => {
    if (!canBiometricUnlock || autoTried.current) return;
    autoTried.current = true;
    void biometricUnlock(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canBiometricUnlock]);

  async function acceptBiometricOffer() {
    if (!idn) return;
    setOfferBusy(true);
    setOfferError("");
    let enrolled = false;
    try {
      enrolled = await enrollBiometric(
        idn.address,
        idn.codename || codenameFor(idn.address),
        passphrase,
      );
      if (!enrolled) setOfferError(t("auth.faceIdUnavailable"));
    } catch {
      setOfferError(t("auth.faceIdFailed"));
    }
    setOfferBusy(false);
    if (!enrolled) return;
    markAskedToEnrollBiometric(idn.address);
    onUnlocked();
  }

  function declineBiometricOffer() {
    if (idn) markAskedToEnrollBiometric(idn.address);
    onUnlocked();
  }

  /** Open the ledger with the key a passphrase reset just sealed again. */
  async function finishReset(identity: ResetIdentity) {
    const { mnemonic, privateKey } = identity;
    sessionSecrets.set(identity.address, { mnemonic, privateKey });
    await unlockLedgerKey(identity);
    onUnlocked();
  }

  if (resetting) {
    return (
      <div className="auth-wrap">
        <div ref={cardRef} className="auth-card">
          <Brand />
          <PassphraseReset
            address={account.address}
            onBack={() => setResetting(false)}
            onReset={finishReset}
          />
        </div>
      </div>
    );
  }

  if (showOffer) {
    return (
      <div className="auth-wrap">
        <div ref={cardRef} className="auth-card">
          <Brand />
          <h1 className="auth-h1">{t("auth.offerFaceId")}</h1>
          {offerError ? <p className="auth-error">{offerError}</p> : null}
          <button
            type="button"
            className="primary-btn lg full"
            disabled={offerBusy}
            onClick={() => void acceptBiometricOffer()}
          >
            <Icon name="shield" size={17} />{" "}
            {offerBusy ? t("auth.settingUp") : t("auth.enableFaceId")}
          </button>
          <button
            type="button"
            className="ghost-btn full u-gap-top"
            disabled={offerBusy}
            onClick={declineBiometricOffer}
          >
            {t("auth.notNow")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-wrap">
      <div ref={cardRef} className="auth-card">
        <Brand />
        <h1 className="auth-h1">{t("auth.unlockLedger")}</h1>
        {canBiometricUnlock ? (
          <button
            type="button"
            className="primary-btn lg full face-id-btn"
            disabled={busy}
            onClick={() => void biometricUnlock()}
          >
            <Icon name="shield" size={17} /> {t("auth.unlockFaceId")}
          </button>
        ) : null}
        {needsPassphrase ? (
          <label className="fld-label" data-animate="fade-up">
            {migrating
              ? t("auth.newPassphrase")
              : canBiometricUnlock
                ? t("auth.orPassphrase")
                : t("auth.devicePassphrase")}
            <PasswordInput
              autoComplete={migrating ? "new-password" : "current-password"}
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void unlock();
              }}
            />
          </label>
        ) : null}
        {error && <p className="auth-error">{error}</p>}
        <button
          type="button"
          className={canBiometricUnlock ? "ghost-btn full" : "primary-btn lg full"}
          disabled={busy || (needsPassphrase && !passphrase)}
          onClick={() => void unlock()}
        >
          {busy ? t("auth.unlocking") : needsWalletSign ? t("auth.signUnlock") : t("auth.unlock")}
        </button>
        {!idn?.injected && !session ? (
          <button
            type="button"
            className="link-btn auth-forgot"
            disabled={busy}
            onClick={() => {
              biometricAbort.current?.abort();
              setError("");
              setResetting(true);
            }}
          >
            {t("reset.forgot")}
          </button>
        ) : null}
        {!idn && walletClient.hasInjected() && (
          <button
            type="button"
            className="ghost-btn full u-gap-top"
            disabled={busy}
            onClick={() => void unlock()}
          >
            {t("auth.connectWallet")}
          </button>
        )}
        <button
          type="button"
          className="ghost-btn full u-gap-top"
          disabled={busy || signingOut}
          onClick={onSignOut}
        >
          {signingOut ? t("state.signingOut") : t("action.signOut")}
        </button>
      </div>
    </div>
  );
}
