import { errorText } from "@/frontend/lib/error-text";
import { LoadingBloom } from "@/frontend/components/LoadingBloom";
import { EmptyState } from "@/frontend/components/ui";
import type { HealthState } from "@/frontend/lib/hooks/useHealth";
import { useLocale, useT } from "@/frontend/lib/hooks/useT";
import { HEALTH_NOTICE } from "@/lib/i18n/health-notice";
import { useState, type ReactNode } from "react";

/** The health data notice, in the app's language. */
export function HealthNotice({ children }: { children?: ReactNode }) {
  const notice = HEALTH_NOTICE[useLocale()];

  return (
    <div className="health-notice">
      <h2>{notice.title}</h2>
      <p>{notice.lead}</p>
      <dl>
        {notice.sections.map(([heading, body]) => (
          <div key={heading}>
            <dt>{heading}</dt>
            <dd>{body}</dd>
          </div>
        ))}
      </dl>
      {children}
    </div>
  );
}

/** The two separate, unticked choices. Nothing is stored until both are ticked and sent. */
function ConsentForm({ agree, onDecline }: { agree: () => Promise<void>; onDecline: () => void }) {
  const t = useT();
  const notice = HEALTH_NOTICE[useLocale()];
  const [adult, setAdult] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  /** Record the choice on the server, then the page opens by itself. */
  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await agree();
    } catch (err) {
      setError(errorText(err, t("health.saveFailed")));
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className="health-check">
        <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} />
        <span>{notice.adult}</span>
      </label>
      <label className="health-check">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>{notice.agree}</span>
      </label>
      {error ? (
        <p className="auth-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="health-choice">
        <button className="ghost-btn" type="button" onClick={onDecline} disabled={busy}>
          {notice.decline}
        </button>
        <button className="primary-btn" type="submit" disabled={busy || !adult || !agreed}>
          {busy ? t("state.saving") : notice.accept}
        </button>
      </div>
    </form>
  );
}

/** Show a health page only to someone who agreed to the current notice. */
export function HealthGate({
  health,
  onDecline,
  children,
}: {
  health: HealthState;
  onDecline: () => void;
  children: ReactNode;
}) {
  const t = useT();

  if (health.loading)
    return (
      <div className="view view-loading">
        <LoadingBloom />
      </div>
    );
  if (!health.ready)
    return (
      <div className="view">
        <EmptyState title={t("health.offline")} sub={t("health.offlineHint")} />
      </div>
    );
  if (!health.allowed)
    return (
      <div className="view">
        <HealthNotice>
          <ConsentForm agree={health.agree} onDecline={onDecline} />
        </HealthNotice>
      </div>
    );

  return children;
}
