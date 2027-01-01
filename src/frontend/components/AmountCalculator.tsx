import { IconButton } from "@/frontend/components/ui";
import { useModalMotion } from "@/frontend/lib/animate";
import { evaluateExpression, isPlainNumber } from "@/frontend/lib/arithmetic";
import { useT } from "@/frontend/lib/hooks/useT";
import { Backspace, Calculator, X } from "@phosphor-icons/react";
import { useRef, useState, type FocusEvent } from "react";
import { createPortal } from "react-dom";

/** Keypad rows, as printed on the keys. "C" clears, "⌫" deletes and "=" works out the total. */
const KEYS = ["C", "(", ")", "⌫", ..."789÷", ..."456×", ..."123−", ..."0.=+"];

/** Work out a typed expression written with either keyboard or keypad operators. */
function total(text: string): number | null {
  const value = evaluateExpression(
    text.replaceAll("×", "*").replaceAll("÷", "/").replaceAll("−", "-"),
  );

  return value !== null && value >= 0 ? value : null;
}

/** Print keyboard operators the way the keypad does and drop anything that is not arithmetic. */
function tidy(text: string): string {
  return text
    .replaceAll("*", "×")
    .replaceAll("/", "÷")
    .replaceAll("-", "−")
    .replace(/[^\d.+−×÷() ]/g, "");
}

type AmountCalculatorProps = {
  /** The field's current text, used as the starting sum. */
  value: string;
  /** Receives the result as a plain number. */
  onUse: (value: string) => void;
  disabled?: boolean;
  /**
   * For editors that save when focus leaves the field: called instead when focus leaves
   * this button. Pair it with `isCalculatorFocus` in the field's own blur handler.
   */
  onLeave?: () => void;
};

/** Whether a field's blur only moved focus to its calculator button. */
export function isCalculatorFocus(e: FocusEvent): boolean {
  return e.relatedTarget instanceof Element && !!e.relatedTarget.closest("[data-amount-calc]");
}

/** Calculator icon for a money field. Place it beside the input, in the same wrapper. */
export function AmountCalculator({ value, onUse, disabled, onLeave }: AmountCalculatorProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  /* Flips before focus moves, so the blur that opening causes is not read as leaving. */
  const openRef = useRef(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  /** The input this button belongs to. */
  const field = () => buttonRef.current?.parentElement?.querySelector("input");

  const close = () => {
    setOpen(false);
    openRef.current = false;
    /* An inline editor waits on its field, so return there and not to the button. */
    if (onLeave) requestAnimationFrame(() => field()?.focus());
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="field-affix-btn"
        data-amount-calc=""
        aria-label={t("amountCalc.open")}
        aria-haspopup="dialog"
        disabled={disabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.preventDefault();
          openRef.current = true;
          /* Safari does not focus a clicked button; without this the field would see a plain blur. */
          buttonRef.current?.focus();
          setOpen(true);
        }}
        onBlur={(e) => {
          if (!openRef.current && e.relatedTarget !== field()) onLeave?.();
        }}
      >
        <Calculator size={18} />
      </button>
      {open ? <CalculatorPopup value={value} onUse={onUse} onClose={close} /> : null}
    </>
  );
}

/** The popup itself: a sum, its running total and a keypad. */
function CalculatorPopup({
  value,
  onUse,
  onClose,
}: {
  value: string;
  onUse: (value: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [text, setText] = useState(() => tidy(value));
  const inputRef = useRef<HTMLInputElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const { dismiss, requestClose } = useModalMotion(scrimRef, panelRef, {
    variant: "center",
    onDismiss: onClose,
  });
  const result = total(text);
  const invalid = !!text.trim() && result === null;

  /** Apply one key at the caret. */
  const press = (key: string) => {
    const input = inputRef.current;
    if (!input) return;
    if (key === "C") return setText("");
    if (key === "=") {
      if (result !== null) setText(String(result));
      return;
    }

    const start = input.selectionStart ?? text.length;
    const end = input.selectionEnd ?? text.length;
    if (key === "⌫") input.setRangeText("", start === end ? Math.max(0, start - 1) : start, end);
    else input.setRangeText(key, start, end, "end");
    setText(input.value);
  };

  /** Hand the total to the field. */
  const use = () => {
    if (result === null) return;
    onUse(String(result));
    requestClose(onClose);
  };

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
        className="modal sm amount-calc"
        role="dialog"
        aria-modal="true"
        aria-label={t("amountCalc.title")}
      >
        <div className="modal-head">
          <h3>{t("amountCalc.title")}</h3>
          <button
            className="icon-btn"
            type="button"
            onClick={dismiss}
            aria-label={t("action.close")}
          >
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">
          <input
            ref={inputRef}
            className="text-in amount-calc-sum"
            type="text"
            /* The keypad replaces the on-screen keyboard; a real keyboard still types. */
            inputMode="none"
            autoComplete="off"
            placeholder="0"
            aria-label={t("amountCalc.sum")}
            aria-invalid={invalid || undefined}
            value={text}
            onChange={(e) => setText(tidy(e.target.value))}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              use();
            }}
          />
          <output className="amount-calc-total" aria-live="polite">
            {invalid
              ? t("amountCalc.invalid")
              : result !== null && !isPlainNumber(text)
                ? `= ${result}`
                : ""}
          </output>
          <div className="amount-calc-keys">
            {KEYS.map((key) => (
              <button
                key={key}
                type="button"
                className="amount-calc-key"
                data-kind={/[\d.]/.test(key) ? undefined : "action"}
                aria-label={
                  key === "C"
                    ? t("amountCalc.clear")
                    : key === "⌫"
                      ? t("amountCalc.backspace")
                      : undefined
                }
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => press(key)}
              >
                {key === "⌫" ? <Backspace size={20} /> : key}
              </button>
            ))}
          </div>
        </div>
        <div className="modal-foot">
          <IconButton icon="close" label={t("action.cancel")} onClick={dismiss} />
          <button className="primary-btn" type="button" disabled={result === null} onClick={use}>
            {t("amountCalc.use")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
