import { expect, test } from "bun:test";
import { buildCsv, parseCsv } from "./csv";
import { buildHealthCsv } from "./export-health";

test("text that looks like a formula is defused and comes back unchanged", () => {
  const cells = ['=HYPERLINK("https://x.test","y")', "@sum", "-milk", "-12.50", "'quoted", "plain"];
  const csv = buildCsv(["a", "b", "c", "d", "e", "f"], [cells]);

  expect(csv).toContain("'@sum");
  expect(csv).toContain(",-12.50,");
  expect(parseCsv(csv)[1]).toEqual(cells);
});

test("a health figure that was not logged is blank, never zero", () => {
  const groups = { strength: 0, dynamic: 0, aerobic: 0 };
  const day = { day: "2027-01-01", workouts: 0, minutes: 0, groups, km: 0, water: 1500 };

  expect(parseCsv(buildHealthCsv([day]))[1]).toEqual("2027-01-01,0,0,0,0,0,0,,,,1500,".split(","));
});
