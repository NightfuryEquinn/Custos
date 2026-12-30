import { errorText } from "@/frontend/lib/error-text";
import { rich, useT } from "@/frontend/lib/hooks/useT";
import { t } from "@/lib/i18n";
import { TERMS_VERSION } from "@/lib/legal";
import { useEnter, useRevealMotion } from "@/frontend/lib/animate";
import { Brand } from "@/frontend/components/Brand";
import { LoadingBloom } from "@/frontend/components/LoadingBloom";
import { PasswordInput } from "@/frontend/components/PasswordInput";
import { Icon } from "@/frontend/components/ui";
import { api } from "@/frontend/lib/api";
import type { Account, IdentityRecord } from "@/frontend/lib/types";
import { getAddress } from "ethers";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Identicon } from "./components/Identicon";
import {
  checkQuizAnswers,
  isValidPassphrase,
  needsRewrap,
  pickQuizIndices,
  unwrapSecrets,
  wrapSecrets,
} from "./lib/device-vault";
import {
  biometricAutoUnlockIdentity,
  biometricEnrolled,
  biometricSupported,
  disableBiometric,
  enrollBiometric,
  markAskedToEnrollBiometric,
  unlockWithBiometric,
  wasAskedToEnrollBiometric,
} from "./lib/biometric";
import { copySecret } from "./lib/clipboard";
import { codenameFor } from "./lib/codename";
import { shortAddr } from "./lib/format";
import { identityStorage } from "./lib/identity-storage";
import { sessionSecrets } from "./lib/session-secrets";
import { unlockLedgerKey } from "@/frontend/lib/crypto/unlock";
import { isValidAuthChallenge } from "@/frontend/lib/crypto/e2ee";
import {
  emitNotifyEmailChanged,
  writeCachedNotifyEmail,
} from "@/frontend/lib/hooks/useAccountNotifyEmail";
import { writeCachedBudgetAlertsEnabled } from "@/frontend/lib/hooks/useBudgetAlertsEnabled";
import { markSessionVerified } from "@/frontend/auth/lib/session-trust";
import { hasAnalyticsChoiceMade, markAnalyticsChoiceMade, setConsent } from "./lib/consent";
import { walletClient } from "./lib/wallet";
import { PrivacyModal, TermsModal } from "./components/LegalModals";
import { PassphraseReset } from "./components/PassphraseReset";
import type { ResetIdentity } from "./lib/passphrase-reset";
import { writeCachedNotifyChannel } from "@/frontend/lib/notify-channel-cache";

type DraftWallet = {
  address: string;
  mnemonic: string;
  privateKey: string;
};

type AuthIdn = IdentityRecord & { mnemonic?: string; privateKey?: string };

type AuthScreenProps = {
  onAuth: (account: Account, termsVersion: string | undefined) => void;
};

type AuthMode =
  | "welcome"
  | "create"
  | "quiz"
  | "passphrase"
  | "restore"
  | "device-unlock"
  | "reset"
  | "biometric-offer"
  | "consent-choice";

type AnalyticsChoice = "in" | "out";

/** Full-bleed auth page chrome shared by every AuthMode screen. */
function AuthShell({
  children,
  cardRef,
  tight,
}: {
  children: ReactNode;
  cardRef: RefObject<HTMLDivElement | null>;
  tight?: boolean;
}) {
  return (
    <div className="auth-wrap">
      <div ref={cardRef} className={`auth-card${tight ? " auth-card--tight" : ""}`}>
        {children}
      </div>
    </div>
  );
}

