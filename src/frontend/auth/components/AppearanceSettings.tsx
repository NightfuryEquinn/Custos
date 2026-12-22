import { LanguageSelect } from "@/frontend/components/LanguageSelect";
import { api } from "@/frontend/lib/api";
import { useT } from "@/frontend/lib/hooks/useT";
import { useTheme } from "@/frontend/lib/hooks/useTheme";
import type { AccentName, SurfaceName } from "@/frontend/lib/theme";
import { ACCENTS, ACCENT_NAMES } from "@/lib/accents";
import { SURFACES, SURFACE_NAMES } from "@/lib/surfaces";
import { useState } from "react";

/** Language, accent and base color. Colors follow the account; language stays on this device. */
export function AppearanceSettings() {
  const t = useT();
  const [accentBusy, setAccentBusy] = useState(false);
  const [surfaceBusy, setSurfaceBusy] = useState(false);
  const { accentName, setAccentName, surfaceName, setSurfaceName, dark } = useTheme();

  /* Repaint immediately, then persist so it follows the account across
     devices; on failure, fall back to whatever the server still has. */
  const pickAccent = async (name: AccentName) => {
    if (accentBusy || name === accentName) return;
    const previous = accentName;
    setAccentName(name);
    setAccentBusy(true);
    try {
      await api.profile.update({ accent: name });
    } catch {
      setAccentName(previous);
    } finally {
      setAccentBusy(false);
    }
  };

  const pickSurface = async (name: SurfaceName) => {
    if (surfaceBusy || name === surfaceName) return;
    const previous = surfaceName;
    setSurfaceName(name);
    setSurfaceBusy(true);
    try {
      await api.profile.update({ surface: name });
    } catch {
      setSurfaceName(previous);
    } finally {
      setSurfaceBusy(false);
    }
  };

  return (
    <>
      <div className="dm-sec" data-search-id="language" tabIndex={-1} data-autofocus>
        <span className="fld-label">{t("common.language")}</span>
        <LanguageSelect />
        <p className="fld-hint">{t("prefs.languageHint")}</p>
      </div>
      <div className="dm-sec">
        <span className="fld-label">{t("prefs.accent")}</span>
        <div className="accent-swatches" role="radiogroup" aria-label={t("prefs.accent")}>
          {ACCENT_NAMES.map((name) => (
            <button
              key={name}
              type="button"
              className={`accent-swatch${name === accentName ? " is-selected" : ""}`}
              style={{ background: ACCENTS[name][dark ? "dark" : "light"] }}
              disabled={accentBusy}
              aria-pressed={name === accentName}
              aria-label={t(`accent.${name}`)}
              title={t(`accent.${name}`)}
              onClick={() => void pickAccent(name)}
            />
          ))}
        </div>
      </div>

      <div className="dm-sec">
        <span className="fld-label">{t("prefs.surface")}</span>
        <div className="accent-swatches" role="radiogroup" aria-label={t("prefs.surface")}>
          {SURFACE_NAMES.map((name) => (
            <button
              key={name}
              type="button"
              className={`accent-swatch${name === surfaceName ? " is-selected" : ""}`}
              style={{ background: SURFACES[name][dark ? "swatchDark" : "swatchLight"] }}
              disabled={surfaceBusy}
              aria-pressed={name === surfaceName}
              aria-label={t(`surface.${name}`)}
              title={t(`surface.${name}`)}
              onClick={() => void pickSurface(name)}
            />
          ))}
        </div>
      </div>
    </>
  );
}
