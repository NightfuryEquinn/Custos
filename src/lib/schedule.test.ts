import { expect, test } from "bun:test";
import { isReminderDueNow, reminderTargets, type ScheduleEvent } from "./schedule";

const allDay: ScheduleEvent = {
  date: "2027-01-01",
  allDay: true,
  time: null,
  repeat: "once",
  lead: "at",
};

/** Days of the reminders due at `now`. */
function dueDays(ev: ScheduleEvent, now: string, timeZone = "UTC") {
  const at = new Date(now);

  return reminderTargets(ev, at, timeZone)
    .filter((target) => isReminderDueNow(target.remindAtMs, at.getTime()))
    .map((target) => target.dayIso);
}

test("an event that ends in 9999 costs no more than a short one", () => {
  const started = performance.now();
  expect(
    dueDays({ ...allDay, endDate: "9999-12-31" }, "2030-05-05T01:00:00Z", "Asia/Kuala_Lumpur"),
  ).toEqual(["2030-05-05"]);
  expect(performance.now() - started).toBeLessThan(100);
});

test("short events, repeats and far timezones still remind", () => {
  expect(dueDays({ ...allDay, endDate: "2027-01-03" }, "2027-01-03T09:00:00Z")).toEqual([
    "2027-01-03",
  ]);
  expect(dueDays({ ...allDay, endDate: "2027-01-03" }, "2027-01-04T09:00:00Z")).toEqual([]);
  expect(dueDays({ ...allDay, lead: "1d" }, "2026-12-31T09:00:00Z")).toEqual(["2027-01-01"]);
  expect(dueDays({ ...allDay, repeat: "monthly" }, "2027-04-01T09:00:00Z")).toEqual(["2027-04-01"]);
  /* 9:00 on the 1st, in the first and the last places on Earth to reach it. */
  expect(dueDays(allDay, "2026-12-31T19:00:00Z", "Pacific/Kiritimati")).toEqual(["2027-01-01"]);
  expect(dueDays(allDay, "2027-01-01T20:00:00Z", "Pacific/Pago_Pago")).toEqual(["2027-01-01"]);
});
