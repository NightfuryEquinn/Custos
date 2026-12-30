/** The Hushkeibo seal: an “h” sheltering one seed, stamped in the accent color. */
export function Seal({ size = 32 }: { size?: number }) {
  return (
    <svg className="seal" viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <rect width="32" height="32" rx="5" fill="var(--accent)" />
      <path
        d="M9.6 6.8v18.4M9.6 18.2a6.4 6.4 0 0 1 12.8 0v7"
        fill="none"
        stroke="var(--accent-contrast)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="16" cy="20.6" r="2.3" fill="var(--accent-contrast)" />
    </svg>
  );
}
