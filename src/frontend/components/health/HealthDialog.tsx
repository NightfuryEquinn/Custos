import { errorText } from "@/frontend/lib/error-text";
import { ConfirmDialog, Icon, IconButton } from "@/frontend/components/ui";
import { useModalMotion } from "@/frontend/lib/animate";
import { toast } from "@/frontend/lib/feedback";
import type { HealthState } from "@/frontend/lib/hooks/useHealth";
import { useT } from "@/frontend/lib/hooks/useT";
import { round2 } from "@/lib/health";
import { t } from "@/lib/i18n";
import { useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

type HealthDialogProps = {
  title: string;
  /** Anything that changes when the form does; compared with its first value to warn on close. */
  value: unknown;
  submitLabel?: string;
  /** Why the form cannot be saved yet; shown beside a disabled button. */
  blocked?: string;
  /** Delete or another secondary action, at the start of the footer. */
  aside?: ReactNode;
  /** Save. Throw an Error whose message can be shown as is. */
  onSubmit: () => Promise<void>;
  onClose: () => void;
  children: ReactNode;
};

/** The one dialog behind every Meals and Exercise form: scrim, header, errors and footer. */
export function HealthDialog({
  title,
  value,
  submitLabel,
  blocked,
  aside,
  onSubmit,
  onClose,
  children,
}: HealthDialogProps) {
  const t = useT();
  const titleId = useId();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [baseline] = useState(() => JSON.stringify(value));
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLFormElement>(null);
  const { dismiss } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    onDismiss: saving ? false : onClose,
    dirty: JSON.stringify(value) !== baseline,
  });

  /** Save once and close, or say what is wrong. */
  const submit = async () => {
    if (saving || blocked) return;
    setSaving(true);
    setError("");
    try {
      await onSubmit();
      onClose();
    } catch (err) {
      setError(errorText(err, t("health.saveFailed")));
      setSaving(false);
    }
  };

  return createPortal(
    <div
      ref={scrimRef}
      className="modal-scrim center"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) dismiss();
      }}
    >
      <form
        ref={panelRef}
        className="modal sm routine-editor"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          /* React bubbles through portals: a dialog opened from this one must not save it too. */
          event.stopPropagation();
          void submit();
        }}
      >
        <div className="modal-head">
          <h3 id={titleId}>{title}</h3>
          <button
            className="icon-btn"
            type="button"
            onClick={() => dismiss()}
            aria-label={t("action.close")}
            disabled={saving}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="modal-body modal-scroll">
          <div className="editor-fields">
            {children}
            {blocked ? <p className="fld-hint">{blocked}</p> : null}
            {error ? (
              <p className="auth-error" role="alert">
                {error}
              </p>
            ) : null}
          </div>
        </div>
        <div className="modal-foot">
          {aside ?? <span />}
          <div className="mf-right">
            <IconButton
              icon="close"
              label={t("action.cancel")}
              onClick={() => dismiss()}
              disabled={saving}
            />
            <button className="primary-btn" type="submit" disabled={saving || !!blocked}>
              {saving ? t("state.saving") : (submitLabel ?? t("action.save"))}
            </button>
          </div>
        </div>
      </form>
    </div>,
    document.body,
  );
}

/** Delete records after asking once, then close the form that showed them. */
export function DeleteButton({
  health,
  ids,
  name,
  onDeleted,
}: {
  health: HealthState;
  ids: string[];
  name: string;
  onDeleted: () => void;
}) {
  const t = useT();
  const [asking, setAsking] = useState(false);

  return (
    <>
      <IconButton
        icon="trash"
        label={t("action.delete")}
        className="ghost-btn danger"
        onClick={() => setAsking(true)}
      />
      {asking ? (
        <ConfirmDialog
          title={t("health.deleteTitle", { name })}
          message={t("health.deleteBody")}
          arm={false}
          onCancel={() => setAsking(false)}
          onConfirm={async () => {
            await health.change({ remove: ids });
            toast(t("health.deleted"));
            onDeleted();
          }}
        />
      ) : null}
    </>
  );
}

/** A labelled number box. Text, not `type=number`, so a mistyped figure is reported, not dropped. */
export function NumberField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const id = useId();

  return (
    <div className="editor-field">
      <label className="fld-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="text-in"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        maxLength={9}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

/**
 * A typed number to two decimals, or NaN. Takes a decimal comma ("1,5") and grouped thousands
 * ("1,500"); signs and exponents such as "1e3" are mistakes, not amounts.
 */
export function parseNumber(typed: string): number {
  const text = typed.trim();
  const plain = /^[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(text)
    ? text.replaceAll(",", "")
    : text.replace(",", ".");

  return /^(\d+\.?\d*|\.\d+)$/.test(plain) ? round2(Number(plain)) : NaN;
}

/** Read an optional number box, or throw a message naming the field and its range. */
export function readNumber(
  label: string,
  text: string,
  min: number,
  max: number,
): number | undefined {
  if (!text.trim()) return undefined;
  const value = parseNumber(text);
  if (!(value >= min && value <= max)) throw new Error(t("health.outOfRange", { label, min, max }));

  return value;
}

/** Read a number box that must be filled in. */
export function needNumber(label: string, text: string, min: number, max: number): number {
  const value = readNumber(label, text, min, max);
  if (value === undefined) throw new Error(t("health.required", { label }));

  return value;
}

/** A stored number as text for its box. */
export const asText = (n: number | undefined) => (n === undefined ? "" : String(round2(n)));
