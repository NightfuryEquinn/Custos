import { LedgerApp } from "@/frontend/app/LedgerApp";
import { AuthScreen, getSavedAccount, logoutSession, UnlockScreen } from "@/frontend/auth";
import { TermsGate } from "@/frontend/auth/components/TermsGate";
import { FeedbackHost } from "@/frontend/components/Feedback";
import { ActionHints } from "@/frontend/components/ActionHints";
import { LoadingBloom } from "@/frontend/components/LoadingBloom";
import { LanguageSelect } from "@/frontend/components/LanguageSelect";
import { ThemeToggle } from "@/frontend/components/ThemeToggle";
import { api, ApiError } from "@/frontend/lib/api";
import { disablePush } from "@/frontend/lib/push/subscribe";
import { ledgerKeyStore, seriesKeyStore } from "@/frontend/lib/crypto/key-store";
import { unlockLedgerKey } from "@/frontend/lib/crypto/unlock";
import {
  forgetUnlock,
  restoreUnlock,
  sweepExpiredUnlocks,
} from "@/frontend/lib/crypto/unlock-persist";
import { identityStorage } from "@/frontend/auth/lib/identity-storage";
import { sessionSecrets } from "@/frontend/auth/lib/session-secrets";
import { isSessionTrustFresh, markSessionVerified } from "@/frontend/auth/lib/session-trust";
import { isOfflineFailure } from "@/frontend/lib/net/offline-failure";
import { clearCipherCacheForAddress } from "@/frontend/lib/pwa/cipher-cache";
import { clearOutboxForAddress } from "@/frontend/lib/sync/outbox";
import { ThemeProvider } from "@/frontend/lib/hooks/useTheme";
import { MovedNotice } from "@/frontend/components/MovedNotice";
import { TERMS_VERSION } from "@/lib/legal";
import type { Account } from "@/frontend/lib/types";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

/**
 * App root: restores the server session on boot, then renders either
 * the authenticated LedgerApp or the AuthScreen.
 */
