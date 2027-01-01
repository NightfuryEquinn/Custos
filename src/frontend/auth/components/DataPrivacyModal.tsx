import { formatLocale } from "@/lib/i18n";
import { useT } from "@/frontend/lib/hooks/useT";
import { HealthNotice } from "@/frontend/components/health/HealthGate";
import { ConfirmDialog, Icon } from "@/frontend/components/ui";
import { withdrawHealth } from "@/frontend/lib/hooks/useHealth";
import { useQueryClient } from "@tanstack/react-query";
import { api, type ApiSession } from "@/frontend/lib/api";
import { useModalMotion } from "@/frontend/lib/animate";
import { toast } from "@/frontend/lib/feedback";
import { useOutboxEntries } from "@/frontend/lib/sync/useOutbox";
import type { Account } from "@/frontend/lib/types";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DeleteAccountDialog } from "./DeleteAccountDialog";
import { EmailVerify } from "./EmailVerify";
import { getConsent, markAnalyticsChoiceMade, setConsent } from "../lib/consent";
import { clearAllLocalData } from "../lib/identity-storage";
import {
  emitNotifyEmailChanged,
  readCachedNotifyEmail,
  writeCachedNotifyEmail,
} from "@/frontend/lib/hooks/useAccountNotifyEmail";
import { writeCachedBudgetAlertsEnabled } from "@/frontend/lib/hooks/useBudgetAlertsEnabled";
import {
  readCachedNotifyChannel,
  writeCachedNotifyChannel,
} from "@/frontend/lib/notify-channel-cache";
import { allowsEmail } from "@/lib/notify-channel";

/*
 * Data & privacy modal
 * ────────────────────
 * Sections:
 *   1. Active sessions   — list & revoke server sessions
 *   2. Email reminders   — global opt-out for all reminder emails
 *   3. Budget alerts     — email notifications near category limits
 *   4. Analytics         — visit and speed statistics (server-persisted opt-in)
 *   5. Health data      — consent for Meals, Saved Foods, Exercise and Progress, and its withdrawal
 *   6. Local data        — clear sessions, cookies & browser storage
 *   7. Delete account    — remove the account and everything it owns
 */

type DataPrivacyModalProps = {
  account: Account;
  onClose: () => void;
  onSignedOut?: () => void;
  /** Open Exports & imports, to keep a copy before anything is deleted. */
  onExport: () => void;
};

