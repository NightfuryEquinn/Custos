import type { ViewId } from "@/frontend/lib/types";
import type { PopperPlacement, StepOptions } from "shepherd.js";

/** Which real Tour action a placeholder step button maps to once runTour binds it. */
type TourButtonKind = "next" | "back" | "complete";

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

function btn(text: string, kind: TourButtonKind): TourStepButton {
  return {
    text,
    classes: kind === "back" ? "shepherd-button-secondary" : "shepherd-button-primary",
    kind,
  };
}

function step(
  id: string,
  title: string,
  text: string,
  element: string,
  on: PopperPlacement = "bottom",
  extra: Partial<TourStep> = {},
): TourStep {
  return {
    id,
    title,
    text,
    attachTo: { element, on },
    buttons: [btn("Back", "back"), btn("Next", "next")],
    ...extra,
  };
}

function lastStep(
  id: string,
  title: string,
  text: string,
  element: string,
  on: PopperPlacement = "bottom",
): TourStep {
  return step(id, title, text, element, on, {
    buttons: [btn("Back", "back"), btn("Done", "complete")],
  });
}

export const SHELL_TOUR_STEPS: TourStep[] = [
  step(
    "shell-nav",
    "Navigation",
    "After the tour, open Menu to find your favorites and all pages. Customize the order in Account > Navigation. Use Ctrl or Command + K to search Custos.",
    '[data-tour="tour-nav"]',
    "bottom",
  ),
  step(
    "shell-wallet",
    "Wallets",
    "Switch between wallets or open Manage Wallets to set income, currency, and defaults.",
    '[data-tour="tour-wallet"]',
    "bottom",
  ),
  step(
    "shell-month",
    "Month",
    "Most views are scoped to the selected month. Use the arrows or tap the label to pick another month.",
    '[data-tour="tour-month"]',
    "bottom",
  ),
  step(
    "shell-action",
    "Page Action",
    "Each page's main action sits beside its title.",
    '[data-tour="tour-page-action"]',
    "bottom",
  ),
  lastStep(
    "shell-account",
    "Account",
    "Restart this tab's tour anytime from Take a Tour, or replay any view's tour from the ? beside its title. Theme is in the top bar.",
    '[data-tour="tour-account"]',
    "bottom",
  ),
];

