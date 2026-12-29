/** The Hushkeibo seal: an open ring keeping one seed, stamped in the accent color. */
export function Seal({ size = 32 }: { size?: number }) {
  return (
    <svg className="seal" viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <rect width="32" height="32" rx="5" fill="var(--accent)" />
      <path
        d="M21.6 9.4a8.6 8.6 0 1 0 2.5 9"
        fill="none"
        stroke="var(--accent-contrast)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="16.4" cy="16" r="2.3" fill="var(--accent-contrast)" />
    </svg>
  );
}
