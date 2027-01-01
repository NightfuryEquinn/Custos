import { expect, test } from "bun:test";
import { buildCategoryIndex } from "@/frontend/lib/categories";
import type { Category, Expense, FinancialWallet, LedgerEvent } from "@/frontend/lib/types";
import { DEFAULT_CATEGORIES, validateTaxonomy } from "@/lib/default-categories";
import { importedId } from "./csv";
import { buildBackupPlain } from "./encrypted-backup";
import { buildExpenseCsv } from "./export";
import { buildEventsCsv } from "./export-events";
import { buildTodosCsv } from "./export-todos";
import { parseExpenseCsv } from "./import";
import { parseEventsCsv } from "./import-events";
import { parseTodosCsv } from "./import-todos";
import { restoreBackupToLedger } from "./restore-backup";

const address = "0xABC";
const oid = (n: number) => String(n).padStart(24, "a");
const copy = (id: string) => importedId(address, id);

const wallet = (id: string, over: Partial<FinancialWallet> = {}): FinancialWallet => ({
  id,
  name: "Cash",
  currency: "MYR",
  fundingMode: "monthly",
  income: 0,
  startingBalance: 0,
  budgets: {},
  subcategoryBudgets: {},
  isDefault: false,
  ...over,
});
const expense = (id: string, over: Partial<Expense> = {}): Expense => ({
  id,
  walletId: oid(1),
  kind: "expense",
  date: "2026-12-01",
  sub: "meal",
  amount: 1234.5,
  note: '=lunch, "big"\nsecond line',
  recurring: "monthly",
  ...over,
});
const categories = DEFAULT_CATEGORIES as Category[];

test("transactions come back from CSV as they left, and only once", () => {
  const row = expense(oid(2), {
    createdAt: "2026-12-01T08:30:00.000Z",
    eventId: oid(3),
    capitalPlanId: oid(4),
  });
  const blank = expense(oid(5), { note: "", recurring: false });
  const wallets = [wallet(oid(1))];
  const csv = buildExpenseCsv([row, blank], wallets, buildCategoryIndex(categories));
  const read = (existing: string[], links = {}) =>
    parseExpenseCsv(csv, wallets, categories, undefined, existing, { address, ...links });

  const first = read([], { eventIds: new Set([oid(3)]), planIds: new Set([oid(4)]) });
  expect(first.errors).toEqual([]);
  expect(first.rows).toEqual([
    { ...row, id: copy(row.id) },
    { ...blank, id: copy(blank.id) },
  ]);
  expect(read(first.rows.map((r) => r.id!)).rows).toEqual([]);
  expect(read([row.id, blank.id]).rows).toEqual([]);

  /* Without the event here, the link points at the copy a schedule import would make. */
  const moved = read([]).rows[0]!;
  expect(moved.eventId).toBe(copy(oid(3)));
  expect(moved.capitalPlanId).toBeUndefined();
});

test("a CSV row that would be read wrongly is refused, not guessed at", () => {
  const wallets = [wallet(oid(1)), wallet(oid(6), { name: "Trip", currency: "USD" })];
  const read = (amount: string, type = "expense", currency = "MYR") =>
    parseExpenseCsv(
      `Date,Amount,Type,Currency,Subcategory\n2026-12-01,"${amount}",${type},${currency},Meal`,
      wallets,
      categories,
      oid(1),
    );

  for (const bad of ["12abc", "1.234,56", "12,5", "-3", "0", ""])
    expect(read(bad).rows).toEqual([]);
  expect(read("1,234.50").rows[0]?.amount).toBe(1234.5);
  expect(read("5", "transfer").rows).toEqual([]);
  expect(read("5", "expense", "USD").rows[0]?.walletId).toBe(oid(6));
  expect(read("5", "expense", "JPY").rows).toEqual([]);
});

const event: LedgerEvent = {
  id: oid(7),
  title: "Rent",
  catId: "bill",
  date: "2026-01-31",
  endDate: null,
  allDay: true,
  time: null,
  endTime: null,
  repeat: "monthly",
  exceptDates: ["2026-02-28", "2026-03-31"],
  until: "2027-06-30",
  notify: true,
  lead: "1d",
  email: "",
  comments: [{ id: "c1", text: "Ask, then pay", at: "2026-01-01T00:00:00" }],
  expenseId: oid(2),
  budgetHoldEnabled: true,
  budgetHoldAmount: 1500.25,
  budgetHoldCategoryId: "utilities",
  budgetHoldReleasedDates: ["2026-01-31"],
};

test("events keep skipped dates, end dates and holds through CSV", () => {
  const csv = buildEventsCsv([event]);
  const links = { address, expenseIds: new Set([oid(2)]) };
  const { rows, errors } = parseEventsCsv(csv, [], links);

  expect(errors).toEqual([]);
  expect(rows[0]).toMatchObject({ ...event, id: copy(event.id) });
  expect(parseEventsCsv(csv, [copy(event.id)], links).rows).toEqual([]);

  /* A file from before those columns existed still opens. */
  const old = csv
    .split("\r\n")
    .map((line) => line.replace(/,SkippedDates.*|,2026-02-28 2026.*/, ""))
    .join("\r\n");
  expect(parseEventsCsv(old, [], links).rows[0]).toMatchObject({
    title: "Rent",
    repeat: "monthly",
  });
  expect(parseEventsCsv(`Title,Date,CommentsJson\nA,2026-01-01,"[1]"`).rows).toEqual([]);
});

