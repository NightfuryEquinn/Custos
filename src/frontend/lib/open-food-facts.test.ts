import { afterEach, expect, spyOn, test } from "bun:test";
import { searchFoods } from "@/frontend/lib/open-food-facts";

const fetched = spyOn(globalThis, "fetch");
afterEach(() => fetched.mockReset());

/** Answer the next search with this reply. */
const reply = (body: unknown) => fetched.mockResolvedValueOnce(Response.json(body));

test("a food search asks for the page wanted and says whether more follow", async () => {
  const hits = [
    { code: "9556001288264", product_name: "Milo", brands: ["xx:nestle"] },
    { code: "9556001288265" },
  ];
  reply({ hits, page_count: 2 });
  expect(await searchFoods("milo")).toEqual({
    foods: [{ code: "9556001288264", name: "Milo", brand: "nestle" }],
    more: true,
  });
  reply({ hits, page_count: 2 });
  expect((await searchFoods("milo", 2)).more).toBe(false);
  expect(fetched.mock.calls.map(([url]) => new URL(String(url)).searchParams.get("page"))).toEqual([
    "1",
    "2",
  ]);

  reply({ hits: [] });
  expect(await searchFoods("milo")).toEqual({ foods: [], more: false });
});
