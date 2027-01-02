import { dayLabel, fmtTime } from "@/frontend/lib/data";
import { categoryName, subcategoryName } from "@/frontend/lib/category-name";
import { formatLocale, t, type MessageKey } from "@/lib/i18n";
import { messages } from "@/lib/i18n/messages";
import type { useLedger } from "@/frontend/lib/hooks/useLedger";
import type { Expense, LedgerEvent, FuelFill } from "@/frontend/lib/types";
import { serviceName } from "@/frontend/lib/vehicle-services";
import { activityOf } from "@/lib/health";
import type { NudgeCheckIn } from "@/lib/nudge";
import { NAV_ITEMS, navLabel } from "@/frontend/lib/nav";
import type { SearchDocument, SearchTarget } from "./model";

export type SearchLedger = ReturnType<typeof useLedger>;
export type SearchSource = Pick<
  SearchLedger,
  "wallets" | "categoryIndex" | "todoLists" | "capitalPlans" | "vehicles"
> & {
  daily: Pick<SearchLedger["daily"], "routines" | "completions" | "quests">;
  nudges: Pick<SearchLedger["nudges"], "nudges">;
  health: Pick<SearchLedger["health"], "records" | "allowed">;
};
export type SearchHistory = {
  expenses: Expense[];
  events: LedgerEvent[];
  fills: FuelFill[];
  checkIns: NudgeCheckIn[];
};
const SEARCH_SETTINGS = [
  "preferences",
  "navigation",
  "privacy",
  "exports",
  "recovery",
  "support",
  "terms",
  "privacy-policy",
  "copyright",
  "tour",
  "timezone",
  "appearance",
  "whats-new",
] as const;

/** A label in every language, so a page or setting is found by either name. */
const everyName = (key: MessageKey) => messages[key].join(" ");

