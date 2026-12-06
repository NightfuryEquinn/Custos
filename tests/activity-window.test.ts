import { expect, test } from "bun:test";
import { activityWindow } from "../src/lib/activity-window";
import { shiftIso } from "../src/lib/schedule";

for (const span of [7, 14, 28]) {
  test(`${span}-day Activity pages contain complete Monday-Sunday weeks across New Year`, () => {
    const page = activityWindow("2027-01-01", span);
    expect(page.days).toHaveLength(span);
    expect(new Date(page.start).getUTCDay()).toBe(1);
    expect(page.end).toBe("2027-01-03");
    const earlier = activityWindow("2027-01-01", span, shiftIso(page.start, -1));
    expect(earlier.end).toBe(shiftIso(page.start, -1));
    expect(activityWindow("2027-01-01", span, earlier.start)).toEqual(earlier);
    expect(activityWindow("2027-01-01", span, shiftIso(earlier.end, span))).toEqual(page);
    expect(activityWindow("2027-01-01", span, "2025-06-03").days).toContain("2025-06-03");
  });
}
