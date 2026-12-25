/* ────────────────────────────────────────────────────────────────────
   Theme helpers
   ────────────────────────────────────────────────────────────────────
   The design system lives in styles/ledger.css (tokens for color,
   radius, spacing). This module handles the light/dark preference and
   the accent color pick, and resolves the accent color for
   SVG charts (which can't read CSS custom properties directly).

   Dark theme tokens in ledger.css target WCAG 2.1 AA contrast
   (≥ 4.5:1 normal text, ≥ 3.0:1 large text / UI). resolveAccent() takes
   the current theme as an explicit argument rather than reading the DOM,
   so callers re-render (and repaint charts) on a theme or accent change
   instead of silently keeping a stale color.
   ──────────────────────────────────────────────────────────────────── */

import { ACCENTS, DEFAULT_ACCENT_NAME, type AccentName } from "@/lib/accents";
import { DEFAULT_SURFACE_NAME, SURFACES, type SurfaceName } from "@/lib/surfaces";
export { ACCENTS, ACCENT_NAMES, type AccentName } from "@/lib/accents";
export { SURFACES, SURFACE_NAMES, type SurfaceName } from "@/lib/surfaces";

export type ThemePreference = "light" | "dark" | "system";

const THEME_KEY = "ledger:theme";
const ACCENT_KEY = "ledger:accent";
const SURFACE_KEY = "ledger:surface";
const SIDEBAR_KEY = "ledger:sidebar";

export function getSystemDark(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function getStoredTheme(): ThemePreference {
  try {
    const value = localStorage.getItem(THEME_KEY);
    if (value === "light" || value === "dark" || value === "system") return value;
  } catch {
    /* ignore */
  }
  return "system";
}

export function setStoredTheme(preference: ThemePreference): void {
  try {
    localStorage.setItem(THEME_KEY, preference);
  } catch {
    /* ignore */
  }
}

export function resolveDark(preference: ThemePreference): boolean {
  if (preference === "dark") return true;
  if (preference === "light") return false;
  return getSystemDark();
}

function syncBrowserColor(): void {
  const root = document.documentElement;
  const surface = root.getAttribute("data-surface") as SurfaceName;
  const palette = SURFACES[surface] ?? SURFACES[DEFAULT_SURFACE_NAME];
  const color = root.dataset.theme === "dark" ? palette.swatchDark : palette.swatchLight;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
}

export function applyTheme(dark: boolean): void {
  const root = document.documentElement;
  root.setAttribute("data-theme", dark ? "dark" : "light");
  root.style.colorScheme = dark ? "dark" : "light";
  syncBrowserColor();
}

export function getStoredAccent(): AccentName {
  try {
    const value = localStorage.getItem(ACCENT_KEY);
    if (value && value in ACCENTS) return value as AccentName;
  } catch {
    /* ignore */
  }
  return DEFAULT_ACCENT_NAME;
}

export function setStoredAccent(name: AccentName): void {
  try {
    localStorage.setItem(ACCENT_KEY, name);
  } catch {
    /* ignore */
  }
}

/** Set `data-accent` on `<html>` so the matching ledger.css block applies. */
export function applyAccent(name: AccentName): void {
  document.documentElement.setAttribute("data-accent", name);
}

export function getStoredSurface(): SurfaceName {
  try {
    const value = localStorage.getItem(SURFACE_KEY);
    if (value && value in SURFACES) return value as SurfaceName;
  } catch {
    /* ignore */
  }
  return DEFAULT_SURFACE_NAME;
}

export function setStoredSurface(name: SurfaceName): void {
  try {
    localStorage.setItem(SURFACE_KEY, name);
  } catch {
    /* ignore */
  }
}

/** Set `data-surface` on `<html>` so the matching ledger.css block applies. */
export function applySurface(name: SurfaceName): void {
  document.documentElement.setAttribute("data-surface", name);
  syncBrowserColor();
}

/** Whether this device last left the desktop sidebar collapsed. */
export function getStoredSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === "collapsed";
  } catch {
    return false;
  }
}

/** Remember the desktop sidebar state on this device. */
export function setStoredSidebarCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(SIDEBAR_KEY, collapsed ? "collapsed" : "expanded");
  } catch {
    /* ignore */
  }
}

/** Resolve the hex + contrast pair for an accent name in the given theme. */
export function resolveAccent(name: AccentName, dark: boolean): { hex: string; contrast: string } {
  const tokens = ACCENTS[name] ?? ACCENTS[DEFAULT_ACCENT_NAME];
  return dark
    ? { hex: tokens.dark, contrast: tokens.contrastDark }
    : { hex: tokens.light, contrast: tokens.contrastLight };
}
