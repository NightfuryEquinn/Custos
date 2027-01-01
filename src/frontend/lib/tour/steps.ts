import type { ViewId } from "@/frontend/lib/types";
import { t, type MessageKey } from "@/lib/i18n";
import type { PopperPlacement, StepOptions } from "shepherd.js";

/** Which real Tour action a placeholder step button maps to once runTour binds it. */
type TourButtonKind = "next" | "back" | "complete";

const BUTTON_TEXT = {
  back: "action.back",
  next: "action.next",
  complete: "action.done",
} as const satisfies Record<TourButtonKind, MessageKey>;

type TourId =
  Extract<MessageKey, `tour.${string}.text`> extends `tour.${infer Id}.text` ? Id : never;

/** A step button before runTour.ts binds `kind` to a real Shepherd `action` handler. */
interface TourStepButton {
  text: string;
  classes: string;
  kind: TourButtonKind;
}

type TourStep = Omit<StepOptions, "buttons"> & { id: string; buttons?: TourStepButton[] };

function navTarget(view: ViewId): string {
  return `[data-tour="tour-nav-${view}"]`;
}

function btn(kind: TourButtonKind): TourStepButton {
  return {
    get text() {
      return t(BUTTON_TEXT[kind]);
    },
    classes: kind === "back" ? "shepherd-button-secondary" : "shepherd-button-primary",
    kind,
  };
}

/** Show a page's first tab, where the steps that follow find their targets. */
const firstTab = (tabs: string): Partial<TourStep> => ({
  beforeShowPromise: async () =>
    document.querySelector<HTMLElement>(`[data-tour="${tabs}"] button`)?.click(),
});

/** One step. Its wording comes from the `tour.<id>` messages when the tour starts. */
function step(
  id: TourId,
  element: string,
  on: PopperPlacement = "bottom",
  extra: Partial<TourStep> = {},
): TourStep {
  return {
    id,
    get title() {
      return t(`tour.${id}`);
    },
    get text() {
      return t(`tour.${id}.text`);
    },
    attachTo: { element, on },
    buttons: [btn("back"), btn("next")],
    ...extra,
  };
}

function lastStep(id: TourId, element: string, on: PopperPlacement = "bottom"): TourStep {
  return step(id, element, on, {
    buttons: [btn("back"), btn("complete")],
  });
}

export const SHELL_TOUR_STEPS: TourStep[] = [
  step("shell-nav", '[data-tour="tour-nav"]', "bottom"),
  step("shell-wallet", '[data-tour="tour-wallet"]', "bottom"),
  step("shell-month", '[data-tour="tour-month"]', "bottom"),
  step("shell-action", '[data-tour="tour-page-action"]', "bottom"),
  lastStep("shell-account", '[data-tour="tour-account"]', "bottom"),
];