export function Root() {
  const queryClient = useQueryClient();
  const [account, setAccount] = useState<Account | null>(null);
  const [booting, setBooting] = useState(true);
  const [cryptoReady, setCryptoReady] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [termsVersion, setTermsVersion] = useState<string | undefined>(undefined);
  const [termsChecked, setTermsChecked] = useState(false);
  /* True once the server has actually answered (accepted or rejected) —
     distinct from termsVersion itself being undefined, which also happens
     on a first-ever check and (below) on an offline check failure. Gating
     on an *unknown* answer offline would trap the user in TermsGate, whose
     only exit (PATCH /profile) cannot succeed offline. */
  const [termsKnown, setTermsKnown] = useState(false);

  /** Re-fetch whether this account has accepted the current Terms. */
  const checkTerms = () => {
    setTermsChecked(false);
    api.profile
      .get()
      .then(({ profile }) => {
        setTermsVersion(profile.termsVersion);
        setTermsKnown(true);
      })
      .catch((err) => {
        if (!isOfflineFailure(err)) {
          // A definite rejection (401/403/404) — treat as "not accepted", same as before.
          setTermsVersion(undefined);
          setTermsKnown(true);
        }
        // Offline: leave termsKnown as it was — don't downgrade a previously
        // known answer, and don't gate on an answer we never got.
      })
      .finally(() => setTermsChecked(true));
  };

  // Restore session; prefer locally-stored codename when it matches.
  useEffect(() => {
    const saved = getSavedAccount();
    /* Set when the server (or the trust window) rejects the session, so a slower
       restoreUnlock cannot bring the account back unlocked afterwards. */
    let rejected = false;
    const reject = () => {
      rejected = true;
      ledgerKeyStore.clear();
      seriesKeyStore.clear();
    };
    void sweepExpiredUnlocks();
    if (saved) {
      // Local-first boot: render UnlockScreen immediately from localStorage —
      // zero network needed — rather than waiting on auth.me() to resolve.
      // Keys remembered from the last 12 hours are restored first (a local IndexedDB
      // read), so a still-valid unlock skips the passphrase screen.
      void restoreUnlock(saved.address).then(() => {
        if (rejected) {
          reject();
          return;
        }
        setAccount(saved);
        setBooting(false);
      });
    }

    checkTerms(); // fired alongside auth.me() below — same session cookie, no added latency
    api.auth
      .me()
      .then(async ({ account: remote }) => {
        markSessionVerified(remote.address);
        const merged =
          saved && saved.address.toLowerCase() === remote.address.toLowerCase()
            ? { ...remote, codename: saved.codename, injected: saved.injected }
            : remote;
        setAccount(merged);
        const idn = identityStorage.find(merged.address);
        const session = sessionSecrets.get(merged.address);
        /* Only auto-unlock from in-memory sessionSecrets — never from localStorage plaintext. */
        const privateKey = session?.privateKey;
        if (privateKey && !idn?.injected) {
          try {
            await unlockLedgerKey({
              ...idn!,
              privateKey,
              mnemonic: session.mnemonic,
            });
            setCryptoReady(true);
          } catch {
            setCryptoReady(false);
          }
        }
      })
      .catch((err) => {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          // A definite, server-answered rejection — sign out, online or not.
          // Only this address's unlock row: another account on the device keeps its cache.
          reject();
          if (saved) void forgetUnlock(saved.address);
          setAccount(null);
          return;
        }
        // Offline / server unreachable: keep the locally-restored account
        // (if any) so UnlockScreen stays reachable, but bound how long a
        // session may be trusted with no server confirmation at all.
        if (saved && !isSessionTrustFresh(saved.address)) {
          reject();
          setAccount(null);
          void forgetUnlock(saved.address);
          void clearCipherCacheForAddress(saved.address);
          /* Also drop any offline writes still queued for this address —
             the whole point of the trust window (session-trust.ts) is that
             a session with no server confirmation for this long shouldn't
             keep accumulating local state, writes included. */
          void clearOutboxForAddress(saved.address);
        }
      })
      .finally(() => setBooting(false));
  }, []);

  const signOut = async () => {
    if (signingOut) return;

    setSigningOut(true);
    const leaving = account?.address;
    try {
      /* The encrypted read cache holds ciphertext plus routine ids, periods and dates.
         It is dropped on an explicit sign-out; queued writes stay so nothing is lost. */
      if (leaving) void clearCipherCacheForAddress(leaving);
      ledgerKeyStore.clear();
      seriesKeyStore.clear();
      sessionSecrets.clearAll();
      await forgetUnlock();
      /* Before the session ends, so the server can drop this browser's notifications too. */
      await disablePush().catch(() => {});
      await logoutSession();
      setAccount(null);
      setCryptoReady(false);
      setTermsVersion(undefined);
      setTermsChecked(false);
      setTermsKnown(false);
      // Decrypted expenses/events/plans otherwise sit in the query cache
      // (keyed by address) for up to the default 5-minute gcTime.
      queryClient.clear();
    } finally {
      setSigningOut(false);
    }
  };

  if (booting || (account && !termsChecked)) {
    return (
      <ThemeProvider>
        <div className="app app--loading">
          <LoadingBloom />
        </div>
      </ThemeProvider>
    );
  }

  const inLedger =
    account &&
    !(termsKnown && termsVersion !== TERMS_VERSION) &&
    (cryptoReady || ledgerKeyStore.isUnlocked(account.address));

  return (
    <ThemeProvider>
      <FeedbackHost />
      <ActionHints />
      {!inLedger && (
        <div className="auth-tools">
          <LanguageSelect />
          <ThemeToggle />
        </div>
      )}
      {account ? (
        termsKnown && termsVersion !== TERMS_VERSION ? (
          <TermsGate onAccepted={setTermsVersion} onSignOut={signOut} signingOut={signingOut} />
        ) : inLedger ? (
          <LedgerApp
            key={account.address.toLowerCase()}
            account={account}
            onSignOut={signOut}
            signingOut={signingOut}
          />
        ) : (
          <UnlockScreen
            account={account}
            onUnlocked={() => setCryptoReady(true)}
            onSignOut={signOut}
            signingOut={signingOut}
          />
        )
      ) : (
        <AuthScreen
          onAuth={(acc, termsVersion) => {
            setAccount(acc);
            setCryptoReady(true);
            /* finishAuth already fetched the terms answer — no need for
                 checkTerms()'s own GET /profile, which was what put a
                 second full-screen loader between login and the ledger. */
            setTermsVersion(termsVersion);
            setTermsKnown(true);
            setTermsChecked(true);
          }}
        />
      )}
      <MovedNotice />
    </ThemeProvider>
  );
}
