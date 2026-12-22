import { Icon } from "@/frontend/components/ui";
import { useT } from "@/frontend/lib/hooks/useT";
import { useTheme } from "@/frontend/lib/hooks/useTheme";

export function ThemeToggle() {
  const t = useT();
  const { dark, toggle } = useTheme();

  return (
    <button
      type="button"
      data-search-id="appearance"
      className="icon-btn theme-toggle"
      onClick={toggle}
      aria-label={t(dark ? "common.lightMode" : "common.darkMode")}
    >
      <Icon name={dark ? "sun" : "moon"} size={18} />
    </button>
  );
}
