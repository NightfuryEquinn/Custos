import { useModalMotion } from "@/frontend/lib/animate";
import { setKeepUnlocked } from "@/frontend/lib/crypto/unlock-persist";
import { useT } from "@/frontend/lib/hooks/useT";
import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NotifyChannelFields, useNotifyChannelDraft } from "./NotifyChannelFields";

/** Which choices are still missing: delivery (per account) and login (per device). */
export type SetupNeeds = { channel: boolean; login: boolean };

type SetupPreferencesModalProps = {
  address: string;
  needs: SetupNeeds;
  /** Called after the exit animation, so the parent can unmount the modal. */
  onClosed: () => void;
};

/**
 * Asks for the preferences this account or device has never set. "Not now" stores nothing,
 * so the question returns the next time Hushkeibo opens.
 */
export function SetupPreferencesModal({ address, needs, onClosed }: SetupPreferencesModalProps) {
  const t = useT();
  const uid = useId();
  const draft = useNotifyChannelDraft();
  const [stay, setStay] = useState(false);
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const { dismiss, requestClose } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    onDismiss: draft.busy ? false : onClosed,
  });

  /** Save delivery first: it can fail, and nothing else should look saved when it does. */
  const save = async () => {
    if (needs.channel && draft.dirty) {
      const saved = await draft.save();
      if (!saved) return;
      if (needs.login) await setKeepUnlocked(address, stay);
      /* Stay open for the code: until it is typed in, no reminder is mailed. */
      if (saved.needsCode) return;
    } else if (needs.login) await setKeepUnlocked(address, stay);
    requestClose(onClosed);
  };

  return createPortal(
    /* A click outside must not count as an answer, so only the buttons and Escape close it. */
    <div ref={scrimRef} className="modal-scrim center">
      <div
        ref={panelRef}
        className="modal sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${uid}-title`}
      >
        <div className="modal-head">
          <h3 id={`${uid}-title`}>{t("setup.title")}</h3>
        </div>
        <div className="modal-body modal-scroll">
          {needs.channel ? (
            <section className="dm-sec">
              <span className="fld-label">{t("setup.notifications")}</span>
              <NotifyChannelFields draft={draft} />
            </section>
          ) : null}
          {needs.channel && needs.login ? <div className="dm-div" /> : null}
          {needs.login ? (
            <section className="dm-sec">
              <span className="fld-label">{t("setup.login")}</span>
              <div className="consent-card">
                <div className="consent-top">
                  <div>
                    <div className="consent-title" id={`${uid}-stay`}>
                      {t("prefs.stay")}
                    </div>
                    <p className="consent-desc">{t("prefs.stayHint")}</p>
                  </div>
                  <label className="switch">
                    <input
                      type="checkbox"
                      aria-labelledby={`${uid}-stay`}
                      checked={stay}
                      disabled={draft.busy}
                      onChange={(e) => setStay(e.target.checked)}
                    />
                    <span className="toggle-ui" />
                  </label>
                </div>
              </div>
            </section>
          ) : null}
          <p className="fld-hint">{t("setup.later")}</p>
        </div>
        <div className="modal-foot">
          <button className="ghost-btn" type="button" disabled={draft.busy} onClick={dismiss}>
            {t("auth.notNow")}
          </button>
          <button
            className="primary-btn"
            type="button"
            disabled={draft.busy || (needs.channel && (draft.loading || !draft.channel))}
            onClick={() => void save()}
          >
            {draft.busy
              ? t("state.saving")
              : draft.unverified
                ? t("action.done")
                : t("action.save")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
