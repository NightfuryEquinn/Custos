import { decodeVehicle, encodeVehicleUpdate, type VehicleWire } from "@/frontend/lib/crypto/codec";
import type { Vehicle } from "@/frontend/lib/types";
import { expect, test } from "bun:test";

test("a vehicle keeps its maintenance log and links through encryption", async () => {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, [
    "encrypt",
    "decrypt",
  ]);
  const services: Vehicle["services"] = [
    { id: "a", name: "Brake pads", date: "2026-12-01", serviceKm: 1000 },
    {
      id: "b",
      date: "2026-12-20",
      serviceKm: 10_000,
      odometer: 10_240,
      fee: 320.5,
      eventId: "e",
      expenseId: "x",
    },
  ];
  const body = await encodeVehicleUpdate(
    { name: "Myvi", model: "", type: "car", glyph: "", services },
    key,
  );
  const saved = await decodeVehicle({ id: "v", createdAt: "", ...body } as VehicleWire, key);

  expect(body.payload).not.toContain("10240");
  expect(saved.services).toEqual(services);
});
