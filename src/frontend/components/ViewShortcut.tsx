import type { Icon as PhosphorIcon } from "@phosphor-icons/react";

export function ViewShortcut({
  icon: Glyph,
  label,
  onClick,
  tour,
}: {
  icon: PhosphorIcon;
  label: string;
  onClick: () => void;
  tour?: string;
}) {
  return (
    <button
      type="button"
      className="icon-btn view-shortcut"
      aria-label={label}
      data-tour={tour}
      onClick={onClick}
    >
      <Glyph size={20} aria-hidden="true" />
      <span className="view-shortcut-label" aria-hidden="true">
        {label}
      </span>
    </button>
  );
}
