import { rich, useT } from "@/frontend/lib/hooks/useT";
import { ACCOUNT_STALE_DAYS } from "@/lib/account-retention";
import { termsUpdated } from "@/lib/legal";
import { Icon } from "@/frontend/components/ui";
import { useModalMotion } from "@/frontend/lib/animate";
import { useRef } from "react";
import { createPortal } from "react-dom";

type LegalModalProps = {
  onClose: () => void;
};

/** Terms & Conditions modal for account menu legal links. */
export function TermsModal({ onClose }: LegalModalProps) {
  const t = useT();
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const { dismiss } = useModalMotion(scrimRef, panelRef, { variant: "center", onDismiss: onClose });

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
        className="modal sm modal--wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tnc-title"
      >
        <div className="modal-head">
          <h3 id="tnc-title">{t("legal.terms")}</h3>
          <button
            className="icon-btn"
            type="button"
            onClick={() => dismiss()}
            aria-label={t("action.close")}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="modal-body modal-scroll">
          <p className="dm-lead">{t("legal.updated", { TERMS_UPDATED: termsUpdated() })}</p>

          <div className="dm-sec">
            <span className="fld-label">{t("legal.service")}</span>
            <p className="legal-p">{t("legal.serviceBody")}</p>
          </div>

          <div className="dm-div" />

          <div className="dm-sec">
            <span className="fld-label">{t("legal.hosted")}</span>
            <p className="legal-p">
              {rich(t("legal.hostedBody"), {
                a: (text) => <a href="mailto:xianzyip8@gmail.com">{text}</a>,
              })}
            </p>
          </div>

          <div className="dm-div" />

          <div className="dm-sec">
            <span className="fld-label">{t("legal.data")}</span>
            <p className="legal-p">{t("legal.dataBody", { ACCOUNT_STALE_DAYS })}</p>
          </div>

          <div className="dm-div" />

          <div className="dm-sec">
            <span className="fld-label">{t("legal.reminders")}</span>
            <p className="legal-p">{t("legal.remindersBody")}</p>
          </div>

          <div className="dm-div" />

          <div className="dm-sec">
            <span className="fld-label">{t("legal.sharing")}</span>
            <p className="legal-p">{t("legal.sharingBody")}</p>
          </div>

          <div className="dm-div" />

          <div className="dm-sec">
            <span className="fld-label">{t("legal.health")}</span>
            <p className="legal-p">{t("legal.healthBody")}</p>
          </div>

          <div className="dm-div" />

          <div className="dm-sec">
            <span className="fld-label">{t("legal.disclaimer")}</span>
            <p className="legal-p">{t("legal.disclaimerBody")}</p>
          </div>

          <div className="dm-div" />

          <div className="dm-sec">
            <span className="fld-label">{t("legal.use")}</span>
            <p className="legal-p">{t("legal.useBody")}</p>
          </div>

          <div className="dm-div" />

          <div className="dm-sec">
            <span className="fld-label">{t("legal.license")}</span>
            <p className="legal-p">{t("legal.licenseBody")}</p>
          </div>

          <div className="dm-div" />

          <div className="dm-sec">
            <span className="fld-label">{t("legal.sources")}</span>
            <p className="legal-p">{t("legal.sourcesBody")}</p>
          </div>

          <div className="dm-div" />

          <div className="dm-sec">
            <span className="fld-label">{t("legal.availability")}</span>
            <p className="legal-p">{t("legal.availabilityBody")}</p>
          </div>

          <div className="dm-div" />

          <div className="dm-sec">
            <span className="fld-label">{t("legal.changes")}</span>
            <p className="legal-p">
              {rich(t("legal.changesBody"), {
                a: (text) => <a href="mailto:xianzyip8@gmail.com">{text}</a>,
              })}
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Copyright and project license modal for account menu legal links. */
export function CopyrightModal({ onClose }: LegalModalProps) {
  const t = useT();
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const { dismiss } = useModalMotion(scrimRef, panelRef, { variant: "center", onDismiss: onClose });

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
        aria-labelledby="copyright-title"
      >
        <div className="modal-head">
          <h3 id="copyright-title">{t("search.set.copyright")}</h3>
          <button
            className="icon-btn"
            type="button"
            onClick={() => dismiss()}
            aria-label={t("action.close")}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="modal-body modal-scroll">
          <div className="dm-sec">
            <p className="legal-p legal-p--lead">{t("legal.rights")}</p>
            <p className="legal-p">{t("legal.rightsBody")}</p>
            <p className="legal-p">
              {rich(t("legal.rightsLimits"), {
                a: (text) => <a href="mailto:xianzyip8@gmail.com">{text}</a>,
              })}
            </p>
            <p className="legal-p">{t("legal.sourcesBody")}</p>
            <p className="legal-p">{t("legal.warranty")}</p>
            <p className="dm-note">
              {rich(t("legal.fullText"), { span: (text) => <span className="num">{text}</span> })}
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
