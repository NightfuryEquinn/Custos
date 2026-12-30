import { readFileSync } from "node:fs";
import { expect, test } from "bun:test";
import { ACCENTS } from "./accents";
import { SURFACES } from "./surfaces";

const css = readFileSync("src/frontend/styles/ledger.css", "utf8");

/** Custom properties set by the block with exactly this selector. */
function block(selector: string): Record<string, string> {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) throw new Error(`no block for ${selector}`);
  const body = css.slice(start, css.indexOf("}", start));

  return Object.fromEntries([...body.matchAll(/--([\w-]+): (#\w{6});/g)].map((m) => [m[1], m[2]]));
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;

    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);

  return (light! + 0.05) / (dark! + 0.05);
}

const THEMES = [
  { theme: "light", accent: "light", ink: "contrastLight", swatch: "swatchLight" },
  { theme: "dark", accent: "dark", ink: "contrastDark", swatch: "swatchDark" },
] as const;

test("every accent and base color matches its CSS and stays readable", () => {
  const problems: string[] = [];
  const need = (label: string, a: string, b: string, min: number) => {
    const ratio = contrast(a, b);
    if (ratio < min) problems.push(`${label}: ${ratio.toFixed(2)} < ${min}`);
  };

  for (const { theme, accent, ink, swatch } of THEMES) {
    const base = block(`:root[data-theme="${theme}"]`);
    for (const [name, value] of Object.entries(ACCENTS)) {
      const prefix = theme === "dark" ? ':root[data-theme="dark"]' : ":root";
      const rule = block(`${prefix}[data-accent="${name}"]`);
      expect(rule).toEqual({ accent: value[accent], "accent-contrast": value[ink] });
      need(`${theme} ${name} button`, value[accent], value[ink], 4.5);
    }
    for (const [name, value] of Object.entries(SURFACES)) {
      const own =
        name === "bone" ? {} : block(`:root[data-theme="${theme}"][data-surface="${name}"]`);
      const tokens = { ...base, ...own };
      expect(tokens.bg).toBe(value[swatch]);
      for (const layer of ["bg", "surface", "surface-2", "surface-3"]) {
        const ground = tokens[layer]!;
        for (const text of ["ink", "ink-soft", "ink-faint", "danger", "ok", "warn", "saved"])
          need(`${theme} ${name} ${text} on ${layer}`, tokens[text]!, ground, 4.5);
        for (const [pick, hex] of Object.entries(ACCENTS))
          need(`${theme} ${name} accent ${pick} on ${layer}`, hex[accent], ground, 4.5);
      }
      need(`${theme} ${name} strong border`, tokens["border-strong"]!, tokens.surface!, 3);
    }
  }

  expect(problems).toEqual([]);
});
