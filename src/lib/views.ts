/**
 * Every ledger view id — the shared name/order map. Lives here (not
 * @/frontend/lib/types) so both the frontend nav and the server-side profile
 * schema (which validates `navTabs`/`navOrder` on PATCH /profile) can import
 * the same list without a schema depending on frontend UI code. Mirrors the
 * @/lib/accents precedent for the same reason.
 */
export const VIEW_IDS = [
  "overview",
  "daily",
  "nudge",
  "reflections",
  "todos",
  "schedule",
  "meals",
  "foods",
  "exercise",
  "progress",
  "transactions",
  "budgets",
  "recurring",
  "vehicles",
  "categories",
  "piggies",
  "capitals",
  "calculator",
  "insights",
  "transparency",
] as const;

export type ViewId = (typeof VIEW_IDS)[number];

/** Default favorites shown at the top of the menu. */
export const DEFAULT_TAB_IDS = ["overview", "daily", "schedule", "transactions"] as const;

/** How many favorites the menu shows. */
export const TAB_SLOTS = DEFAULT_TAB_IDS.length;
