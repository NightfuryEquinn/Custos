import { buildExpenseCsv } from "@/frontend/auth/lib/export";
import { buildEventsCsv } from "@/frontend/auth/lib/export-events";
import { buildPiggiesCsv } from "@/frontend/auth/lib/export-piggies";
import { buildTodosCsv } from "@/frontend/auth/lib/export-todos";
import {
  buildBackupPlain,
  decryptBackup,
  encryptBackup,
  parseBackupFile,
  type BackupSettings,
  type LedgerBackupPlain,
} from "@/frontend/auth/lib/encrypted-backup";
import { parseExpenseCsv } from "@/frontend/auth/lib/import";
import { parseEventsCsv } from "@/frontend/auth/lib/import-events";
import { parseTodosCsv } from "@/frontend/auth/lib/import-todos";
import { restoreBackupToLedger } from "@/frontend/auth/lib/restore-backup";
import { buildCategoryIndex } from "@/frontend/lib/categories";
import {
  categoryName,
  isBuiltinCategory,
  isBuiltinSubcategory,
} from "@/frontend/lib/category-name";
import type { Expense, FinancialWallet, LedgerEvent, TodoList } from "@/frontend/lib/types";
import type { Nudge } from "@/lib/nudge";
import { DEFAULT_CATEGORIES } from "@/lib/default-categories";
import { setLocale } from "@/lib/i18n";
import { LOCALES } from "@/lib/i18n/locale";
import { afterEach, expect, test } from "bun:test";

/* setLocale also updates <html lang>; outside a browser a stand-in is enough. */
Object.assign(globalThis, { document: globalThis.document ?? { documentElement: { lang: "" } } });
afterEach(() => setLocale("en"));

const id = (n: number) => n.toString(16).padStart(24, "0");
const index = buildCategoryIndex(DEFAULT_CATEGORIES);
const wallet: FinancialWallet = {
  id: id(1),
  name: "日常 Everyday",
  currency: "MYR",
  fundingMode: "monthly",
  income: 5000,
  startingBalance: 0,
  budgets: {},
  isDefault: true,
};

/** One transaction with the fields a test cares about. */
const expense = (n: number, over: Partial<Expense> = {}): Expense => ({
  id: id(n),
  walletId: wallet.id,
  kind: "expense",
  date: "2026-12-01",
  sub: "groceries",
  amount: 12.5,
  note: "Kopi, “咖啡”\nand kaya",
  recurring: false,
  ...over,
});

const expenses = [
  expense(10, { recurring: "monthly" }),
  expense(11, { recurring: "quarterly", sub: "internet" }),
  expense(12, { recurring: "yearly", sub: "saving", amount: 300 }),
  expense(13, { kind: "income", sub: "salary", amount: 4200 }),
  expense(14, { date: "2019-03-04", sub: "petrol", note: "Before the 36-month window" }),
];
const byNote = (rows: Array<Omit<Expense, "id">>) =>
  rows.map((row) => JSON.stringify(row, Object.keys(row).sort())).sort();

for (const locale of LOCALES) {
  test(`transactions survive a CSV round trip in ${locale}`, () => {
    setLocale(locale);
    const csv = buildExpenseCsv(expenses, [wallet], index);
    const parsed = parseExpenseCsv(csv, [wallet], DEFAULT_CATEGORIES, wallet.id);

    expect(parsed.errors).toEqual([]);
    expect(parsed.stats).toEqual({ newCategories: 0, newSubcategories: 0, walletRemapped: 0 });
    expect(byNote(parsed.rows)).toEqual(byNote(expenses.map(({ id: _id, ...row }) => row)));
  });

  test(`schedule and to-do lists survive a CSV round trip in ${locale}`, () => {
    setLocale(locale);
    const event: LedgerEvent = {
      id: id(20),
      title: "Dentist 牙医",
      catId: "personal",
      date: "2024-02-29",
      endDate: null,
      allDay: false,
      time: "09:30",
      endTime: "10:00",
      repeat: "yearly",
      notify: true,
      lead: "1d",
      email: "",
      comments: [{ id: "c1", text: 'Bring "card"', at: "2024-02-01T00:00:00.000Z" }],
    };
    const events = parseEventsCsv(buildEventsCsv([event]));
    expect(events.errors).toEqual([]);
    const { id: _id, ...fields } = event;
    expect(events.rows[0]).toMatchObject(fields);

    const list: TodoList = {
      id: id(21),
      name: "Pasar 菜市场",
      icon: "📋",
      tasks: [{ id: "tofu", title: "豆腐, Tofu", done: true }],
    } as TodoList;
    const todos = parseTodosCsv(buildTodosCsv([list]));
    expect(todos.errors).toEqual([]);
    expect(todos.lists[0]).toMatchObject({ name: list.name, tasks: list.tasks });
  });
}

