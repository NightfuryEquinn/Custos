import { getConsent, onConsentChange, setConsent } from "@/frontend/auth/lib/consent";
import { identityStorage } from "@/frontend/auth/lib/identity-storage";
import { withoutFragment } from "@/frontend/lib/analytics";
import { api } from "@/frontend/lib/api";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { useEffect, useSyncExternalStore } from "react";

/**
 * Drop an event unless the signed-in account still allows it. The scripts stay on the page
 * once loaded, so this is what makes switching off, or signing out, stop them at once.
 */
function beforeSend<T extends { url: string }>(event: T): T | null {
  const address = identityStorage.session();

  return address && getConsent(address) ? withoutFragment(event) : null;
}

/** Load visit and speed statistics only for an account that turned them on. */
export function AnalyticsGate({ address }: { address: string }) {
  const on = useSyncExternalStore(onConsentChange, () => getConsent(address));

  useEffect(() => {
    api.consent
      .get()
      .then(({ consent }) => setConsent(address, consent.analyticsOptedIn === true))
      .catch(() => {
        /* Offline: keep the last known answer. */
      });
  }, [address]);

  if (!on) return null;

  return (
    <>
      <Analytics beforeSend={beforeSend} />
      <SpeedInsights beforeSend={beforeSend} />
    </>
  );
}
