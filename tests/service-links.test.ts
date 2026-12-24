import { buildCategoryIndex } from "@/frontend/lib/categories";
import { buildSearchDocuments } from "@/frontend/lib/search/documents";
import { indexDocuments, searchIndex } from "@/frontend/lib/search/model";
import {
  generatedServiceName,
  renameForKm,
  renameForVehicle,
  serviceName,
} from "@/frontend/lib/vehicle-services";
import { moveEventTo } from "@/lib/schedule";
import { expect, test } from "bun:test";

test("a moved appointment keeps how many days it lasts", () => {
  expect(moveEventTo({ date: "2026-12-30", endDate: "2027-01-01" }, "2027-02-27")).toEqual({
    date: "2027-02-27",
    endDate: "2027-03-01",
  });
  expect(moveEventTo({ date: "2026-12-30", endDate: null }, "2026-11-02")).toEqual({
    date: "2026-11-02",
    endDate: null,
  });
});

test("a generated name follows the mileage and vehicle; a typed one stays", () => {
  const name = generatedServiceName(10_000, "Myvi");

  expect(serviceName({ name: "Myvi" }, { serviceKm: 10_000 })).toBe(name);
  expect(serviceName({ name: "Myvi" }, { serviceKm: 10_000, name: "Brake pads" })).toBe(
    "Brake pads",
  );
  expect(renameForKm("10,000 km service · Myvi", 10_000, 20_000)).toBe("20,000 km service · Myvi");
  expect(renameForKm("10,000 公里保养 · Myvi", 10_000, 20_000)).toBe("20,000 公里保养 · Myvi");
  expect(renameForKm("Brake pads", 10_000, 20_000)).toBe("Brake pads");
  expect(renameForVehicle(name, "Myvi", "Myvi 2")).toBe("10,000 km service · Myvi 2");
  expect(renameForVehicle("Brake pads", "Myvi", "Myvi 2")).toBe("Brake pads");
});

test("search finds a service by mileage, vehicle, date, fee or odometer", () => {
  const source = {
    wallets: [],
    categoryIndex: buildCategoryIndex([]),
    todoLists: [],
    capitalPlans: [],
    vehicles: [
      {
        id: "v",
        name: "Myvi",
        model: "",
        type: "car",
        services: [
          { id: "s", date: "2026-12-20", serviceKm: 10_000, odometer: 10_240, fee: 320.5 },
          { id: "n", date: "2026-12-21", serviceKm: 20_000, name: "Brake pads" },
        ],
      },
    ],
    daily: { routines: [], completions: [] },
    nudges: { nudges: [] },
  } as unknown as Parameters<typeof buildSearchDocuments>[0];
  const documents = buildSearchDocuments(source, {
    expenses: [],
    events: [],
    fills: [],
    checkIns: [],
  });
  const index = indexDocuments(documents);

  for (const query of [
    "10000 km",
    "10,000 km service",
    "myvi maintenance",
    "保养",
    "2026-12-20",
    "320.5",
    "10240",
  ])
    expect(searchIndex(index, query)).toContain("service:v:s:");
  for (const query of ["brake pads", "20,000 km"])
    expect(searchIndex(index, query)).toEqual(["service:v:n:"]);
  expect(documents.find((row) => row.key === "service:v:s:")?.target).toEqual({
    kind: "service",
    view: "vehicles",
    id: "s",
    parentId: "v",
    date: "2026-12-20",
  });
});