const VIEW_STEPS: Record<ViewId, TourStep[]> = {
  overview: [
    step("overview-nav", navTarget("overview"), "right"),
    step("overview-level", '[data-tour="tour-home-level"]'),
    step("overview-recent", '[data-tour="tour-home-open-transactions"]'),
    step("overview-today-schedule", '[data-tour="tour-home-open-schedule"]'),
    step("overview-oldest-todo", '[data-tour="tour-home-open-todos"]'),
    lastStep("overview-daily", '[data-tour="tour-home-open-daily"]'),
  ],
  daily: [
    step("daily-nav", navTarget("daily"), "right"),
    step("daily-progress", '[data-tour="tour-daily-progress"]'),
    step("daily-list", '[data-tour="tour-daily-list"]'),
    lastStep("daily-add", '[data-tour="tour-daily-add"]'),
  ],
  nudge: [
    step("nudge-nav", navTarget("nudge"), "right"),
    step("nudge-list", '[data-tour="tour-nudge-list"]'),
    lastStep("nudge-add", '[data-tour="tour-nudge-add"]'),
  ],
  reflections: [
    step("reflections-nav", navTarget("reflections"), "right"),
    step("reflections-times", '[data-tour="tour-reflections-times"]'),
    step("reflections-list", '[data-tour="tour-reflections-list"]'),
    lastStep("reflections-add", '[data-tour="tour-reflections-add"]'),
  ],
  meals: [
    step("meals-nav", navTarget("meals"), "right", firstTab("tour-meals-tabs")),
    step("meals-day", '[data-tour="tour-meals-day"]'),
    step("meals-water", '[data-tour="tour-meals-water"]'),
    step("meals-nutrients", '[data-tour="tour-meals-nutrients"]'),
    step("meals-templates", '[data-tour="tour-meals-tabs"]'),
    step("meals-body", '[data-tour="tour-meals-tabs"]'),
    lastStep("meals-add", '[data-tour="tour-meals-add"]'),
  ],
  foods: [
    step("foods-nav", navTarget("foods"), "right"),
    step("foods-find", '[data-tour="tour-foods-find"]'),
    lastStep("foods-add", '[data-tour="tour-foods-add"]'),
  ],
  exercise: [
    step("exercise-nav", navTarget("exercise"), "right", firstTab("tour-exercise-tabs")),
    step("exercise-day", '[data-tour="tour-exercise-day"]'),
    step("exercise-templates", '[data-tour="tour-exercise-tabs"]'),
    lastStep("exercise-add", '[data-tour="tour-exercise-add"]'),
  ],
  progress: [
    step("progress-nav", navTarget("progress"), "right"),
    step("progress-period", '[data-tour="tour-progress-period"]'),
    lastStep("progress-changes", '[data-tour="tour-progress-changes"]'),
  ],
  todos: [
    step("todos-nav", navTarget("todos"), "right"),
    step("todos-tabs", '[data-tour="tour-todos-tabs"]'),
    lastStep("todos-tasks", '[data-tour="tour-todos-tasks"]'),
  ],
  schedule: [
    step("schedule-nav", navTarget("schedule"), "right"),
    step("schedule-summary", '[data-tour="tour-schedule-summary"]'),
    step("schedule-cal", '[data-tour="tour-schedule-cal"]', "top"),
    lastStep("schedule-agenda", '[data-tour="tour-schedule-agenda"]'),
  ],
  transactions: [
    step("transactions-nav", navTarget("transactions"), "right"),
    step("transactions-search", '[data-tour="tour-txn-toolbar"]'),
    step("transactions-filters", '[data-tour="tour-txn-filters"]'),
    lastStep("transactions-list", '[data-tour="tour-txn-list"]'),
  ],
  budgets: [
    step("budgets-nav", navTarget("budgets"), "right"),
    step("budgets-summary", '[data-tour="tour-budgets-summary"]'),
    lastStep("budgets-list", '[data-tour="tour-budgets-list"]'),
  ],
  calculator: [
    step("calculator-nav", navTarget("calculator"), "right"),
    step("calculator-income", '[data-tour="tour-calculator-income"]'),
    step("calculator-tax", '[data-tour="tour-calculator-tax"]'),
    step("calculator-summary", '[data-tour="tour-calculator-summary"]'),
    step("calculator-allocate", '[data-tour="tour-calculator-allocate"]'),
    lastStep("calculator-apply", '[data-tour="tour-calculator-apply"]', "top"),
  ],
  categories: [
    step("categories-nav", navTarget("categories"), "right"),
    step("categories-toolbar", '[data-tour="tour-categories-toolbar"]'),
    lastStep("categories-tree", '[data-tour="tour-categories-tree"]'),
  ],
  recurring: [
    step("recurring-nav", navTarget("recurring"), "right"),
    step("recurring-summary", '[data-tour="tour-recurring-summary"]'),
    lastStep("recurring-list", '[data-tour="tour-recurring-list"]'),
  ],
  piggies: [
    step("piggies-nav", navTarget("piggies"), "right"),
    lastStep("piggies-grid", '[data-tour="tour-piggies-grid"]'),
  ],
  capitals: [
    step("capitals-nav", navTarget("capitals"), "right"),
    lastStep("capitals-grid", '[data-tour="tour-capitals-grid"]'),
  ],
  vehicles: [
    step("vehicles-nav", navTarget("vehicles"), "right"),
    step("vehicles-insights", '[data-tour="tour-vehicles-insights"]'),
    step("vehicles-grid", '[data-tour="tour-vehicles-grid"]'),
    lastStep("vehicles-log", '[data-tour="tour-vehicles-log"]'),
  ],
  insights: [
    step("insights-nav", navTarget("insights"), "right"),
    step("insights-fx", '[data-tour="tour-insights-fx"]'),
    step("insights-income", '[data-tour="tour-insights-income"]', "top"),
    step("insights-savings", '[data-tour="tour-insights-savings"]', "top"),
    step("insights-donut", '[data-tour="tour-insights-donut"]', "top"),
    step("insights-trend", '[data-tour="tour-insights-trend"]', "top"),
    step("insights-trends", '[data-tour="tour-insights-trends"]', "top"),
    step("insights-habits", '[data-tour="tour-insights-habits"]', "top"),
    lastStep("insights-chart", '[data-tour="tour-insights-chart"]', "top"),
  ],
  transparency: [
    step("transparency-nav", navTarget("transparency"), "right"),
    step("transparency-intro", '[data-tour="tour-transparency-intro"]'),
    step("transparency-infer", '[data-tour="tour-transparency-infer"]'),
    step("transparency-reminders", '[data-tour="tour-transparency-reminders"]'),
    lastStep("transparency-calculations", '[data-tour="tour-transparency-calculations"]'),
  ],
};

export function getViewTourSteps(view: ViewId): TourStep[] {
  return VIEW_STEPS[view];
}