/** Persist vaulted (or injected) identity, unlock E2EE, and enter the app. */
async function finishAuth(
  idn: AuthIdn,
  onAuth: (account: Account, termsVersion: string | undefined) => void,
  analyticsOptIn?: boolean,
) {
  const { message } = await api.auth.challenge(idn.address);
  if (!isValidAuthChallenge(message, idn.address)) {
    throw new Error(t("auth.unexpectedRequest"));
  }
  let signature = await walletClient.sign(idn, message);
  if (Array.isArray(signature)) signature = signature[0]!;
  await api.auth.verify({ address: idn.address, message, signature });
  markSessionVerified(idn.address);
  const codename = codenameFor(idn.address);
  const { user } = await api.users.upsert({ address: idn.address, codename });
  /* Rehydrate after PWA clear: localStorage was wiped, DB still has the email. */
  const savedEmail = user.notifyEmail?.trim() || "";
  writeCachedNotifyEmail(savedEmail);
  if (savedEmail) emitNotifyEmailChanged();
  writeCachedBudgetAlertsEnabled(user.budgetAlertsEnabled !== false);
  writeCachedNotifyChannel(user.notifyChannel);

  if (analyticsOptIn !== undefined) {
    await api.consent.update(analyticsOptIn);
    setConsent(idn.address, analyticsOptIn);
    markAnalyticsChoiceMade(idn.address);
    /* The same screen has the Terms box; unsaved, the Terms gate would ask straight away again. */
    await api.profile.update({ termsVersion: TERMS_VERSION });
  }

  const stored: IdentityRecord = {
    address: idn.address,
    codename,
    injected: !!idn.injected,
    lastSeen: Date.now(),
  };
  if (idn.vault) stored.vault = idn.vault;
  identityStorage.upsert(stored);
  identityStorage.setSession(idn.address);

  if (idn.privateKey && idn.mnemonic) {
    sessionSecrets.set(idn.address, {
      mnemonic: idn.mnemonic,
      privateKey: idn.privateKey,
    });
  }

  await unlockLedgerKey({
    ...idn,
    privateKey: idn.privateKey ?? sessionSecrets.get(idn.address)?.privateKey,
  });
  /* Fetch the terms answer here so Root doesn't need its own post-login
     GET /profile — that extra round trip was what split the loading screen
     into two separate full-screen loaders in a row. */
  const termsVersion = await api.profile
    .get()
    .then(({ profile }) => profile.termsVersion)
    .catch(() => undefined);
  onAuth({ address: idn.address, codename, injected: !!idn.injected }, termsVersion);
}

