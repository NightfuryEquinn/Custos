import { t } from "@/lib/i18n";
import type { CapitalTemplateId } from "@/frontend/lib/types";

export type CapitalTemplate = {
  id: Exclude<CapitalTemplateId, "custom">;
  readonly name: string;
  glyph: string;
  readonly items: string[];
};

/** One starter plan. Its name and items follow the language active when it is picked. */
const template = (id: CapitalTemplate["id"], glyph: string): CapitalTemplate => ({
  id,
  glyph,
  get name() {
    return t(`template.${id}`);
  },
  get items() {
    return t(`template.${id}.items`).split("|");
  },
});

export const CAPITAL_TEMPLATES: CapitalTemplate[] = [
  template("marriage", "💍"),
  template("trip", "✈️"),
  template("car-loan", "🚗"),
  template("house-loan", "🏠"),
];