/** Build only user-facing searchable fields; keys and account secrets never enter the index. */
export function buildSearchDocuments(
  ledger: SearchSource,
  history: SearchHistory,
): SearchDocument[] {
  const documents: SearchDocument[] = [];
  const dates = new Map<string, string>();
  /** A date as the pages show it. Kept, because thousands of records share a few hundred days. */
  const shown = (iso: string) => {
    const label = dates.get(iso) ?? dayLabel(iso, true);
    dates.set(iso, label);

    return label;
  };
  /** Add one result with a stable identity and destination. */
  const add = (
    title: string,
    context: string,
    text: string,
    group: string,
    target: SearchTarget,
    suffix = "",
  ) => {
    documents.push({
      key: `${target.kind}:${target.parentId ?? ""}:${target.id}:${suffix}`,
      title,
      context,
      /* Still found by 2026-12-21, though the result says 21 Dec 2026. */
      text: target.date ? `${text} ${target.date}` : text,
      group,
      target,
    });
  };
  for (const [id] of NAV_ITEMS)
    add(navLabel(id), t("search.page"), `${id} ${everyName(`nav.${id}`)}`, t("search.pages"), {
      kind: "page",
      view: id,
      id,
    });
  for (const id of SEARCH_SETTINGS)
    add(
      t(`search.set.${id}`),
      t("search.account"),
      `${everyName(`search.set.${id}`)} ${everyName(`search.set.${id}.words`)}`,
      t("nav.settings"),
      {
        kind: "setting",
        view: "overview",
        id,
      },
    );
  const wallets = new Map(ledger.wallets.map((wallet) => [wallet.id, wallet]));
  const { catById, subById, allCategories } = ledger.categoryIndex;
  /** Names as shown. The stored English name goes into the searchable text instead. */
  const catName = (id: string) => (catById[id] ? categoryName(catById[id]) : id);
  const subName = (id: string) => (subById[id] ? subcategoryName(subById[id]) : id);
  for (const wallet of ledger.wallets) {
    add(
      wallet.name,
      wallet.currency,
      `${wallet.income} ${wallet.startingBalance}`,
      t("wallet.title"),
      {
        kind: "wallet",
        view: "overview",
        id: wallet.id,
        walletId: wallet.id,
      },
    );
    for (const [id, amount] of Object.entries(wallet.budgets)) {
      add(
        catName(id),
        `${wallet.name} · ${amount} ${wallet.currency}`,
        `${catById[id]?.name ?? ""} budget allocation`,
        t("nav.budgets"),
        { kind: "budget", view: "budgets", id, walletId: wallet.id },
      );
    }
    for (const [parentId, allocations] of Object.entries(wallet.subcategoryBudgets ?? {})) {
      for (const [id, amount] of Object.entries(allocations))
        add(
          subName(id),
          `${wallet.name} · ${amount} ${wallet.currency}`,
          `${subById[id]?.name ?? ""} ${catById[parentId]?.name ?? ""} ${catName(parentId)} budget allocation`,
          t("nav.budgets"),
          { kind: "budget", view: "budgets", id: parentId, parentId: id, walletId: wallet.id },
        );
    }
  }
  for (const category of allCategories) {
    add(
      categoryName(category),
      category.archived
        ? t("search.archivedCategory")
        : category.type === "savings"
          ? t("search.savingsGoal")
          : t("category.one"),
      `${category.name} ${category.type ?? "expense"} ${category.target ?? ""} ${category.deadline ?? ""} piggies`,
      t("nav.categories"),
      { kind: "category", view: "categories", id: category.id },
    );
    for (const sub of category.subs)
      add(
        subcategoryName(sub),
        `${categoryName(category)}${sub.archived ? t("common.archivedSuffix") : ""}`,
        `${sub.name} ${category.name} ${sub.target ?? ""} ${sub.deadline ?? ""}`,
        t("nav.categories"),
        { kind: "category", view: "categories", id: sub.id, parentId: category.id },
      );
  }
  for (const expense of history.expenses) {
    const wallet = wallets.get(expense.walletId);
    const sub = subById[expense.sub];
    add(
      expense.note || (sub ? subcategoryName(sub) : t("transaction.untitled")),
      `${expense.amount} ${wallet?.currency ?? ""} · ${shown(expense.date)} · ${wallet?.name ?? t("search.noWallet")}`,
      `${expense.kind} ${sub ? `${sub.name} ${subcategoryName(sub)} ${catById[sub.catId]?.name ?? ""} ${catName(sub.catId)}` : ""} ${expense.recurring ? "recurring" : ""}`,
      t("nav.transactions"),
      {
        kind: "expense",
        view: "transactions",
        id: expense.id,
        walletId: expense.walletId,
        date: expense.date,
      },
    );
  }
  for (const event of history.events)
    add(
      event.title,
      `${shown(event.date)} · ${event.time ? fmtTime(event.time) : t("time.allDay")}`,
      `${event.customLabel ?? event.catId} ${event.endDate ?? ""} ${event.comments.map((comment) => comment.text).join(" ")} ${event.budgetHoldAmount ?? ""}`,
      t("nav.schedule"),
      { kind: "event", view: "schedule", id: event.id, date: event.date },
    );
  for (const list of ledger.todoLists) {
    add(list.name, t("search.list"), "tasks", t("nav.todos"), {
      kind: "todo",
      view: "todos",
      id: list.id,
    });
    for (const task of list.tasks)
      add(
        task.title,
        `${list.name} · ${task.done ? t("search.completed") : t("search.open")}`,
        "task",
        t("nav.todos"),
        {
          kind: "todo",
          view: "todos",
          id: task.id,
          parentId: list.id,
        },
      );
  }
  for (const routine of ledger.daily.routines) {
    add(
      routine.title,
      routine.archivedOn ? t("search.archivedRoutine") : t("search.routine"),
      routine.notes,
      t("nav.daily"),
      { kind: "daily", view: "daily", id: routine.id },
    );
    for (const completion of ledger.daily.completions.filter((row) => row.routineId === routine.id))
      add(
        routine.title,
        `${shown(completion.period)} · ${completion.done ? t("search.completed") : t("search.incomplete")}`,
        routine.notes,
        t("nav.daily"),
        { kind: "daily", view: "daily", id: routine.id, date: completion.period },
        completion.id,
      );
  }
  for (const quest of ledger.daily.quests)
    add(
      quest.title,
      quest.archivedOn ? t("search.achievedQuest") : t("search.quest"),
      quest.notes,
      t("nav.reflections"),
      { kind: "quest", view: "reflections", id: quest.id },
    );
  for (const { id, day, data } of ledger.health.allowed ? ledger.health.records : []) {
    if (data.k === "food")
      add(data.name, t("search.food"), data.serving, t("nav.foods"), {
        kind: "food",
        view: "foods",
        id,
      });
    else if (data.k === "mealTemplate")
      add(
        data.name,
        t("search.mealPlan"),
        data.meals.flatMap((m) => m.items.map((item) => item.name)).join(" "),
        t("nav.meals"),
        { kind: "mealTemplate", view: "meals", id },
      );
    else if (data.k === "workoutTemplate" || data.k === "session")
      add(
        data.name || t("search.workout"),
        data.k === "session" ? shown(day!) : t("search.template"),
        data.exercises
          .map(
            (e) =>
              `${e.name ?? ""} ${activityOf(e.activity) ? everyName(`act.${e.activity}`) : ""}`,
          )
          .join(" "),
        t("nav.exercise"),
        { kind: data.k, view: "exercise", id, ...(day ? { date: day } : {}) },
      );
  }
  const nudges = new Map(ledger.nudges.nudges.map((row) => [row.id, row]));
  for (const nudge of nudges.values()) {
    add(
      nudge.title,
      `${nudge.target} ${nudge.unit} · ${nudge.enabled ? t("state.on") : t("search.paused")}`,
      nudge.description,
      t("nav.nudge"),
      { kind: "nudge", view: "nudge", id: nudge.id },
    );
    const days = { ...nudge.history, [nudge.progress.day]: nudge.progress.count };
    for (const [date, count] of Object.entries(days))
      add(
        nudge.title,
        `${shown(date)} · ${count} ${nudge.unit}`,
        nudge.description,
        t("nav.nudge"),
        { kind: "nudge", view: "nudge", id: nudge.id, date },
        date,
      );
  }
  const clock = new Intl.DateTimeFormat(formatLocale(), { hour: "numeric", minute: "2-digit" });
  for (const event of history.checkIns) {
    const nudge = nudges.get(event.nudgeId);
    if (nudge)
      add(
        nudge.title,
        `${shown(event.day)} · ${event.delta > 0 ? "+" : ""}${event.delta} ${event.unit} · ${clock.format(new Date(event.at))}`,
        `${event.count} ${event.target} ${nudge.description}`,
        t("nav.nudge"),
        { kind: "nudge", view: "nudge", id: nudge.id, date: event.day },
        event.id,
      );
  }
  for (const plan of ledger.capitalPlans) {
    add(
      plan.name,
      t("search.plan"),
      `${plan.targetDate ?? ""} ${plan.initialBudget ?? ""} capitals`,
      t("nav.capitals"),
      { kind: "capital", view: "capitals", id: plan.id },
    );
    for (const item of plan.items)
      add(
        item.name,
        `${plan.name} · ${item.paid ? t("plan.paid") : t("search.unpaid")}`,
        `${item.notes ?? ""} ${item.estimatedCost} ${item.actualCost ?? ""} ${item.dueDate ?? ""}`,
        t("nav.capitals"),
        { kind: "capital", view: "capitals", id: item.id, parentId: plan.id },
      );
  }
  const vehicles = new Map(ledger.vehicles.map((vehicle) => [vehicle.id, vehicle]));
  for (const vehicle of vehicles.values()) {
    add(
      vehicle.name,
      vehicle.model,
      `${vehicle.plate ?? ""} ${vehicle.notes ?? ""} ${vehicle.type}`,
      t("nav.vehicles"),
      { kind: "vehicle", view: "vehicles", id: vehicle.id },
    );
    for (const service of vehicle.services ?? [])
      add(
        serviceName(vehicle, service),
        [vehicle.name, t("search.service"), service.date && shown(service.date), service.fee]
          .filter((part) => part != null)
          .join(" · "),
        `${t("vehicle.serviceName", { km: service.serviceKm.toLocaleString("en") })} ${service.odometer ?? ""} ${everyName("search.service")}`,
        t("nav.vehicles"),
        {
          kind: "service",
          view: "vehicles",
          id: service.id,
          parentId: vehicle.id,
          date: service.date,
        },
      );
  }
  for (const fill of history.fills)
    add(
      fill.station || t("search.fill"),
      `${vehicles.get(fill.vehicleId)?.name ?? t("search.vehicle")} · ${shown(fill.date)} · ${fill.price}`,
      `${fill.quantity} ${fill.odometer ?? ""}`,
      t("nav.vehicles"),
      { kind: "fill", view: "vehicles", id: fill.id, parentId: fill.vehicleId, date: fill.date },
    );
  return documents;
}
