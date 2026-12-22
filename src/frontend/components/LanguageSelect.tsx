import { useLocale, useT } from "@/frontend/lib/hooks/useT";
import { setLocale } from "@/lib/i18n";
import { LOCALE_NAMES, LOCALES } from "@/lib/i18n/locale";

/** Switch the interface language in place. Each language is named in itself. */
export function LanguageSelect({ className = "" }: { className?: string }) {
  const locale = useLocale();
  const t = useT();

  return (
    <div
      className={`seg language-select ${className}`}
      role="group"
      aria-label={t("common.language")}
    >
      {LOCALES.map((option) => (
        <button
          key={option}
          type="button"
          lang={option}
          className={"seg-btn" + (option === locale ? " active" : "")}
          aria-pressed={option === locale}
          onClick={() => setLocale(option)}
        >
          {LOCALE_NAMES[option]}
        </button>
      ))}
    </div>
  );
}
