import { NAV_GROUPS, resolveNav } from "@/frontend/lib/nav";
import { VIEW_IDS } from "@/lib/views";
import { expect, test } from "bun:test";

test("every page is in exactly one menu group", () => {
  expect(NAV_GROUPS.flatMap(([, ids]) => ids).sort()).toEqual([...VIEW_IDS].sort());
});

test("an order saved before a page existed still shows that page in its group", () => {
  const { groups } = resolveNav(["progress", "exercise", "meals"]);
  expect(groups.find((g) => g.id === "health")!.items.map(([id]) => id)).toEqual([
    "progress",
    "exercise",
    "meals",
    "foods",
  ]);
});
