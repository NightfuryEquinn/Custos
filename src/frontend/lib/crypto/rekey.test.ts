import { ApiError } from "@/frontend/lib/net/api-error";
import { api } from "@/frontend/lib/api";
import { expect, spyOn, test } from "bun:test";
import { decryptJson, deriveKeyFromSignature, encryptJson } from "./e2ee";
import { rekeyLedgerToCustos } from "./rekey";

type Row = { id: string; enc: 1; payload: string };

test("an interrupted key upgrade leaves the first wallet for last, then resumes", async () => {
  const oldKey = await deriveKeyFromSignature(`0x${"11".repeat(65)}`);
  const newKey = await deriveKeyFromSignature(`0x${"22".repeat(65)}`);
  /** Rows sealed with the old key. */
  const seal = (ids: string[]) =>
    Promise.all(
      ids.map(async (id): Promise<Row> => ({
        id,
        enc: 1,
        payload: await encryptJson(oldKey, { id }),
      })),
    );
  const wallets = await seal(["w1", "w2"]);
  const expenses = await seal(["e1", "e2", "e3"]);
  const writes: string[] = [];
  let failOn = "e3";
  let limited = true;

  /** Store a rewritten row, failing or answering 429 where the test asks. */
  const store = (rows: Row[]) => async (id: string, body: Record<string, unknown>) => {
    if (id === failOn) throw new TypeError("Failed to fetch");
    if (id === "e1" && limited) {
      limited = false;
      throw new ApiError(429, "slow down", 1);
    }
    writes.push(id);
    rows.find((r) => r.id === id)!.payload = body.payload as string;

    return {} as never;
  };
  const none = (value: unknown) => (async () => value) as never;
  spyOn(api.wallets, "list").mockImplementation(none({ wallets }));
  spyOn(api.wallets, "update").mockImplementation(store(wallets));
  spyOn(api.expenses, "list").mockImplementation(none({ expenses }));
  spyOn(api.expenses, "update").mockImplementation(store(expenses));
  spyOn(api.events, "list").mockImplementation(none({ events: [] }));
  spyOn(api.todoLists, "list").mockImplementation(none({ todoLists: [] }));
  spyOn(api.capitalPlans, "list").mockImplementation(none({ capitalPlans: [] }));
  spyOn(api.vehicles, "list").mockImplementation(none({ vehicles: [] }));
  spyOn(api.vehicles.fills, "list").mockImplementation(none({ fills: [], hasMore: false }));
  spyOn(api.daily.routines, "list").mockImplementation(none({ routines: [] }));
  spyOn(api.daily.completions, "list").mockImplementation(none({ completions: [] }));
  spyOn(api.nudges, "list").mockImplementation(none({ nudges: [] }));
  spyOn(api.health, "list").mockImplementation(none({ records: [] }));
  spyOn(api.categories, "list").mockImplementation(none({ enc: 0 }));

  await expect(rekeyLedgerToCustos(oldKey, newKey)).rejects.toThrow("Failed to fetch");
  expect(writes).toEqual(["e1", "e2"]);
  /* The next unlock tests this row: it must still say "not moved yet". */
  await expect(decryptJson(oldKey, wallets[0]!.payload)).resolves.toEqual({ id: "w1" });

  failOn = "";
  await rekeyLedgerToCustos(oldKey, newKey);
  expect(writes).toEqual(["e1", "e2", "e3", "w2", "w1"]);
  for (const row of [...wallets, ...expenses])
    await expect(decryptJson<unknown>(newKey, row.payload)).resolves.toEqual({ id: row.id });
});
