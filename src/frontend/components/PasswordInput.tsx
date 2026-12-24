import { useT } from "@/frontend/lib/hooks/useT";
import { Eye, EyeSlash } from "@phosphor-icons/react";
import { useState, type ComponentProps } from "react";

/** A password field with an eye button that shows what was typed. Hidden by default. */
export function PasswordInput(props: Omit<ComponentProps<"input">, "type" | "className">) {
  const t = useT();
  const [shown, setShown] = useState(false);
  const Glyph = shown ? EyeSlash : Eye;

  return (
    <span className="field-affix">
      <input
        {...props}
        className="text-in"
        type={shown ? "text" : "password"}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
      />
      <button
        type="button"
        className="field-affix-btn"
        aria-label={t("auth.showPassphrase")}
        aria-pressed={shown}
        disabled={props.disabled}
        onClick={() => setShown((was) => !was)}
      >
        <Glyph size={18} />
      </button>
    </span>
  );
}
