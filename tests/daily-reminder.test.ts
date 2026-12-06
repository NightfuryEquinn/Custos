import { describe, expect, test } from "bun:test";
import { nextDailyReminder } from "@/lib/daily-reminder";
import type { DailySchedule } from "@/lib/daily";

function next(
  now: string,
  zone: string,
  time = "19:00",
  schedule: DailySchedule[] = [{ from: "2025-01-01", kind: "daily" }],
) {
  return nextDailyReminder({ schedule, time }, zone, new Date(now))?.toISOString();
}
describe("Daily reminder wall-clock schedule", () => {
  test("7 PM in the account timezone and a custom time at a fractional offset", () => {
    expect(next("2026-01-01T00:00Z", "Asia/Kuala_Lumpur")).toBe("2026-01-01T11:00:00.000Z");
    expect(next("2026-01-01T00:00Z", "Asia/Kathmandu", "17:41")).toBe("2026-01-01T11:56:00.000Z");
  });
  test("only scheduled weekdays and weekly Mondays", () => {
    const now = "2026-01-02T20:00Z";
    expect(next(now, "UTC", "19:00", [{ from: "2025-01-01", kind: "weekly" }])).toBe(
      "2026-01-05T19:00:00.000Z",
    );
    expect(
      next(now, "UTC", "19:00", [{ from: "2025-01-01", kind: "weekdays", weekdays: [6] }]),
    ).toBe("2026-01-04T19:00:00.000Z");
  });
  test("spring gap rolls forward and repeated hour has only one slot", () => {
    expect(next("2026-03-08T05:00Z", "America/New_York", "02:30")).toBe("2026-03-08T07:30:00.000Z");
    const fall = next("2026-11-01T04:00Z", "America/New_York", "01:30")!;
    expect(next(new Date(Date.parse(fall) + 1).toISOString(), "America/New_York", "01:30")).toBe(
      "2026-11-02T06:30:00.000Z",
    );
  });
});
