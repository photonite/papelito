import { describe, expect, test } from "vitest";
import { isZone, toInstant, wallTime } from "./zone";

const iso = (t: number) => new Date(t).toISOString().slice(0, 16);

describe("toInstant", () => {
  test("10:00 in Madrid stays 10:00 across the clock change", () => {
    expect(iso(toInstant("2027-01-11", "10:00", "Europe/Madrid"))).toBe("2027-01-11T09:00");
    expect(iso(toInstant("2027-04-05", "10:00", "Europe/Madrid"))).toBe("2027-04-05T08:00");
  });
  test("a zone without clock changes", () => {
    expect(iso(toInstant("2027-04-05", "10:00", "America/Argentina/Buenos_Aires"))).toBe("2027-04-05T13:00");
  });
  test("a time the clocks skip moves forward by the gap", () => {
    const t = toInstant("2027-03-28", "02:30", "Europe/Madrid");
    expect(iso(t)).toBe("2027-03-28T01:30");
    expect(wallTime(t, "Europe/Madrid").time).toBe("03:30");
  });
  test("a time that happens twice is the first of the two", () => {
    expect(iso(toInstant("2027-10-31", "02:30", "Europe/Madrid"))).toBe("2027-10-31T00:30");
  });
});

describe("wallTime", () => {
  test("23:30 in Madrid is the next morning in Tokyo", () => {
    expect(wallTime(toInstant("2027-01-12", "23:30", "Europe/Madrid"), "Asia/Tokyo")).toEqual({ date: "2027-01-13", time: "07:30" });
  });
  test("10:00 in Madrid in January is 06:00 in Buenos Aires", () => {
    expect(wallTime(toInstant("2027-01-12", "10:00", "Europe/Madrid"), "America/Argentina/Buenos_Aires")).toEqual({ date: "2027-01-12", time: "06:00" });
  });
});

test("isZone", () => {
  expect(isZone("Europe/Madrid")).toBe(true);
  expect(isZone("Mars/Olympus")).toBe(false);
  expect(isZone("")).toBe(false);
});