test("transaction and savings files are identical in both languages", () => {
  const build = () => [
    buildExpenseCsv(expenses, [wallet], index),
    buildPiggiesCsv(expenses, index, "SGD"),
  ];
  const english = build();
  setLocale("zh-Hans");

  expect(build()).toEqual(english);
  expect(english[1]).toContain("Savings");
  expect(english[1]).toContain("SGD");
});

test("recurring labels exported by 9.0.0 in Chinese still import", () => {
  const rows = ["每月", "每季度", "每年", "Monthly", "no"].map(
    (label) => `2026-12-01,5,Groceries,${label}`,
  );
  const csv = ["Date,Amount,Subcategory,Recurring", ...rows].join("\r\n");
  const parsed = parseExpenseCsv(csv, [wallet], DEFAULT_CATEGORIES, wallet.id);

  expect(parsed.rows.map((row) => row.recurring)).toEqual([
    "monthly",
    "quarterly",
    "yearly",
    "monthly",
    false,
  ]);
});

test("importing the same file again skips rows of any age", () => {
  const csv = buildExpenseCsv(expenses, [wallet], index);
  const ids = expenses.map((row) => row.id);
  const parsed = parseExpenseCsv(csv, [wallet], DEFAULT_CATEGORIES, wallet.id, ids);

  expect(parsed.rows).toEqual([]);
  expect(parsed.errors).toHaveLength(expenses.length);
});

/** Restore into an account that already holds `held`, recording what was written. */
async function restore(plain: LedgerBackupPlain, held: Expense[]) {
  const saved: string[] = [];
  const profile: BackupSettings[] = [];
  const nudges: Array<Omit<Nudge, "id">> = [];
  const result = await restoreBackupToLedger(
    plain,
    {
      address: "0xabc",
      wallets: [wallet],
      expenses: held,
      events: [],
      todoLists: [],
      capitalPlans: [],
      vehicles: [],
      vehicleFills: [],
    },
    {
      saveCategories: async () => {},
      saveWallet: async () => wallet,
      saveExpense: async (row) => void saved.push(row.id!),
      saveEvent: async () => {},
      saveTodoList: async () => {},
      saveCapitalPlan: async () => {},
      saveVehicle: async () => {
        throw new Error("unused");
      },
      saveVehicleFill: async () => {},
      updateProfile: async (settings) => void profile.push(settings),
      saveNudge: async (row) => {
        nudges.push(row);
        return { ...row, id: id(99) };
      },
    },
  );

  return { result, saved, profile, nudges };
}

/** A backup file after encryption, a trip through disk, and decryption. */
async function backupRoundTrip(settings: BackupSettings, nudges?: Nudge[]) {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
    "encrypt",
    "decrypt",
  ]);
  const plain = buildBackupPlain({
    address: "0xABC",
    wallets: [wallet],
    categories: DEFAULT_CATEGORIES,
    expenses,
    events: [],
    todoLists: [],
    nudges,
    settings,
  });
  const file = JSON.stringify(await encryptBackup(key, plain));
  expect(file).not.toContain("kaya");

  return decryptBackup(key, parseBackupFile(file));
}

test("a backup restores old rows, skips held ones and carries both colors", async () => {
  const plain = await backupRoundTrip({ accent: "moss", surface: "sage" });
  const { result, saved, profile } = await restore(plain, expenses.slice(0, 4));

  expect(saved).toEqual([id(14)]);
  expect(result.failed).toBe(0);
  expect(profile[0]).toMatchObject({ accent: "moss", surface: "sage" });
});

test("a backup made before 9.1.0 leaves the base color alone", async () => {
  const { result, profile } = await restore(await backupRoundTrip({ accent: "moss" }), expenses);

  expect(result.settings).toBe(true);
  expect(JSON.parse(JSON.stringify(profile[0]))).toEqual({ accent: "moss" });
});

test("a backup restores a nudge's set times, and an older nudge stays on its interval", async () => {
  const nudge: Nudge = {
    id: id(50),
    title: "Drink water",
    description: "",
    target: 8,
    unit: "glasses",
    progress: { day: "2026-12-01", count: 0 },
    enabled: true,
    createdAt: "2026-12-01T00:00:00.000Z",
    everyMin: 60,
    windowStart: "08:00",
    windowEnd: "22:00",
  };
  const timed = { ...nudge, id: id(51), title: "Stretch", times: ["09:15", "16:40"] };
  const { nudges } = await restore(await backupRoundTrip({}, [nudge, timed]), []);

  expect(nudges.map((row) => row.times)).toEqual([undefined, ["09:15", "16:40"]]);
});

test("the Built-in chip and the translation agree, and a renamed category loses both", () => {
  setLocale("zh-Hans");
  const food = index.catById.food!;
  const renamed = { ...food, name: "Makan" };

  expect(isBuiltinCategory(food)).toBe(true);
  expect(categoryName(food)).not.toBe(food.name);
  expect(isBuiltinCategory(renamed)).toBe(false);
  expect(categoryName(renamed)).toBe("Makan");
  expect(isBuiltinSubcategory({ id: "my-own", name: "Groceries" })).toBe(false);
});
