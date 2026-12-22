import { useT } from "@/frontend/lib/hooks/useT";
import { Icon } from "@/frontend/components/ui";
import { useModalMotion } from "@/frontend/lib/animate";
import { SUPPORT_LINKS } from "@/lib/support-links";
import { useRef } from "react";
import { createPortal } from "react-dom";

type SupportModalProps = {
  onClose: () => void;
};

const TIP_LINKS = SUPPORT_LINKS.filter((l) => l.kind === "tip");

/** Optional funding (tips). Nothing here is a paywall: every feature stays free and ungated. */
export function SupportModal({ onClose }: SupportModalProps) {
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
      <div ref={panelRef} className="modal sm" role="dialog" aria-modal="true">
        <div className="modal-head">
          <h3>{t("account.support")}</h3>
          <button
            className="icon-btn"
            type="button"
            onClick={() => dismiss()}
            aria-label={t("action.close")}
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="modal-body modal-scroll support-body">
          <p className="dm-lead">{t("support.lead")}</p>

          <div className="dm-sec">
            <span className="fld-label">{t("support.tip")}</span>
            <div className="wn-list">
              {TIP_LINKS.map((link) => (
                <a
                  key={link.url}
                  className="am-item"
                  href={link.url}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  <Icon name="sparkle" size={16} /> {link.label}
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