export function DataPrivacyModal({
  account,
  onClose,
  onSignedOut,
  onExport,
}: DataPrivacyModalProps) {
  const t = useT();
  /* Consent: server is the source of truth; localStorage is a warm cache. */
  const [consent, setConsentState] = useState(() => getConsent(account.address));
  const [consentBusy, setConsentBusy] = useState(false);
  const uid = useId();
  const queryClient = useQueryClient();
  /* Null until the server answers, so the section never shows the wrong state. */
  const [healthOn, setHealthOn] = useState<boolean | null>(null);
  const [confirmHealth, setConfirmHealth] = useState(false);

  /* Email reminders: global preference stored on the user record. */
  const [remindersOn, setRemindersOn] = useState(true);
  const [remindersBusy, setRemindersBusy] = useState(false);
  /* Device-only delivery overrides both email switches below. */
  const [emailAllowed, setEmailAllowed] = useState(() => allowsEmail(readCachedNotifyChannel()));

  /* Budget alerts: email preference + notification address. */
  const [budgetAlertsOn, setBudgetAlertsOn] = useState(true);
  const [budgetAlertsBusy, setBudgetAlertsBusy] = useState(false);
  /* Warm from localStorage so a re-auth after PWA clear shows the email
     immediately while /users/me confirms from the database. */
  const [notifyEmail, setNotifyEmail] = useState(() => readCachedNotifyEmail());
  const [notifyEmailDraft, setNotifyEmailDraft] = useState(() => readCachedNotifyEmail());
  const [verifiedEmail, setVerifiedEmail] = useState("");
  const [emailLoading, setEmailLoading] = useState(true);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState("");

  const [sessions, setSessions] = useState<ApiSession[]>([]);
  /* Session id being revoked, or "others" — so only that button shows its busy label. */
  const [revoking, setRevoking] = useState<string | null>(null);
  const sessionsBusy = revoking !== null;
  const [clearBusy, setClearBusy] = useState(false);
  const [error, setError] = useState("");
  const unsynced = useOutboxEntries(account.address).length;
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);
  const [confirmRevokeOthers, setConfirmRevokeOthers] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const { dismiss } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    onDismiss: clearBusy ? false : onClose,
    /* The notification email is saved on blur, which Escape/backdrop skip. */
    dirty: !emailLoading && notifyEmailDraft.trim() !== notifyEmail,
  });

  useEffect(() => {
    api.auth
      .sessions()
      .then(({ sessions: list }) => setSessions(list))
      .catch(() => {});
    api.consent
      .get()
      .then(({ consent: record }) => {
        setConsentState(record.analyticsOptedIn === true);
        setConsent(account.address, record.analyticsOptedIn === true);
        setHealthOn(!!record.healthVersion);
      })
      .catch(() => {});
    api.users
      .me()
      .then(({ user }) => {
        setRemindersOn(user.emailRemindersEnabled !== false);
        setEmailAllowed(allowsEmail(user.notifyChannel));
        writeCachedNotifyChannel(user.notifyChannel);
        setBudgetAlertsOn(user.budgetAlertsEnabled !== false);
        writeCachedBudgetAlertsEnabled(user.budgetAlertsEnabled !== false);
        const email = user.notifyEmail?.trim() || "";
        setNotifyEmail(email);
        setNotifyEmailDraft(email);
        setVerifiedEmail(user.verifiedEmail ?? "");
        writeCachedNotifyEmail(email);
        setEmailError("");
      })
      .catch(() => {
        /* Keep the warm cache when the network fails after a PWA restore. */
        if (!readCachedNotifyEmail()) {
          setEmailError(t("privacy.emailLoadFailed"));
        }
      })
      .finally(() => setEmailLoading(false));
  }, [account.address, t]);

  /* ── Handlers ─────────────────────────────────────────────────── */

  const toggleConsent = async () => {
    const next = !consent;
    setConsentState(next);
    setConsentBusy(true);
    setError("");
    try {
      const { consent: record } = await api.consent.update(next);
      setConsentState(record.analyticsOptedIn === true);
      setConsent(account.address, record.analyticsOptedIn === true);
      markAnalyticsChoiceMade(account.address);
    } catch {
      setConsentState(!next); // revert on failure
      setError(t("privacy.analyticsFailed"));
    } finally {
      setConsentBusy(false);
    }
  };

  const toggleReminders = async () => {
    const next = !remindersOn;
    setRemindersOn(next);
    setRemindersBusy(true);
    setError("");
    try {
      await api.users.updateMe({ emailRemindersEnabled: next });
    } catch {
      setRemindersOn(!next); // revert on failure
      setError(t("privacy.remindersFailed"));
    } finally {
      setRemindersBusy(false);
    }
  };

  const toggleBudgetAlerts = async () => {
    const next = !budgetAlertsOn;
    setBudgetAlertsOn(next);
    writeCachedBudgetAlertsEnabled(next);
    setBudgetAlertsBusy(true);
    setError("");
    try {
      await api.users.updateMe({ budgetAlertsEnabled: next });
    } catch {
      setBudgetAlertsOn(!next);
      writeCachedBudgetAlertsEnabled(!next);
      setError(t("privacy.alertsFailed"));
    } finally {
      setBudgetAlertsBusy(false);
    }
  };

  /** Persist the notification email to the server and local warm cache. */
  const saveNotifyEmail = async () => {
    const next = notifyEmailDraft.trim();
    if (next === notifyEmail) return;
    if (next && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) {
      setEmailError(t("privacy.emailInvalid"));
      return;
    }
    setEmailError("");
    setEmailBusy(true);
    try {
      const { user } = await api.users.updateMe({ notifyEmail: next });
      const saved = user.notifyEmail?.trim() || "";
      setNotifyEmail(saved);
      setNotifyEmailDraft(saved);
      setVerifiedEmail(user.verifiedEmail ?? "");
      writeCachedNotifyEmail(saved);
      emitNotifyEmailChanged();
    } catch {
      setNotifyEmailDraft(notifyEmail);
      setEmailError(t("privacy.emailSaveFailed"));
    } finally {
      setEmailBusy(false);
    }
  };

  /* The revoke/clear handlers let errors propagate: they run inside a
     ConfirmDialog, which shows a failure inline and stays open for a retry. */
  const revokeSession = async (id: string) => {
    setRevoking(id);
    try {
      await api.auth.revokeSession(id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      toast(t("privacy.revoked"));
    } finally {
      setRevoking(null);
    }
  };

  const revokeOthers = async () => {
    setRevoking("others");
    try {
      await api.auth.revokeOtherSessions();
      setSessions((prev) => prev.filter((s) => s.current));
      toast(t("privacy.othersOut"));
    } finally {
      setRevoking(null);
    }
  };

  const clearEverything = async () => {
    setClearBusy(true);
    try {
      /* The wipe of this device must not depend on the network: offline, the server call
         throws, and the keys, cache and queued writes would otherwise stay on disk. */
      let serverReached = true;
      try {
        await api.auth.clearAll();
      } catch {
        serverReached = false;
      }
      clearAllLocalData();
      onSignedOut?.();
      onClose();
      if (!serverReached) {
        toast(t("privacy.clearedOffline"));
      }
    } finally {
      setClearBusy(false);
    }
  };

  /* ── Render ───────────────────────────────────────────────────── */

  return createPortal(
    <div
      ref={scrimRef}
      className="modal-scrim center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div ref={panelRef} className="modal sm modal--wide" role="dialog" aria-modal="true">
        <div className="modal-head">
          <h3>{t("privacy.title")}</h3>
          <button
            className="icon-btn"
            type="button"
            onClick={dismiss}
            aria-label={t("action.close")}
            disabled={clearBusy}
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="modal-body modal-scroll">
          {/* 1. Active sessions */}
          <div className="dm-sec">
            <span className="fld-label">{t("privacy.sessions")}</span>
            <p className="dm-lead">{t("privacy.sessionsHint")}</p>
            <div className="session-list">
              {sessions.length ? (
                sessions.map((s) => (
                  <div key={s.id} className="session-row">
                    <div className="session-main">
                      <div className="session-device">
                        {s.device}
                        {s.current ? t("privacy.thisDevice") : ""}
                      </div>
                      <div className="session-meta num">
                        {t("privacy.lastActive", {
                          value: new Date(s.lastSeenAt).toLocaleString(formatLocale()),
                        })}
                      </div>
                    </div>
                    {!s.current ? (
                      <button
                        className="ghost-btn"
                        type="button"
                        disabled={sessionsBusy}
                        onClick={() => setConfirmRevoke(s.id)}
                      >
                        {revoking === s.id ? t("privacy.revoking") : t("privacy.revoke")}
                      </button>
                    ) : null}
                  </div>
                ))
              ) : (
                <p className="dm-note">{t("privacy.noSessions")}</p>
              )}
            </div>
            {sessions.some((s) => !s.current) ? (
              <button
                className="ghost-btn full u-gap-top"
                type="button"
                disabled={sessionsBusy}
                onClick={() => setConfirmRevokeOthers(true)}
              >
                {revoking === "others" ? t("state.signingOut") : t("privacy.signOutOthers")}
              </button>
            ) : null}
          </div>

          <div className="dm-div" />

          {/* 2. Email reminders (global opt-out) */}
          <div className="dm-sec">
            <span className="fld-label">{t("privacy.emailReminders")}</span>
            <div className="consent-card">
              <div className="consent-top">
                <div>
                  <div className="consent-title" id={`${uid}-reminders`}>
                    {t("privacy.allowEmails")}
                  </div>
                  <p className="consent-desc">{t("privacy.emailsNote")}</p>
                </div>
                <label className="switch">
                  <input
                    type="checkbox"
                    aria-labelledby={`${uid}-reminders`}
                    checked={remindersOn && emailAllowed}
                    disabled={remindersBusy || !emailAllowed}
                    onChange={toggleReminders}
                  />
                  <span className="toggle-ui" />
                </label>
              </div>
              <div className={`consent-status ${remindersOn && emailAllowed ? "cs-on" : "cs-off"}`}>
                <span className="cs-dot" />
                {!emailAllowed
                  ? t("privacy.deviceOnly")
                  : remindersOn
                    ? t("privacy.emailsOn")
                    : t("privacy.emailsOff")}
              </div>
            </div>
          </div>

          <div className="dm-div" />

          {/* 3. Budget alerts */}
          <div className="dm-sec">
            <span className="fld-label">{t("privacy.alerts")}</span>
            <p className="dm-lead">{t("privacy.alertsHint")}</p>
            <div className="consent-card">
              <div className="consent-top">
                <div>
                  <div className="consent-title" id={`${uid}-budget`}>
                    {t("privacy.alertsEmail")}
                  </div>
                  <p className="consent-desc">{t("privacy.alertsEmailHint")}</p>
                </div>
                <label className="switch">
                  <input
                    type="checkbox"
                    aria-labelledby={`${uid}-budget`}
                    checked={budgetAlertsOn && emailAllowed}
                    disabled={budgetAlertsBusy || !emailAllowed}
                    onChange={toggleBudgetAlerts}
                  />
                  <span className="toggle-ui" />
                </label>
              </div>
              <div
                className={`consent-status ${budgetAlertsOn && emailAllowed ? "cs-on" : "cs-off"}`}
              >
                <span className="cs-dot" />
                {!emailAllowed
                  ? t("privacy.deviceOnly")
                  : budgetAlertsOn
                    ? !notifyEmail
                      ? t("privacy.alertsOnNoEmail")
                      : emailLoading || notifyEmail === verifiedEmail
                        ? t("privacy.alertsOnTo", { notifyEmail })
                        : t("privacy.alertsUnconfirmed")
                    : t("privacy.alertsOff")}
              </div>
            </div>

            <label className="fld u-gap-top">
              <p className="dm-subhead">{t("privacy.email")}</p>
              <div className="settings-inline-row">
                <input
                  className="text-in"
                  type="email"
                  placeholder="you@example.com"
                  value={emailLoading ? t("state.loading") : notifyEmailDraft}
                  onChange={(e) => {
                    setNotifyEmailDraft(e.target.value);
                    if (emailError) setEmailError("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void saveNotifyEmail();
                    }
                  }}
                  onBlur={() => {
                    if (!emailLoading && !emailBusy && notifyEmailDraft.trim() !== notifyEmail) {
                      void saveNotifyEmail();
                    }
                  }}
                  disabled={emailLoading || emailBusy}
                  readOnly={emailLoading}
                />
                <button
                  className="ghost-btn"
                  type="button"
                  disabled={emailLoading || emailBusy || notifyEmailDraft.trim() === notifyEmail}
                  onClick={saveNotifyEmail}
                >
                  {emailBusy ? t("state.saving") : t("action.save")}
                </button>
              </div>
              {emailError ? (
                <p className="dm-note" style={{ color: "var(--danger, #c44)" }}>
                  {emailError}
                </p>
              ) : null}
            </label>
            {!emailLoading && !emailError && notifyEmail && notifyEmail !== verifiedEmail ? (
              <EmailVerify
                key={notifyEmail}
                email={notifyEmail}
                onVerified={() => {
                  setVerifiedEmail(notifyEmail);
                  emitNotifyEmailChanged();
                }}
              />
            ) : null}
          </div>

          <div className="dm-div" />

          {/* 4. Analytics consent */}
          <div className="dm-sec">
            <span className="fld-label">{t("privacy.analytics")}</span>
            <div className="consent-card">
              <div className="consent-top">
                <div>
                  <div className="consent-title" id={`${uid}-analytics`}>
                    {t("legal.shareTitle")}
                  </div>
                  <p className="consent-desc">{t("legal.shareBody")}</p>
                </div>
                <label className="switch">
                  <input
                    type="checkbox"
                    aria-labelledby={`${uid}-analytics`}
                    checked={consent}
                    disabled={consentBusy}
                    onChange={toggleConsent}
                  />
                  <span className="toggle-ui" />
                </label>
              </div>
              <div className={`consent-status ${consent ? "cs-on" : "cs-off"}`}>
                <span className="cs-dot" />
                {consent ? t("legal.shareOn") : t("legal.shareOff")}
              </div>
            </div>
            <p className="dm-note">{t("privacy.analyticsNote")}</p>
          </div>

          <div className="dm-div" />

          {/* 5. Health data */}
          <div className="dm-sec">
            <span className="fld-label">{t("privacy.health")}</span>
            {healthOn === null ? null : (
              <p className="dm-lead">{t(healthOn ? "privacy.healthOn" : "privacy.healthOff")}</p>
            )}
            <details className="health-more">
              <summary>
                {t("privacy.healthNotice")}
                <Icon name="chevD" size={16} />
              </summary>
              <HealthNotice />
            </details>
            {healthOn ? (
              <div className="health-choice">
                <button className="ghost-btn" type="button" onClick={onExport}>
                  {t("privacy.healthExport")}
                </button>
                <button
                  className="ghost-btn danger"
                  type="button"
                  onClick={() => setConfirmHealth(true)}
                >
                  {t("privacy.healthWithdraw")}
                </button>
              </div>
            ) : null}
          </div>

          <div className="dm-div" />

          {/* 6. Clear local data */}
          <div className="dm-sec">
            <span className="fld-label">{t("privacy.local")}</span>
            <p className="dm-lead">{t("privacy.localHint")}</p>
            <button
              className="ghost-btn danger full"
              type="button"
              disabled={clearBusy}
              onClick={() => setConfirmClear(true)}
            >
              {clearBusy ? t("state.clearing") : t("privacy.clear")}
            </button>
          </div>

          <div className="dm-div" />

          {/* 7. Delete account */}
          <div className="dm-sec">
            <span className="fld-label">{t("privacy.delete")}</span>
            <p className="dm-lead">{t("privacy.deleteHint")}</p>
            <div className="health-choice">
              <button className="ghost-btn" type="button" onClick={() => setDeleting(true)}>
                {t("privacy.delete")}
              </button>
              <button className="ghost-btn" type="button" onClick={onExport}>
                {t("privacy.healthExport")}
              </button>
            </div>
          </div>

          {error ? (
            <p className="auth-error auth-error--gap" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </div>
      {confirmRevoke ? (
        <ConfirmDialog
          title={t("privacy.revokeTitle")}
          message={t("privacy.revokeConfirm", {
            device: sessions.find((s) => s.id === confirmRevoke)?.device ?? "",
          })}
          confirmLabel={t("action.signOut")}
          pendingLabel={t("state.signingOut")}
          onCancel={() => setConfirmRevoke(null)}
          onConfirm={async () => {
            await revokeSession(confirmRevoke);
            setConfirmRevoke(null);
          }}
        />
      ) : null}
      {confirmRevokeOthers ? (
        <ConfirmDialog
          title={t("privacy.othersTitle")}
          message={t("privacy.othersConfirm")}
          confirmLabel={t("action.signOut")}
          pendingLabel={t("state.signingOut")}
          onCancel={() => setConfirmRevokeOthers(false)}
          onConfirm={async () => {
            await revokeOthers();
            setConfirmRevokeOthers(false);
          }}
        />
      ) : null}
      {confirmHealth ? (
        <ConfirmDialog
          title={t("privacy.healthWithdraw")}
          message={t("privacy.healthConfirm")}
          onCancel={() => setConfirmHealth(false)}
          onConfirm={async () => {
            await withdrawHealth(account.address, queryClient);
            setHealthOn(false);
            setConfirmHealth(false);
            toast(t("privacy.healthDone"));
          }}
        />
      ) : null}
      {deleting ? (
        <DeleteAccountDialog
          address={account.address}
          onCancel={() => setDeleting(false)}
          onDeleted={() => {
            onSignedOut?.();
            onClose();
            toast(t("privacy.deleteDone"));
          }}
        />
      ) : null}
      {confirmClear ? (
        <ConfirmDialog
          title={t("privacy.clearTitle")}
          message={t(unsynced ? "privacy.clearMessageCount" : "privacy.clearMessage", {
            count: unsynced ?? 0,
          })}
          requireText="CLEAR"
          confirmLabel={t("privacy.clearConfirm")}
          pendingLabel={t("state.clearing")}
          onCancel={() => setConfirmClear(false)}
          onConfirm={async () => {
            await clearEverything();
            setConfirmClear(false);
          }}
        />
      ) : null}
    </div>,
    document.body,
  );
}
