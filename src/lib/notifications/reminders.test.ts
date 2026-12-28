import { describe, expect, test } from "vitest";
import { momentFor, type StaleReminder } from "./reminders";

const base: StaleReminder = {
  id: "r1", version: 1, mode: "own_rule", zone: "Europe/Madrid", at: null, first_date: "2027-01-04", first_time: "09:00",
  repeat: { freq: "day", every: 1 }, offset_minutes: null, offset_days: null, time_of_day: null, fired_at: null,
  due_date: null, due_time: null, time_zone: null, card_repeat: null, status: "open", occurrences: [],
};

describe("momentFor", () => {
  const now = Date.parse("2027-01-05T07:00:00Z"); // 8:00 in Madrid
  test("the next moment from now", () => {
    expect(momentFor(base, now)).toEqual({ id: "r1", version: 1, next_at: "2027-01-05T08:00:00.000Z", next_date: null, gone: false });
  });
  test("never the moment it last fired, even when that is now", () => {
    expect(momentFor({ ...base, fired_at: "2027-01-05T08:00:00.000Z" }, Date.parse("2027-01-05T08:00:00Z")).next_at).toBe("2027-01-06T08:00:00.000Z");
  });
  test("paused while done, gone when it will never fire again", () => {
    expect(momentFor({ ...base, status: "done" }, now)).toMatchObject({ next_at: null, gone: false });
    expect(momentFor({ ...base, mode: "once", at: "2027-01-01T00:00:00Z", first_date: null, first_time: null, repeat: null }, now)).toMatchObject({ gone: true });
  });
  test("each time follows the card's series", () => {
    const each = { ...base, mode: "each_time" as const, first_date: null, first_time: null, repeat: null, offset_minutes: 15,
      due_date: "2027-01-04", due_time: "10:00:00", time_zone: "Europe/Madrid", card_repeat: { freq: "day" as const, every: 1 } };
    expect(momentFor(each, now)).toMatchObject({ next_at: "2027-01-05T08:45:00.000Z", next_date: "2027-01-05" });
  });
});
