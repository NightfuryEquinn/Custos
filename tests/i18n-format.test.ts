import { afterAll, expect, test } from "bun:test";
import { dayLabel, fmtMoney, fmtTime, monthLabel, weekdayLabels } from "../src/frontend/lib/data";
import { setLocale } from "../src/lib/i18n";
import { LOCALES } from "../src/lib/i18n/locale";

const hadDocument = "document" in globalThis;
if (!hadDocument) Object.assign(globalThis, { document: { documentElement: { lang: "en" } } });
afterAll(() => {
  setLocale("en");
  if (!hadDocument) Reflect.deleteProperty(globalThis, "document");
});

/** Run a formatter in both languages. */
function both<T>(read: () => T): [en: T, zh: T] {
  return LOCALES.map((locale) => {
    setLocale(locale);

    return read();
  }) as [T, T];
}

test("amounts read the same in both languages", () => {
  for (const amount of [0, 0.5, 1234.5, -9876543.21])
    for (const currency of ["MYR", "USD", "JPY"]) {
      const [en, zh] = both(() => fmtMoney(amount, { currency }));
      expect(zh).toBe(en);
    }
  expect(fmtMoney(-1234.5, { currency: "MYR" })).toBe("−RM 1,234.50");
});

test("periods name the same month, day, weekday and time in both languages", () => {
  for (let month = 1; month <= 12; month++) {
    const key = `2026-${String(month).padStart(2, "0")}`;
    const [en, zh] = both(() => [monthLabel(key, true), dayLabel(`${key}-07`)]);
    expect(new Date(`1 ${en[0]}`).getMonth() + 1).toBe(month);
    expect(zh).toEqual([`2026年${month}月`, `${month}月7日`]);
  }
  const [en, zh] = both(() => [...weekdayLabels(), fmtTime("00:05"), fmtTime("15:30")]);
  expect(en).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "12:05 AM", "3:30 PM"]);
  expect(zh.slice(0, 7)).toEqual(["周一", "周二", "周三", "周四", "周五", "周六", "周日"]);
  expect(zh[7]).toContain("12:05");
  expect(zh[8]).toContain("3:30");
});
