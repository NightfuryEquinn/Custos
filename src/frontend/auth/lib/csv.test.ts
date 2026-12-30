import { expect, test } from "bun:test";
import { buildCsv, parseCsv } from "./csv";

test("text that looks like a formula is defused and comes back unchanged", () => {
  const cells = ['=HYPERLINK("https://x.test","y")', "@sum", "-milk", "-12.50", "'quoted", "plain"];
  const csv = buildCsv(["a", "b", "c", "d", "e", "f"], [cells]);

  expect(csv).toContain("'@sum");
  expect(csv).toContain(",-12.50,");
  expect(parseCsv(csv)[1]).toEqual(cells);
});
