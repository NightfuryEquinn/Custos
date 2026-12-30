import { formatLocale } from "@/lib/i18n";
import { useT } from "@/frontend/lib/hooks/useT";
import { useSearchReveal, focusSearchRecord } from "@/frontend/lib/search/reveal";
import { useFadeIn } from "@/frontend/lib/animate";
import { ACCOUNT_STALE_DAYS } from "@/lib/account-retention";
import { APP_VERSION } from "@/lib/version";
import { TimezonePicker } from "@/frontend/components/TimezonePicker";
import { Icon } from "@/frontend/components/ui";
import { api } from "@/frontend/lib/api";
import { dailyTimezoneKey } from "@/frontend/lib/hooks/useDaily";
import type { NavItem } from "@/frontend/lib/nav";
import type { Account, ViewId } from "@/frontend/lib/types";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { ComponentProps } from "react";
import { DataPrivacyModal } from "./components/DataPrivacyModal";
import { ImportExportModal } from "./components/ImportExportModal";
import { Identicon } from "./components/Identicon";
import { CopyrightModal, PrivacyModal, TermsModal } from "./components/LegalModals";
import { NavigationModal } from "./components/NavigationModal";
import { PreferencesModal } from "./components/PreferencesModal";
import { RecoveryReveal } from "./components/RecoveryReveal";
import { SupportModal } from "./components/SupportModal";
import { copyText } from "./lib/clipboard";
import { shortAddr } from "./lib/format";
import { identityStorage } from "./lib/identity-storage";
import { sessionSecrets } from "./lib/session-secrets";

/** Resolve the browser's IANA timezone, falling back to UTC. */
function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return "UTC";
  }
}

/**
 * "09/26" from an ISO timestamp — the month and year a supporter chip reads
 * "Since". UTC, so the same grant reads the same in every timezone.
 */
