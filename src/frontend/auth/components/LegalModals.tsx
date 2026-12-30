import { rich, useLocale, useT } from "@/frontend/lib/hooks/useT";
import { HEALTH_SOURCES, LEGAL_EMAIL, PRIVACY, TERMS } from "@/lib/i18n/legal-text";
import { WEBSITE, termsUpdated } from "@/lib/legal";
import { Icon } from "@/frontend/components/ui";
import { useModalMotion } from "@/frontend/lib/animate";
import { Fragment, useRef } from "react";
import { createPortal } from "react-dom";

type LegalModalProps = {
  onClose: () => void;
};

type LegalDocProps = {
  doc: typeof TERMS;
  page: string;
};

const mailLink = (text: string) => <a href={`mailto:${LEGAL_EMAIL}`}>{text}</a>;

/** The Terms or the Privacy Policy, with a link to the copy on the website. */
function LegalDocModal({ onClose, doc, page }: LegalModalProps & LegalDocProps) {
  const t = useT();
  const locale = useLocale();
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const { dismiss } = useModalMotion(scrimRef, panelRef, { variant: "center", onDismiss: onClose });
  const { title, lead, sections } = doc[locale];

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
        aria-labelledby="legal-title"
      >
        <div className="modal-head">
          <h3 id="legal-title">{title}</h3>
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
          <p className="legal-p">{lead}</p>
          {sections.map(([heading, body]) => (
            <Fragment key={heading}>
              <div className="dm-div" />
              <div className="dm-sec">
                <h4 className="fld-label">{heading}</h4>
                <p className="legal-p">{rich(body, { a: mailLink })}</p>
              </div>
            </Fragment>
          ))}
          <div className="dm-div" />
          <p className="legal-p">
            <a
              href={`${WEBSITE}${locale === "en" ? "" : `${locale.toLowerCase()}/`}${page}`}
              target="_blank"
              rel="noreferrer"
            >
              {t("legal.onWebsite")}
            </a>
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Terms & Conditions modal, for the account menu and the acceptance screens. */
export function TermsModal({ onClose }: LegalModalProps) {
  return <LegalDocModal onClose={onClose} doc={TERMS} page="terms.html" />;
}

/** Privacy Policy modal for the account menu. */
export function PrivacyModal({ onClose }: LegalModalProps) {
  return <LegalDocModal onClose={onClose} doc={PRIVACY} page="privacy.html" />;
}

/** Copyright and project license modal for account menu legal links. */
export function CopyrightModal({ onClose }: LegalModalProps) {
  const t = useT();
  const locale = useLocale();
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
            <p className="legal-p">{rich(t("legal.rightsLimits"), { a: mailLink })}</p>
            <p className="legal-p">{HEALTH_SOURCES[locale]}</p>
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