export function AuthScreen({ onAuth }: AuthScreenProps) {
  const t = useT();
  const [mode, setMode] = useState<AuthMode>("welcome");
  const [draft, setDraft] = useState<DraftWallet | null>(null);
  const [saved, setSaved] = useState(false);
  const [phrase, setPhrase] = useState("");
  const [phraseCopied, setPhraseCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [quizIndices, setQuizIndices] = useState<number[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, string>>({});
  const [passphrase, setPassphrase] = useState("");
  const [passphrase2, setPassphrase2] = useState("");
  const [pendingIdn, setPendingIdn] = useState<IdentityRecord | null>(null);
  const [unlockPass, setUnlockPass] = useState("");
  const [canBiometricUnlock, setCanBiometricUnlock] = useState(false);
  const [offerSource, setOfferSource] = useState<"create" | "unlock" | null>(null);
  const [offerBusy, setOfferBusy] = useState(false);
  const [offerError, setOfferError] = useState("");
  const [pendingUnlockSecrets, setPendingUnlockSecrets] = useState<{
    mnemonic: string;
    privateKey: string;
  } | null>(null);
  const [pendingAuth, setPendingAuth] = useState<AuthIdn | null>(null);
  const [analyticsChoice, setAnalyticsChoice] = useState<AnalyticsChoice | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const identities = identityStorage.list();
  const cardRef = useRef<HTMLDivElement>(null);
  const biometricAbort = useRef<AbortController | null>(null);
  const phraseCopiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(phraseCopiedTimer.current), []);
  useEnter(cardRef);
  useRevealMotion(cardRef);

  const words = useMemo(
    () => (draft?.mnemonic ? draft.mnemonic.split(" ") : []),
    [draft?.mnemonic],
  );

  const reset = () => {
    setMode("welcome");
    setDraft(null);
    setSaved(false);
    setPhrase("");
    setPhraseCopied(false);
    setError("");
    setBusy(false);
    setQuizIndices([]);
    setQuizAnswers({});
    setPassphrase("");
    setPassphrase2("");
    setPendingIdn(null);
    setUnlockPass("");
    setOfferSource(null);
    setOfferBusy(false);
    setOfferError("");
    setPendingUnlockSecrets(null);
    setPendingAuth(null);
    setAnalyticsChoice(null);
    setTermsAccepted(false);
    setTermsOpen(false);
    setPrivacyOpen(false);
  };

  /**
   * Enter the app, prompting for Terms + analytics choice when this browser
   * has not completed that step for the address yet.
   */
  async function enterWithConsentGate(idn: AuthIdn) {
    if (hasAnalyticsChoiceMade(idn.address)) {
      setBusy(true);
      try {
        await finishAuth(idn, onAuth);
      } catch (e) {
        setError(errorText(e, t("error.signIn")));
        setBusy(false);
      }
      return;
    }

    setPendingAuth(idn);
    setAnalyticsChoice(null);
    setTermsAccepted(false);
    setError("");
    setMode("consent-choice");
  }

  /** Persist the signup analytics choice and finish authentication. */
  async function confirmConsentAndEnter() {
    if (!pendingAuth || analyticsChoice === null || !termsAccepted) return;

    setBusy(true);
    setError("");
    try {
      await finishAuth(pendingAuth, onAuth, analyticsChoice === "in");
    } catch (e) {
      setError(errorText(e, t("error.signIn")));
      setBusy(false);
    }
  }

  useEffect(() => {
    if (mode !== "device-unlock" || !pendingIdn) {
      setCanBiometricUnlock(false);
      return;
    }
    let live = true;
    void biometricSupported().then((supported) => {
      if (live) setCanBiometricUnlock(supported && biometricEnrolled(pendingIdn.address));
    });
    return () => {
      live = false;
    };
  }, [mode, pendingIdn]);

  /* Returning user whose server session lapsed: jump straight to their last
     identity's unlock screen so Face ID can prompt with no clicks. */
  const autoRouted = useRef(false);
  useEffect(() => {
    if (autoRouted.current || mode !== "welcome") return;
    const idn = biometricAutoUnlockIdentity();
    if (!idn) return;
    autoRouted.current = true;
    setPendingIdn(idn);
    setMode("device-unlock");
  }, [mode]);

  async function doGenerate() {
    setError("");
    setPhraseCopied(false);
    setBusy(true);
    try {
      setDraft(await walletClient.create());
      setSaved(false);
      setQuizIndices([]);
      setQuizAnswers({});
    } catch {
      setError(t("auth.generateFailed"));
    }
    setBusy(false);
  }

  const startCreate = () => {
    setMode("create");
    setDraft(null);
    setSaved(false);
    void doGenerate();
  };

  /** Advance from phrase screen to the recovery quiz. */
  const startQuiz = () => {
    if (!draft || !saved) return;
    setQuizIndices(pickQuizIndices(words.length, 3));
    setQuizAnswers({});
    setError("");
    setMode("quiz");
  };

  /** After quiz, collect a device passphrase to wrap the vault. */
  const startPassphrase = () => {
    if (!draft) return;
    if (!checkQuizAnswers(words, quizIndices, quizAnswers)) {
      setError(t("auth.wordsMismatch"));
      return;
    }
    setError("");
    setPassphrase("");
    setPassphrase2("");
    setMode("passphrase");
  };

  /** Wrap draft secrets and sign in (after any biometric offer is settled). */
  async function completeSeal() {
    if (!draft) return;
    setBusy(true);
    try {
      const vault = await wrapSecrets(passphrase, {
        mnemonic: draft.mnemonic,
        privateKey: draft.privateKey,
      });
      setBusy(false);
      await enterWithConsentGate({
        address: draft.address,
        mnemonic: draft.mnemonic,
        privateKey: draft.privateKey,
        vault,
      });
    } catch (e) {
      setError(errorText(e, t("error.signIn")));
      setBusy(false);
    }
  }

  /** Validate the new passphrase, then offer Face ID once before sealing. */
  async function sealAndEnter() {
    if (!draft) return;
    setError("");
    if (!isValidPassphrase(passphrase)) {
      setError(t("auth.passphraseShort"));
      return;
    }
    if (passphrase !== passphrase2) {
      setError(t("auth.passphraseMismatch"));
      return;
    }
    /* A record left from an earlier passphrase cannot open the vault about to be written. */
    disableBiometric(draft.address);
    if ((await biometricSupported()) && !wasAskedToEnrollBiometric(draft.address)) {
      setOfferSource("create");
      setOfferError("");
      setMode("biometric-offer");
      return;
    }
    await completeSeal();
  }

  /** Restore from typed recovery phrase → set device passphrase. */
  async function doImport() {
    setError("");
    setBusy(true);
    try {
      const wallet = await walletClient.fromMnemonic(phrase);
      setDraft(wallet);
      setPassphrase("");
      setPassphrase2("");
      setMode("passphrase");
      setBusy(false);
    } catch (e) {
      setError(errorText(e, t("auth.phraseInvalid")));
      setBusy(false);
    }
  }

  /** Known identity on this device — unlock vault or migrate plaintext. */
  async function selectKnown(idn: IdentityRecord) {
    setError("");
    if (idn.injected) {
      await enterWithConsentGate(idn);
      return;
    }

    const session = sessionSecrets.get(idn.address);
    if (session) {
      await enterWithConsentGate({
        ...idn,
        mnemonic: session.mnemonic,
        privateKey: session.privateKey,
      });
      return;
    }

    if (idn.vault) {
      setPendingIdn(idn);
      setUnlockPass("");
      setMode("device-unlock");
      return;
    }

    /* Legacy plaintext — migrate into a vault. */
    if (idn.mnemonic && idn.privateKey) {
      setDraft({
        address: idn.address,
        mnemonic: idn.mnemonic,
        privateKey: idn.privateKey,
      });
      setPassphrase("");
      setPassphrase2("");
      setMode("passphrase");
      return;
    }

    setError(t("auth.needsPhrase"));
  }

  /** Finish sign-in with already-unwrapped vault secrets. */
  async function completeUnlock(secrets: { mnemonic: string; privateKey: string }) {
    if (!pendingIdn?.vault) return;
    setBusy(false);
    await enterWithConsentGate({
      ...pendingIdn,
      mnemonic: secrets.mnemonic,
      privateKey: secrets.privateKey,
      vault: pendingIdn.vault,
    });
  }

  /** Unlock an existing vault with the device passphrase (or Face ID). */
  async function unlockDeviceVault(passphraseOverride?: string, viaBiometric = false) {
    if (!pendingIdn?.vault) return;
    setError("");
    setBusy(true);
    try {
      const passValue = passphraseOverride ?? unlockPass;
      const secrets = await unwrapSecrets(passValue, pendingIdn.vault);
      /* Silently raise an older vault to the current format now that we
         already have the passphrase — never re-prompt just for this. */
      if (needsRewrap(pendingIdn.vault)) {
        try {
          const vault = await wrapSecrets(passValue, secrets);
          identityStorage.upsert({ ...pendingIdn, vault });
          setPendingIdn({ ...pendingIdn, vault });
        } catch {
          /* Keep the existing vault; try again on a future unlock. */
        }
      }
      if (
        !viaBiometric &&
        (await biometricSupported()) &&
        !wasAskedToEnrollBiometric(pendingIdn.address)
      ) {
        setBusy(false);
        setPendingUnlockSecrets(secrets);
        setOfferSource("unlock");
        setOfferError("");
        setMode("biometric-offer");
        return;
      }
      await completeUnlock(secrets);
    } catch (e) {
      setError(errorText(e, t("auth.vaultFailed")));
      setBusy(false);
    }
  }

  /** Sign in with the key a passphrase reset just sealed again. */
  async function continueAfterReset(identity: ResetIdentity) {
    const { mnemonic: _mnemonic, privateKey: _privateKey, ...stored } = identity;
    /* Back to the unlock screen first: it shows any sign-in error and takes the new passphrase. */
    setPendingIdn(stored);
    setUnlockPass("");
    setMode("device-unlock");
    await enterWithConsentGate(identity);
  }

  /** Face ID button on the device-unlock screen. A tap cancels a silent prompt. */
  async function biometricUnlock(silent = false) {
    if (!pendingIdn) return;
    biometricAbort.current?.abort();
    const controller = new AbortController();
    biometricAbort.current = controller;
    setError("");
    if (!silent) setBusy(true);
    let pass: string;
    try {
      pass = await unlockWithBiometric(pendingIdn.address, controller.signal);
    } catch (e) {
      if (controller.signal.aborted) return;
      if (!silent) setError(errorText(e, t("auth.faceIdUnlockFailed")));
      setBusy(false);
      return;
    }
    if (controller.signal.aborted) return;
    await unlockDeviceVault(pass, true);
  }

  /* Prompt as soon as the unlock screen is ready. Browsers that demand a user
     gesture (WebKit) reject instantly — the button below stays as the fallback. */
  const autoTried = useRef(false);
  useEffect(() => {
    if (!canBiometricUnlock || autoTried.current) return;
    autoTried.current = true;
    void biometricUnlock(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canBiometricUnlock]);

  /** Continue past the one-time Face ID offer into the app. */
  async function proceedAfterOffer() {
    const source = offerSource;
    setOfferSource(null);
    if (source === "create") {
      await completeSeal();
    } else if (source === "unlock" && pendingUnlockSecrets) {
      const secrets = pendingUnlockSecrets;
      setPendingUnlockSecrets(null);
      await completeUnlock(secrets);
    }
  }

  /*
   * Known ordering note: for offerSource "create", this enrolls a biometric
   * record before proceedAfterOffer() below has actually sealed and
   * persisted the vault (that happens inside finishAuth, after a server
   * round trip). If that round trip fails, the address ends up with a
   * biometric record but no vault. This fails safe rather than insecure —
   * biometricAutoUnlockIdentity() (biometric.ts) requires idn.vault to be
   * present before it will ever use a biometric record — so the orphaned
   * record is inert, never a way to unlock. Left as a known nit rather than
   * reordering: this is the single most sensitive flow in the app, and a
   * server-outcome-dependent reorder here is a poor trade for a cosmetic
   * cleanup of dead localStorage state.
   */
  async function acceptBiometricOffer() {
    const address = offerSource === "create" ? draft?.address : pendingIdn?.address;
    if (!address) {
      await proceedAfterOffer();
      return;
    }
    const codename =
      offerSource === "create"
        ? codenameFor(address)
        : pendingIdn?.codename || codenameFor(address);
    const passphraseValue = offerSource === "create" ? passphrase : unlockPass;
    setOfferBusy(true);
    setOfferError("");
    let enrolled = false;
    try {
      enrolled = await enrollBiometric(address, codename, passphraseValue);
      if (!enrolled) setOfferError(t("auth.faceIdUnavailable"));
    } catch {
      setOfferError(t("auth.faceIdFailed"));
    }
    setOfferBusy(false);
    if (!enrolled) return;
    markAskedToEnrollBiometric(address);
    await proceedAfterOffer();
  }

  function declineBiometricOffer() {
    const address = offerSource === "create" ? draft?.address : pendingIdn?.address;
    if (address) markAskedToEnrollBiometric(address);
    void proceedAfterOffer();
  }

  async function connectInjected() {
    if (busy) return;

    setError("");
    if (!walletClient.hasInjected()) {
      setError(t("auth.noWallet"));
      return;
    }

    setBusy(true);
    try {
      const accs = await window.ethereum!.request({ method: "eth_requestAccounts" });
      const address = getAddress(accs[0]!);
      await enterWithConsentGate({ address, injected: true });
    } catch (e) {
      setError(errorText(e, t("auth.walletCancelled")));
      setBusy(false);
    }
  }

  if (mode === "create" && !draft) {
    return (
      <AuthShell cardRef={cardRef} tight>
        <div className="gen-load">
          <LoadingBloom label={t("auth.generating")} />
        </div>
      </AuthShell>
    );
  }

  if (mode === "create" && draft) {
    return (
      <AuthShell cardRef={cardRef} tight>
        <button className="auth-back" type="button" onClick={reset}>
          {t("auth.back")}
        </button>
        <h2 className="auth-h2">{t("auth.newIdentity")}</h2>
        <div className="identity-hero">
          <Identicon address={draft.address} size={54} radius={15} />
          <div>
            <div className="ih-name">{codenameFor(draft.address)}</div>
            <div className="ih-addr num">{shortAddr(draft.address)}</div>
          </div>
        </div>
        <div className="recovery">
          <div className="rec-label">
            <Icon name="key" size={15} />{" "}
            {rich(t("auth.phraseWriteDown"), {
              span: (text) => <span className="rec-warn">{text}</span>,
            })}
          </div>
          <div className="phrase-grid">
            {words.map((w, i) => (
              <span key={i} className="word">
                <b>{i + 1}</b>
                {w}
              </span>
            ))}
          </div>
          <div className="rec-row2">
            <button
              className="mini-btn"
              type="button"
              onClick={() => {
                copySecret(draft.mnemonic);
                setPhraseCopied(true);
                clearTimeout(phraseCopiedTimer.current);
                phraseCopiedTimer.current = setTimeout(() => setPhraseCopied(false), 1200);
              }}
            >
              <Icon name={phraseCopied ? "check" : "copy"} size={14} />{" "}
              {phraseCopied ? t("action.copied") : t("action.copy")}
            </button>
            <button className="mini-btn" type="button" onClick={doGenerate}>
              <Icon name="repeat" size={14} /> {t("auth.regenerate")}
            </button>
          </div>
        </div>
        <p className="rec-note2">{t("auth.phraseWarning")}</p>
        <label className="toggle-line">
          <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />{" "}
          <span className="toggle-ui" /> {t("auth.phraseSaved")}
        </label>
        {error ? <div className="auth-error">{error}</div> : null}
        <button
          className="primary-btn lg full"
          type="button"
          disabled={!saved || busy}
          onClick={startQuiz}
        >
          {t("action.continue")}
        </button>
      </AuthShell>
    );
  }

  if (mode === "quiz" && draft) {
    return (
      <AuthShell cardRef={cardRef} tight>
        <button
          className="auth-back"
          type="button"
          onClick={() => {
            setMode("create");
            setError("");
          }}
        >
          {t("auth.back")}
        </button>
        <h2 className="auth-h2">{t("auth.confirmPhrase")}</h2>
        <p className="auth-lead">{t("auth.confirmHint")}</p>
        <div className="vault-quiz">
          {quizIndices.map((idx) => (
            <label key={idx} className="fld-label vault-quiz-row">
              {t("auth.word", { idx: idx + 1 })}
              <input
                className="text-in"
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={quizAnswers[idx] ?? ""}
                onChange={(e) => setQuizAnswers((prev) => ({ ...prev, [idx]: e.target.value }))}
              />
            </label>
          ))}
        </div>
        {error ? <div className="auth-error">{error}</div> : null}
        <button className="primary-btn lg full" type="button" onClick={startPassphrase}>
          {t("action.continue")}
        </button>
      </AuthShell>
    );
  }

  if (mode === "passphrase" && draft) {
    return (
      <AuthShell cardRef={cardRef} tight>
        <button
          className="auth-back"
          type="button"
          onClick={() => {
            setMode(quizIndices.length ? "quiz" : "restore");
            setError("");
          }}
        >
          {t("auth.back")}
        </button>
        <h2 className="auth-h2">{t("auth.devicePassphrase")}</h2>
        <p className="auth-lead">{t("auth.devicePassphraseHint")}</p>
        <label className="fld-label" data-animate="fade-up">
          {t("auth.passphrase")}
          <PasswordInput
            autoComplete="new-password"
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
          />
        </label>
        <label className="fld-label" data-animate="fade-up">
          {t("auth.passphraseConfirm")}
          <PasswordInput
            autoComplete="new-password"
            value={passphrase2}
            onChange={(e) => setPassphrase2(e.target.value)}
          />
        </label>
        <p className="rec-note2">{t("auth.passphraseRule")}</p>
        {error ? <div className="auth-error">{error}</div> : null}
        <button
          className="primary-btn lg full"
          type="button"
          disabled={busy}
          onClick={() => void sealAndEnter()}
        >
          {busy ? t("auth.signing") : t("auth.signEnter")}
        </button>
      </AuthShell>
    );
  }

  if (mode === "device-unlock" && pendingIdn) {
    return (
      <AuthShell cardRef={cardRef} tight>
        <button
          className="auth-back"
          type="button"
          onClick={() => {
            setMode("restore");
            setPendingIdn(null);
            setError("");
          }}
        >
          {t("auth.back")}
        </button>
        <h2 className="auth-h2">{t("auth.unlockDevice")}</h2>
        <p className="auth-lead">{t("auth.unlockDeviceHint")}</p>
        <div className="identity-hero">
          <Identicon address={pendingIdn.address} size={44} radius={12} />
          <div>
            <div className="ih-name">{pendingIdn.codename || codenameFor(pendingIdn.address)}</div>
            <div className="ih-addr num">{shortAddr(pendingIdn.address)}</div>
          </div>
        </div>
        {canBiometricUnlock ? (
          <button
            className="primary-btn lg full face-id-btn"
            type="button"
            disabled={busy}
            onClick={() => void biometricUnlock()}
          >
            <Icon name="shield" size={17} /> {t("auth.unlockFaceId")}
          </button>
        ) : null}
        <label className="fld-label" data-animate="fade-up">
          {canBiometricUnlock ? t("auth.orPassphrase") : t("auth.devicePassphrase")}
          <PasswordInput
            autoComplete="current-password"
            value={unlockPass}
            onChange={(e) => setUnlockPass(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void unlockDeviceVault();
            }}
          />
        </label>
        {error ? <div className="auth-error">{error}</div> : null}
        <button
          className={canBiometricUnlock ? "ghost-btn lg full" : "primary-btn lg full"}
          type="button"
          disabled={busy || !unlockPass}
          onClick={() => void unlockDeviceVault()}
        >
          {busy ? t("auth.unlocking") : t("auth.unlockSignIn")}
        </button>
        <button
          className="link-btn auth-forgot"
          type="button"
          disabled={busy}
          onClick={() => {
            biometricAbort.current?.abort();
            setError("");
            setMode("reset");
          }}
        >
          {t("reset.forgot")}
        </button>
      </AuthShell>
    );
  }

  if (mode === "reset" && pendingIdn) {
    return (
      <AuthShell cardRef={cardRef} tight>
        <PassphraseReset
          address={pendingIdn.address}
          onBack={() => setMode("device-unlock")}
          onReset={continueAfterReset}
        />
      </AuthShell>
    );
  }

  if (mode === "biometric-offer") {
    return (
      <AuthShell cardRef={cardRef} tight>
        <h2 className="auth-h2">{t("auth.offerFaceId")}</h2>
        <p className="auth-lead">{t("auth.offerFaceIdHint")}</p>
        {offerError ? <div className="auth-error">{offerError}</div> : null}
        <button
          className="primary-btn lg full"
          type="button"
          disabled={offerBusy}
          onClick={() => void acceptBiometricOffer()}
        >
          <Icon name="shield" size={17} />{" "}
          {offerBusy ? t("auth.settingUp") : t("auth.enableFaceId")}
        </button>
        <button
          className="ghost-btn lg full u-gap-top"
          type="button"
          disabled={offerBusy}
          onClick={declineBiometricOffer}
        >
          {t("auth.notNow")}
        </button>
      </AuthShell>
    );
  }

  if (mode === "consent-choice" && pendingAuth) {
    const canContinue = termsAccepted && analyticsChoice !== null && !busy;

    return (
      <>
        <AuthShell cardRef={cardRef} tight>
          <h2 className="auth-h2">{t("auth.beforeBegin")}</h2>
          <p className="auth-lead">{t("legal.signupLead")}</p>

          <div className="consent-card auth-share-card">
            <div className="consent-title">{t("legal.signupTitle")}</div>
            <p className="consent-desc">{t("legal.signupBody")}</p>
            <div className="auth-share-choices" role="group" aria-label={t("auth.analyticsChoice")}>
              <button
                type="button"
                className={`auth-share-choice${analyticsChoice === "in" ? " is-selected" : ""}`}
                aria-pressed={analyticsChoice === "in"}
                disabled={busy}
                onClick={() => setAnalyticsChoice("in")}
              >
                <span className="auth-share-choice-label">{t("auth.optIn")}</span>
                <span className="auth-share-choice-hint">{t("auth.optInHint")}</span>
              </button>
              <button
                type="button"
                className={`auth-share-choice${analyticsChoice === "out" ? " is-selected" : ""}`}
                aria-pressed={analyticsChoice === "out"}
                disabled={busy}
                onClick={() => setAnalyticsChoice("out")}
              >
                <span className="auth-share-choice-label">{t("auth.optOut")}</span>
                <span className="auth-share-choice-hint">{t("auth.optOutHint")}</span>
              </button>
            </div>
          </div>

          <label className="toggle-line auth-terms-line">
            <input
              type="checkbox"
              checked={termsAccepted}
              disabled={busy}
              onChange={(e) => setTermsAccepted(e.target.checked)}
            />
            <span className="toggle-ui" />
            <span>
              {rich(t("auth.agree"), {
                a: (text) => (
                  <button
                    type="button"
                    className="link-btn auth-terms-link"
                    onClick={() => setTermsOpen(true)}
                  >
                    {text}
                  </button>
                ),
                p: (text) => (
                  <button
                    type="button"
                    className="link-btn auth-terms-link"
                    onClick={() => setPrivacyOpen(true)}
                  >
                    {text}
                  </button>
                ),
              })}
            </span>
          </label>

          {error ? <div className="auth-error">{error}</div> : null}
          <button
            className="primary-btn lg full"
            type="button"
            disabled={!canContinue}
            onClick={() => void confirmConsentAndEnter()}
          >
            {busy ? t("auth.signing") : t("auth.continueLedger")}
          </button>
        </AuthShell>
        {termsOpen ? <TermsModal onClose={() => setTermsOpen(false)} /> : null}
        {privacyOpen ? <PrivacyModal onClose={() => setPrivacyOpen(false)} /> : null}
      </>
    );
  }

  if (mode === "restore") {
    return (
      <AuthShell cardRef={cardRef} tight>
        <button className="auth-back" type="button" onClick={reset}>
          {t("auth.back")}
        </button>
        <h2 className="auth-h2">{t("auth.welcomeBack")}</h2>
        {identities.length ? (
          <div className="known">
            <span className="known-label">{t("auth.onDevice")}</span>
            {identities.map((i) => (
              <button
                key={i.address}
                className="known-row"
                type="button"
                disabled={busy}
                onClick={() => void selectKnown(i)}
              >
                <Identicon address={i.address} size={40} />
                <span className="kr-main">
                  <span className="kr-name">{i.codename || codenameFor(i.address)}</span>
                  <span className="kr-addr num">{shortAddr(i.address)}</span>
                </span>
                <Icon name="chevR" size={18} />
              </button>
            ))}
          </div>
        ) : null}
        <div className="or-div">
          <span>{t("auth.importPhrase")}</span>
        </div>
        <textarea
          className="phrase-in"
          placeholder={t("auth.phrasePlaceholder")}
          value={phrase}
          onChange={(e) => setPhrase(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
        />
        {error ? <div className="auth-error">{error}</div> : null}
        <button
          className="primary-btn lg full"
          type="button"
          disabled={busy || !phrase.trim()}
          onClick={() => void doImport()}
        >
          {busy ? t("auth.restoring") : t("auth.restore")}
        </button>
        {walletClient.hasInjected() ? (
          <button
            className="ghost-btn full u-gap-top"
            type="button"
            disabled={busy}
            onClick={() => void connectInjected()}
          >
            <Icon name="wallet" size={17} /> {busy ? t("auth.connecting") : t("auth.connectWallet")}
          </button>
        ) : null}
      </AuthShell>
    );
  }

  return (
    <AuthShell cardRef={cardRef}>
      <Brand />
      <h1 className="auth-h1">{t("auth.headline")}</h1>
      <p className="auth-lead">{t("auth.lead")}</p>
      <div className="auth-actions" data-animate="fade-up">
        <button className="primary-btn lg" type="button" onClick={startCreate}>
          <Icon name="shield" size={18} /> {t("auth.createNew")}
        </button>
        <button
          className="ghost-btn lg"
          type="button"
          onClick={() => {
            setError("");
            setMode("restore");
          }}
        >
          <Icon name="key" size={17} /> {t("auth.openExisting")}
        </button>
      </div>
      {walletClient.hasInjected() ? (
        <button
          className="link-btn auth-injected"
          type="button"
          disabled={busy}
          onClick={() => void connectInjected()}
        >
          {busy ? t("auth.connecting") : t("auth.orConnectWallet")}
        </button>
      ) : null}
      {error ? <div className="auth-error auth-error--gap">{error}</div> : null}
    </AuthShell>
  );
}