const VIEW_STEPS: Record<ViewId, TourStep[]> = {
  overview: [
    step(
      "overview-nav",
      "Home",
      "This month at a glance — what is left, spent, earned and saved — plus today.",
      navTarget("overview"),
      "right",
    ),
    step(
      "overview-recent",
      "Recent Transactions",
      "The receipt icon opens Transactions. Select any of the five recent entries to edit it.",
      '[data-tour="tour-home-open-transactions"]',
    ),
    step(
      "overview-today-schedule",
      "Today's Schedule",
      "Today's events appear in time order. The calendar icon opens Schedule.",
      '[data-tour="tour-home-open-schedule"]',
    ),
    step(
      "overview-oldest-todo",
      "To-Do",
      "Lists with unfinished tasks appear here. The checklist icon opens all your to-do lists.",
      '[data-tour="tour-home-open-todos"]',
    ),
    lastStep(
      "overview-daily",
      "Daily",
      "See what is left to do today. The arrow opens Daily for your full routine list.",
      '[data-tour="tour-home-open-daily"]',
    ),
  ],
  daily: [
    step(
      "daily-nav",
      "Daily",
      "Repeat routines every day, on selected days, or weekly. Each completion earns 10 points.",
      navTarget("daily"),
      "right",
    ),
    step(
      "daily-progress",
      "Progress",
      "How many are done today, and your lifetime points.",
      '[data-tour="tour-daily-progress"]',
    ),
    step(
      "daily-list",
      "Routines",
      "Tick to complete; select a title to edit. The number beside it is its streak. Open Activity to update past check-ins, or Archived to restore a routine.",
      '[data-tour="tour-daily-list"]',
    ),
    lastStep(
      "daily-add",
      "Add A Routine",
      "Choose a title and recurrence. New routines default to the selected Today or This week period.",
      '[data-tour="tour-daily-add"]',
    ),
  ],
  nudge: [
    step(
      "nudge-nav",
      "Nudge",
      "Repeating reminders for habits like drinking water. Pick how often, from every 30 minutes to every 12 hours, and a goal for the day.",
      navTarget("nudge"),
      "right",
    ),
    step(
      "nudge-list",
      "Your Nudges",
      "Use plus and minus to grow your bloom. Open History to browse daily totals. Reminders stop after your goal and resume tomorrow; turning them off still lets you log progress.",
      '[data-tour="tour-nudge-list"]',
    ),
    lastStep(
      "nudge-add",
      "Add A Nudge",
      "Set the goal, how often it repeats, and the hours it may notify you. Notifications arrive on the devices where you turned them on.",
      '[data-tour="tour-nudge-add"]',
    ),
  ],
  todos: [
    step(
      "todos-nav",
      "To-Do",
      "Organize tasks into separate lists — groceries, work, travel, and more.",
      navTarget("todos"),
      "right",
    ),
    step(
      "todos-tabs",
      "Switch Lists",
      "Each tab is a list. The badge shows completed vs total tasks. Create a list first if you have none yet.",
      '[data-tour="tour-todos-tabs"]',
    ),
    lastStep(
      "todos-tasks",
      "Tasks",
      "Check items off, add new tasks at the bottom, or edit the list with the icons above.",
      '[data-tour="tour-todos-tasks"]',
    ),
  ],
  schedule: [
    step(
      "schedule-nav",
      "Schedule",
      "Plan events and reminders on a calendar tied to your selected month.",
      navTarget("schedule"),
      "right",
    ),
    step(
      "schedule-summary",
      "At A Glance",
      "See how many events you have this month and when your next reminder is due.",
      '[data-tour="tour-schedule-summary"]',
    ),
    step(
      "schedule-cal",
      "Calendar",
      "Click a day to focus it in the agenda below. Click an event chip to edit.",
      '[data-tour="tour-schedule-cal"]',
      "top",
    ),
    lastStep(
      "schedule-agenda",
      "Agenda",
      "Shows what's coming up this week. Select a day on the calendar to focus it here, or click an empty day to add an event.",
      '[data-tour="tour-schedule-agenda"]',
    ),
  ],
  transactions: [
    step(
      "transactions-nav",
      "Transactions",
      "Every expense and income entry for the month, grouped by day — newest first, including by entry time on the same date.",
      navTarget("transactions"),
      "right",
    ),
    step(
      "transactions-search",
      "Search",
      "Filter by note text or category name to find a specific entry.",
      '[data-tour="tour-txn-toolbar"]',
    ),
    step(
      "transactions-filters",
      "Category Filters",
      "Pick any number of categories and subcategories to narrow the list.",
      '[data-tour="tour-txn-filters"]',
    ),
    lastStep(
      "transactions-list",
      "Entries",
      "Transactions are grouped by date. Tap a row to edit; deletes ask you to confirm first.",
      '[data-tour="tour-txn-list"]',
    ),
  ],
  budgets: [
    step(
      "budgets-nav",
      "Budgets",
      "Set how much you plan to spend in each category for the month.",
      navTarget("budgets"),
      "right",
    ),
    step(
      "budgets-summary",
      "Totals",
      "Total budget, amount spent so far, and what's left to allocate.",
      '[data-tour="tour-budgets-summary"]',
    ),
    lastStep(
      "budgets-list",
      "Per Category",
      "Tap a category or subcategory amount on the card. The category budget is the ceiling. Progress bars show spend vs limit.",
      '[data-tour="tour-budgets-list"]',
    ),
  ],
  calculator: [
    step(
      "calculator-nav",
      "Calculator",
      "Plan budgets from income after custom tax deductions.",
      navTarget("calculator"),
      "right",
    ),
    step(
      "calculator-summary",
      "Totals",
      "Gross income, tax taken, and net left to allocate across categories.",
      '[data-tour="tour-calculator-summary"]',
    ),
    step(
      "calculator-income",
      "Income",
      "Set the gross amount to plan from — it stays on this screen only until you apply budgets.",
      '[data-tour="tour-calculator-income"]',
    ),
    step(
      "calculator-tax",
      "Tax Lines",
      "Add titled deductions — a percentage of gross or a fixed amount each. They stay on this screen only.",
      '[data-tour="tour-calculator-tax"]',
    ),
    step(
      "calculator-allocate",
      "Allocate",
      "Set a category amount and fill its subcategories, up to what's left after tax. A blank category amount uses the subcategory total.",
      '[data-tour="tour-calculator-allocate"]',
    ),
    lastStep(
      "calculator-apply",
      "Apply",
      "Confirm to apply subcategory amounts and their parent totals to wallet budgets. Blank categories stay unchanged.",
      '[data-tour="tour-calculator-apply"]',
      "top",
    ),
  ],
  categories: [
    step(
      "categories-nav",
      "Categories",
      "Your expense and income taxonomy — categories and subcategories.",
      navTarget("categories"),
      "right",
    ),
    step(
      "categories-toolbar",
      "Filter",
      "Filter by type here — add a new category from the + button.",
      '[data-tour="tour-categories-toolbar"]',
    ),
    lastStep(
      "categories-tree",
      "Category Tree",
      "Expand categories to manage subcategories, colors, and icons. Built-in and custom categories delete when unused and archive when they have history; transfer archived ones onto another category. Savings categories use the custom date picker for optional deadline goals.",
      '[data-tour="tour-categories-tree"]',
    ),
  ],
  recurring: [
    step(
      "recurring-nav",
      "Recurring",
      "Fixed charges that repeat monthly, quarterly, or yearly.",
      navTarget("recurring"),
      "right",
    ),
    step(
      "recurring-summary",
      "This Month",
      "Total recurring due and the normalized monthly equivalent.",
      '[data-tour="tour-recurring-summary"]',
    ),
    lastStep(
      "recurring-list",
      "Scheduled Items",
      "Tap a row to edit the underlying transaction. Add new ones via Add Transaction with Recurring enabled.",
      '[data-tour="tour-recurring-list"]',
    ),
  ],
  piggies: [
    step(
      "piggies-nav",
      "Savings",
      "One glance at every savings category and its lifetime balance.",
      navTarget("piggies"),
      "right",
    ),
    lastStep(
      "piggies-grid",
      "Piggy Cards",
      "Each card is a savings category — its progress ring (when it has a goal), subcategories, and Add / Withdraw actions. Unassigned savings land here; assign deposits to a Capital from Add Transaction.",
      '[data-tour="tour-piggies-grid"]',
    ),
  ],
  capitals: [
    step(
      "capitals-nav",
      "Big Expenses",
      "Plan for big future expenses — marriage, trips, loans, or anything custom. Start from a template or build a fully custom plan, set a total budget and a target date to see how much to save each month; assign savings deposits to a plan and paying an item spends them down.",
      navTarget("capitals"),
      "right",
    ),
    lastStep(
      "capitals-grid",
      "Plan Cards",
      "Each card shows Total, Saved, Paid and Unspent with a progress bar, then Save/mo (and what is left to deposit this month) beside what is Remaining — or Overpaid — plus line items, and Log to record a real payment in the ledger. Deleting a plan returns its assigned savings to their envelopes.",
      '[data-tour="tour-capitals-grid"]',
    ),
  ],
  vehicles: [
    step(
      "vehicles-nav",
      "Vehicles",
      "Track fuel or charging costs per vehicle — cars, EVs, bikes, and vans each get their own history and Fuel Insights.",
      navTarget("vehicles"),
      "right",
    ),
    step(
      "vehicles-insights",
      "Fuel Insights",
      "Consumption trend, price timing, running cost projection, and cadence — generated once the selected vehicle has enough fill history.",
      '[data-tour="tour-vehicles-insights"]',
    ),
    step(
      "vehicles-grid",
      "Vehicle Cards",
      "Tap a card to select it. EVs automatically switch every label to kWh, charge, and kWh/100km.",
      '[data-tour="tour-vehicles-grid"]',
    ),
    lastStep(
      "vehicles-log",
      "Fill / Charge Log",
      "Every fill-up or charge for the selected vehicle, with price, quantity, odometer, and an optional Log to record it as a real transaction.",
      '[data-tour="tour-vehicles-log"]',
    ),
  ],
  insights: [
    step(
      "insights-nav",
      "Insights",
      "Longer-range trends, comparisons, and currency views.",
      navTarget("insights"),
      "right",
    ),
    step(
      "insights-fx",
      "Currency View",
      "Preview amounts in another currency using live exchange rates.",
      '[data-tour="tour-insights-fx"]',
    ),
    step(
      "insights-donut",
      "By Category",
      "Tap or hover slices to see how spending breaks down across categories.",
      '[data-tour="tour-insights-donut"]',
      "left",
    ),
    step(
      "insights-trend",
      "Spending & Earning Trend",
      "Track cumulative spending and earning against your total budget as the month progresses, plus what you've saved and have remaining. Hover any day to see what you spent and earned, broken down by category.",
      '[data-tour="tour-insights-trend"]',
      "top",
    ),
    step(
      "insights-trends",
      "Breakdowns",
      "Category trends vs last month and your top subcategories this month.",
      '[data-tour="tour-insights-trends"]',
    ),
    step(
      "insights-habits",
      "Spending Habit",
      "After five transaction days, see your month or year spending style — clockwork, burst, dripper, and more.",
      '[data-tour="tour-insights-habits"]',
    ),
    step(
      "insights-chart",
      "Month Over Month",
      "Switch between daily, monthly, quarterly, and yearly bars. Hover a bar for its total spend and income, or tap it to jump to that period.",
      '[data-tour="tour-insights-chart"]',
      "top",
    ),
    lastStep(
      "insights-income",
      "Income",
      "The same read on money coming in — trends by source, how it compares to last month, and how much you kept.",
      '[data-tour="tour-insights-income"]',
      "top",
    ),
  ],
  transparency: [
    step(
      "transparency-nav",
      "Transparency",
      "See which details Custos can read and which ones your device keeps private.",
      navTarget("transparency"),
      "right",
    ),
    step(
      "transparency-intro",
      "What Stays Private?",
      "Your device encrypts details such as transaction amounts and notes before saving them.",
      '[data-tour="tour-transparency-intro"]',
    ),
    step(
      "transparency-infer",
      "What Can Custos See?",
      "Some details, such as record dates and your sign-in address, stay readable.",
      '[data-tour="tour-transparency-infer"]',
    ),
    lastStep(
      "transparency-reminders",
      "What Changes When I Enable Reminders?",
      "Reminders and alerts share the details they need to deliver your message. Technical Details has examples of the data Custos stores.",
      '[data-tour="tour-transparency-reminders"]',
    ),
  ],
};

export function getViewTourSteps(view: ViewId): TourStep[] {
  return VIEW_STEPS[view];
}