test("to-do lists come back whole, empty ones included, and only once", () => {
  const lists = [
    { id: oid(8), name: "Trip", icon: "✈️", tasks: [{ id: "t1", title: "Pack", done: true }] },
    { id: oid(9), name: "Later", icon: "💡", tasks: [] },
  ];
  const csv = buildTodosCsv(lists);
  const read = parseTodosCsv(csv, [], address);

  expect(read.stats).toEqual({ newLists: 2, newTasks: 1 });
  const made = read.lists.map(({ listId, ...list }) => ({ id: listId!, ...list }));
  expect(made).toEqual(lists.map((list) => ({ ...list, id: copy(list.id) })));
  expect(parseTodosCsv(csv, made, address).stats).toEqual({ newLists: 0, newTasks: 0 });
});

/** Restore into `current`, collecting what each save was given. */
async function restore(
  plain: Partial<Parameters<typeof buildBackupPlain>[0]>,
  current: Partial<Parameters<typeof restoreBackupToLedger>[1]>,
  saveWallet?: () => never,
) {
  const saved: Record<string, unknown[]> = {};
  const api = new Proxy({} as Parameters<typeof restoreBackupToLedger>[2], {
    get: (_, name: string) => async (row: { id?: string }) => {
      if (name === "saveWallet" && saveWallet) saveWallet();
      (saved[name] ??= []).push(row);

      return { ...row, id: row.id ?? "new" };
    },
  });
  const empty = { expenses: [], events: [], todoLists: [], wallets: [], categories: [] };
  const result = await restoreBackupToLedger(
    buildBackupPlain({ address, ...empty, ...plain }),
    { address, ...empty, capitalPlans: [], vehicles: [], vehicleFills: [], ...current },
    api,
  );

  return { saved, result };
}

test("restoring keeps categories added since the backup", async () => {
  const [food, ...rest] = categories as [Category, ...Category[]];
  const pets: Category = { id: "pets", name: "Pets", color: "#111111", glyph: "🐈", subs: [] };
  pets.subs = [{ id: "vet", name: "Vet" }];
  const now = [{ ...food, name: "Eating", subs: [...food.subs, { id: "tea", name: "Tea" }] }];
  const { saved } = await restore({ categories }, { categories: [...now, ...rest, pets] });
  const merged = saved.saveCategories![0] as Category[];

  expect(merged[0]).toMatchObject({ name: food.name });
  expect(merged[0]!.subs.map((s) => s.id)).toEqual([...food.subs.map((s) => s.id), "tea"]);
  expect(merged.at(-1)).toEqual(pets);
  expect(validateTaxonomy(merged)).toBeNull();

  /* A new account takes the backup's tree as it is. */
  const fresh = await restore({ categories: [pets, ...rest] }, { categories });
  expect(fresh.saved.saveCategories![0]).toEqual([pets, ...rest]);
});

test("restoring finds a renamed wallet, fills an unused one and never mixes wallets up", async () => {
  const backup = wallet(oid(1), { income: 5000, budgets: { food: 300, fun: 50 } });
  const plain = { wallets: [backup], expenses: [expense(oid(2))] };

  const renamed = wallet(oid(1), { name: "Daily", income: 6000, budgets: { food: 400 } });
  const used = await restore(plain, { wallets: [renamed] });
  expect(used.saved.saveWallet).toBeUndefined();
  expect(used.saved.fillWallet).toEqual([{ ...renamed, budgets: { food: 400, fun: 50 } }]);

  const unused = await restore(plain, { wallets: [wallet(oid(6))] });
  expect(unused.saved.fillWallet).toEqual([{ ...backup, id: oid(6) }]);
  expect(unused.saved.saveExpense).toMatchObject([{ id: oid(2), walletId: oid(6) }]);

  const other = [wallet(oid(6), { currency: "USD", isDefault: true })];
  const refused = await restore(plain, { wallets: other }, () => {
    throw new Error("offline");
  });
  expect(refused.saved.saveExpense).toBeUndefined();
  expect(refused.result.failed).toBe(2);
});

test("restoring a list made again under the same name adds the missing tasks", async () => {
  const task = (id: string) => ({ id, title: id, done: false });
  const mine = { id: oid(8), name: "trip", icon: "🎯", tasks: [task("a")] };
  const { saved, result } = await restore(
    { todoLists: [{ id: oid(9), name: "Trip", icon: "✈️", tasks: [task("a"), task("b")] }] },
    { todoLists: [mine] },
  );

  expect(saved.saveTodoList).toEqual([{ ...mine, tasks: [task("a"), task("b")] }]);
  expect(result.failed).toBe(0);
});
