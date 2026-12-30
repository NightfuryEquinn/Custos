/**
 * Accent color pick — the shared name/hex map. Lives here
 * (not @/frontend/lib/theme) so both the frontend theme module and the
 * server-side profile schema (which validates `accent` on PATCH /profile)
 * can import the same list without a schema depending on frontend UI code.
 *
 * Matches the `[data-accent="x"]` blocks in ledger.css; colors.test.ts checks both.
 */
export const ACCENTS = {
  clay: {
    label: "Persimmon",
    light: "#a44935",
    dark: "#db927e",
    contrastLight: "#ffffff",
    contrastDark: "#191c19",
  },
  moss: {
    label: "Moss",
    light: "#425836",
    dark: "#b2c999",
    contrastLight: "#ffffff",
    contrastDark: "#191c19",
  },
  azure: {
    label: "Indigo",
    light: "#294567",
    dark: "#abc8ed",
    contrastLight: "#ffffff",
    contrastDark: "#191c19",
  },
  berry: {
    label: "Azuki",
    light: "#773f4a",
    dark: "#e3a7b0",
    contrastLight: "#ffffff",
    contrastDark: "#191c19",
  },
  plum: {
    label: "Plum",
    light: "#624567",
    dark: "#d0acd3",
    contrastLight: "#ffffff",
    contrastDark: "#191c19",
  },
  teal: {
    label: "Celadon",
    light: "#325e56",
    dark: "#9dcabc",
    contrastLight: "#ffffff",
    contrastDark: "#191c19",
  },
  amber: {
    label: "Ochre",
    light: "#6c5020",
    dark: "#dfbb80",
    contrastLight: "#ffffff",
    contrastDark: "#191c19",
  },
  steel: {
    label: "Iron gray",
    light: "#46535a",
    dark: "#b1c1c8",
    contrastLight: "#ffffff",
    contrastDark: "#191c19",
  },
  sakura: {
    label: "Sakura",
    light: "#9c3f63",
    dark: "#f0a6bf",
    contrastLight: "#ffffff",
    contrastDark: "#191c19",
  },
  wisteria: {
    label: "Wisteria",
    light: "#5a4a8a",
    dark: "#bdb2ea",
    contrastLight: "#ffffff",
    contrastDark: "#191c19",
  },
  matcha: {
    label: "Matcha",
    light: "#5a6120",
    dark: "#cdd08a",
    contrastLight: "#ffffff",
    contrastDark: "#191c19",
  },
  lagoon: {
    label: "Lagoon",
    light: "#1f5f73",
    dark: "#8fcbdc",
    contrastLight: "#ffffff",
    contrastDark: "#191c19",
  },
} as const;

export type AccentName = keyof typeof ACCENTS;
export const ACCENT_NAMES = Object.keys(ACCENTS) as AccentName[];
export const DEFAULT_ACCENT_NAME: AccentName = "clay";