function supporterChipDate(iso: string): string {
  return new Date(iso).toLocaleDateString(formatLocale(), {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

type AccountMenuProps = Omit<
  ComponentProps<typeof ImportExportModal>,
  "accountAddress" | "onClose"
> & {
  account: Account;
  onSignOut: () => void;
  signingOut?: boolean;
  onTakeTour?: () => void;
  onWhatsNew?: () => void;
  navSidebarItems: readonly NavItem[];
  navTabItems: readonly NavItem[];
  onSaveNavPrefs: (prefs: {
    navOrder: ViewId[];
    navTabs: ViewId[];
    startView?: ViewId;
  }) => Promise<unknown>;
  startView?: ViewId;
};

export function AccountMenu({
  account,
  onSignOut,
  signingOut = false,
  onTakeTour,
  onWhatsNew,
  navSidebarItems,
  navTabItems,
  onSaveNavPrefs,
  startView,
  ...importExportProps
}: AccountMenuProps) {
  const t = useT();
  useSearchReveal(["setting"], (target) => {
    if (
      target.id === "recovery" &&
      !(stored?.vault || stored?.mnemonic || sessionSecrets.get(account.address)?.mnemonic)
    )
      return false;
    const openers: Record<string, () => void> = {
      preferences: () => setPrefsOpen(true),
      navigation: () => setNavOpen(true),
      privacy: () => setDataOpen(true),
      exports: () => setCsvOpen(true),
      recovery: () => setReveal(true),
      support: () => setSupportOpen(true),
      terms: () => setTermsOpen(true),
      "privacy-policy": () => setPrivacyOpen(true),
      copyright: () => setCopyrightOpen(true),
      tour: () => onTakeTour?.(),
      timezone: () => {
        setOpen(true);
        focusSearchRecord("timezone");
      },
      appearance: () => {
        focusSearchRecord("appearance");
      },
    };
    const open = openers[target.id];
    if (!open) return false;
    open();
    return true;
  });
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [dataOpen, setDataOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  useEffect(() => {
    const open = () => setPrefsOpen(true);
    window.addEventListener("hushkeibo:open-push-preferences", open);
    return () => window.removeEventListener("hushkeibo:open-push-preferences", open);
  }, []);
  const [navOpen, setNavOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [copyrightOpen, setCopyrightOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [supporterSince, setSupporterSince] = useState<string | undefined>(undefined);
  const [copied, setCopied] = useState(false);
  const [timezone, setTimezone] = useState(() => browserTimezone());
  const [timezoneSaved, setTimezoneSaved] = useState(false);
  const [tzBusy, setTzBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useFadeIn(menuRef, { active: open });

  useEffect(() => () => clearTimeout(copiedTimer.current), []);

  useEffect(() => {
    api.users
      .me()
      .then(({ user }) => {
        setSupporterSince(user.supporterSince);
        if (user.timezone) {
          setTimezone(user.timezone);
          setTimezoneSaved(true);
          return;
        }
        /* No timezone stored yet: persist the browser's zone so server-side
           reminder times match what the UI shows instead of the app default. */
        const tz = browserTimezone();
        api.users
          .updateMe({ timezone: tz })
          .then(() => {
            setTimezone(tz);
            setTimezoneSaved(true);
            void queryClient.invalidateQueries({
              queryKey: dailyTimezoneKey(account.address.toLowerCase()),
            });
          })
          .catch(() => {});
      })
      .catch(() => {});
  }, [account.address, queryClient]);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Element | null;
      // Portaled pickers render outside `.acct`; ignore their interactions.
      if (target?.closest?.(".picker-scrim")) return;
      if (ref.current && target && !ref.current.contains(target)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !menuRef.current || document.querySelector(".picker-scrim")) return;
      setOpen(false);
      ref.current?.querySelector<HTMLElement>(".acct-chip")?.focus();
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const saveTimezone = async (next: string) => {
    setTimezone(next);
    setTzBusy(true);
    try {
      await api.users.updateMe({ timezone: next });
      void queryClient.invalidateQueries({
        queryKey: dailyTimezoneKey(account.address.toLowerCase()),
      });
      setTimezoneSaved(true);
    } catch {
      api.users
        .me()
        .then(({ user }) => setTimezone(user.timezone ?? browserTimezone()))
        .catch(() => {});
    } finally {
      setTzBusy(false);
    }
  };

  const stored = identityStorage.find(account.address);

  return (
    <div className="acct" data-tour="tour-account" ref={ref}>
      <button
        className="acct-chip"
        aria-label={t("account.label", { codename: account.codename })}
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((o) => !o)}
      >
        <Identicon address={account.address} size={28} radius={9} />
      </button>
      {open ? (
        <div ref={menuRef} className="acct-menu">
          <div className="am-head">
            <Identicon address={account.address} size={40} />
            <div>
              <div className="am-name-row">
                <div className="am-name">{account.codename}</div>
                {supporterSince ? (
                  <span className="am-chip">
                    {t("account.since", { supporterSince: supporterChipDate(supporterSince) })}
                  </span>
                ) : null}
              </div>
              <div className="am-addr num">{shortAddr(account.address)}</div>
            </div>
          </div>
          <div className="am-tz" data-search-id="timezone">
            <p className="am-tz-hint am-tz-hint--warn">
              {t("account.stale", { ACCOUNT_STALE_DAYS })}
            </p>
            <label className="am-tz-label" htmlFor="acct-tz">
              {t("account.timezone")}
            </label>
            <p className="am-tz-hint">{t("account.timezoneHint")}</p>
            <TimezonePicker
              id="acct-tz"
              className="am-tz-select"
              value={timezone}
              disabled={tzBusy}
              onChange={saveTimezone}
            />
            {!timezoneSaved ? <p className="am-tz-note">{t("account.timezonePick")}</p> : null}
          </div>
          <div className="am-div" />
          {onWhatsNew ? (
            <button
              className="am-item"
              type="button"
              onClick={() => {
                onWhatsNew();
                setOpen(false);
              }}
            >
              <Icon name="sparkle" size={16} /> {t("account.whatsNew")}
            </button>
          ) : null}
          <button
            className="am-item"
            type="button"
            onClick={() => {
              setPrefsOpen(true);
              setOpen(false);
            }}
          >
            <Icon name="bell" size={16} /> {t("account.preferences")}
          </button>
          <button
            className="am-item"
            type="button"
            onClick={() => {
              setNavOpen(true);
              setOpen(false);
            }}
          >
            <Icon name="list" size={16} /> {t("navPrefs.title")}
          </button>
          <button
            className="am-item"
            type="button"
            onClick={() => {
              copyText(account.address);
              setCopied(true);
              clearTimeout(copiedTimer.current);
              copiedTimer.current = setTimeout(() => setCopied(false), 1200);
            }}
          >
            <Icon name={copied ? "check" : "copy"} size={16} />{" "}
            {copied ? t("account.addressCopied") : t("account.copyAddress")}
          </button>
          {stored?.vault || stored?.mnemonic || sessionSecrets.get(account.address)?.mnemonic ? (
            <button
              className="am-item"
              type="button"
              onClick={() => {
                setReveal(true);
                setOpen(false);
              }}
            >
              <Icon name="key" size={16} /> {t("account.recoveryPhrase")}
            </button>
          ) : null}
          {stored?.injected ? (
            <div className="am-item am-item--static">
              <Icon name="wallet" size={16} /> {t("account.browserWallet")}
            </div>
          ) : null}
          <button
            className="am-item"
            type="button"
            onClick={() => {
              setDataOpen(true);
              setOpen(false);
            }}
          >
            <Icon name="database" size={16} /> {t("account.dataPrivacy")}
          </button>
          <button
            className="am-item"
            type="button"
            onClick={() => {
              setCsvOpen(true);
              setOpen(false);
            }}
          >
            <Icon name="download" size={16} /> {t("account.importExport")}
          </button>
          <button
            className="am-item"
            type="button"
            onClick={() => {
              setTermsOpen(true);
              setOpen(false);
            }}
          >
            <Icon name="file" size={16} /> {t("account.terms")}
          </button>
          <button
            className="am-item"
            type="button"
            onClick={() => {
              setPrivacyOpen(true);
              setOpen(false);
            }}
          >
            <Icon name="shield" size={16} /> {t("account.privacyPolicy")}
          </button>
          <button
            className="am-item"
            type="button"
            onClick={() => {
              setCopyrightOpen(true);
              setOpen(false);
            }}
          >
            <Icon name="info" size={16} /> {t("account.copyright")}
          </button>
          <button
            className="am-item"
            type="button"
            onClick={() => {
              setSupportOpen(true);
              setOpen(false);
            }}
          >
            <Icon name="sparkle" size={16} /> {t("account.support")}
          </button>
          <div className="am-div" />
          {onTakeTour ? (
            <button
              className="am-item"
              type="button"
              onClick={() => {
                onTakeTour();
                setOpen(false);
              }}
            >
              <Icon name="info" size={16} /> {t("account.tour")}
            </button>
          ) : null}
          <button
            className="am-item danger"
            type="button"
            disabled={signingOut}
            onClick={onSignOut}
          >
            <Icon name="logout" size={16} />{" "}
            {signingOut ? t("state.signingOut") : t("action.signOut")}
          </button>
          <div className="am-version num">v{APP_VERSION}</div>
        </div>
      ) : null}
      {reveal && stored ? (
        <RecoveryReveal identity={stored} onClose={() => setReveal(false)} />
      ) : null}
      {dataOpen ? (
        <DataPrivacyModal
          account={account}
          onClose={() => setDataOpen(false)}
          onSignedOut={onSignOut}
          onExport={() => {
            setDataOpen(false);
            setCsvOpen(true);
          }}
        />
      ) : null}
      {csvOpen ? (
        <ImportExportModal
          {...importExportProps}
          accountAddress={account.address}
          onClose={() => setCsvOpen(false)}
        />
      ) : null}
      {prefsOpen ? (
        <PreferencesModal
          account={account}
          onClose={() => {
            setPrefsOpen(false);
            window.dispatchEvent(new Event("hushkeibo:preferences-closed"));
          }}
        />
      ) : null}
      {navOpen ? (
        <NavigationModal
          sidebarItems={navSidebarItems}
          tabItems={navTabItems}
          startView={startView}
          onSave={onSaveNavPrefs}
          onClose={() => setNavOpen(false)}
        />
      ) : null}
      {termsOpen ? <TermsModal onClose={() => setTermsOpen(false)} /> : null}
      {privacyOpen ? <PrivacyModal onClose={() => setPrivacyOpen(false)} /> : null}
      {copyrightOpen ? <CopyrightModal onClose={() => setCopyrightOpen(false)} /> : null}
      {supportOpen ? <SupportModal onClose={() => setSupportOpen(false)} /> : null}
    </div>
  );
}
