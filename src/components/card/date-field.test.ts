import { describe, expect, test } from "vitest";
import { aheadOf, EMPTY_WHEN } from "./date-field";

describe("a moment still to come", () => {
  const now = new Date(2027, 0, 4, 14, 20);
  test("a day is given 09:00 and the device's zone", () => {
    expect(aheadOf({ ...EMPTY_WHEN, date: "2027-01-05" }, now, "Europe/Madrid")).toMatchObject({ date: "2027-01-05", time: "09:00", zone: "Europe/Madrid" });
  });
  test("today's passed time moves to the next hour", () => {
    expect(aheadOf({ ...EMPTY_WHEN, date: "2027-01-04", time: "09:00", zone: "UTC" }, now, "UTC").time).toBe("15:00");
    expect(aheadOf({ ...EMPTY_WHEN, date: "2027-01-04", time: "18:30", zone: "UTC" }, now, "UTC").time).toBe("18:30");
  });
  test("a past day becomes today", () => {
    expect(aheadOf({ ...EMPTY_WHEN, date: "2027-01-01", time: "20:00", zone: "UTC" }, now, "UTC")).toMatchObject({ date: "2027-01-04", time: "20:00" });
  });
  test("late at night, the last minute of the day", () => {
    expect(aheadOf({ ...EMPTY_WHEN, date: "2027-01-04" }, new Date(2027, 0, 4, 23, 10), "UTC").time).toBe("23:59");
  });
  test("no day, nothing to do", () => {
    expect(aheadOf(EMPTY_WHEN, now, "UTC")).toBe(EMPTY_WHEN);
  });
});
