import { describe, expect, test } from "vitest";
import { translatorFor } from "@/i18n/translate";
import { describeReminder, nextMoment, parseReminder, REMINDERS_MAX, type ReminderCard, type ReminderFields, withPendingReminders } from "./reminders";
import { toInstant } from "./zone";

const blank = { at: null, first_date: null, first_time: null, repeat: null, offset_minutes: null, offset_days: null, time_of_day: null };
const once = (at: string, zone = "America/Argentina/Buenos_Aires"): ReminderFields => ({ ...blank, mode: "once", zone, at });
const own = (first_date: string, first_time: string, repeat: ReminderFields["repeat"], zone = "Europe/Madrid"): ReminderFields => ({ ...blank, mode: "own_rule", zone, first_date, first_time, repeat });
const before = (offset_minutes: number): ReminderFields => ({ ...blank, mode: "each_time", zone: "Europe/Madrid", offset_minutes });
const onDay = (offset_days: number, time_of_day: string, zone = "Europe/Madrid"): ReminderFields => ({ ...blank, mode: "each_time", zone, offset_days, time_of_day });

const open: ReminderCard = { status: "open" };
const madrid = (date: string, time: string) => toInstant(date, time, "Europe/Madrid");
// 2027-01-04 is a Monday.
const standup: ReminderCard = { status: null, due_date: "2027-01-04", due_time: "10:00:00", time_zone: "Europe/Madrid", repeat: { freq: "week", every: 1, weekdays: [1, 2, 3, 4, 5] } };
const plants: ReminderCard = { status: "open", due_date: "2027-03-01", repeat: { freq: "day", every: 3 } };

describe("nextMoment: once", () => {
  const r = once("2026-12-30T12:00:00.000Z");
  test("fires at its moment and is then gone", () => {
    expect(nextMoment(r, open, Date.parse("2026-12-29T00:00:00Z"))).toEqual({ at: Date.parse(r.at!), date: null });
    expect(nextMoment(r, open, Date.parse(r.at!) + 1)).toBeNull();
  });
  test("paused while done, kept for a reopening before its moment, gone after", () => {
    const done = { status: "done" };
    expect(nextMoment(r, done, Date.parse("2026-12-29T00:00:00Z"))).toBe("paused");
    expect(nextMoment(r, done, Date.parse("2026-12-31T00:00:00Z"))).toBeNull();
  });
});

describe("nextMoment: own rule", () => {
  const mondays = own("2027-01-04", "09:00", { freq: "week", every: 1, weekdays: [1] });
  test("every Monday at 9:00 in its zone", () => {
    expect(nextMoment(mondays, open, madrid("2027-01-05", "12:00"))).toEqual({ at: madrid("2027-01-11", "09:00"), date: null });
    expect(nextMoment(mondays, open, madrid("2027-01-11", "09:00"))).toEqual({ at: madrid("2027-01-11", "09:00"), date: null });
  });
  test("keeps 9:00 across the change of daylight saving", () => {
    const daily = own("2027-03-25", "09:00", { freq: "day", every: 1 });
    // Madrid moves to summer time on 28 March 2027.
    const after = nextMoment(daily, open, madrid("2027-03-28", "12:00"));
    expect(after).toEqual({ at: madrid("2027-03-29", "09:00"), date: null });
    expect(new Date((after as { at: number }).at).toISOString()).toBe("2027-03-29T07:00:00.000Z");
    expect(new Date((nextMoment(daily, open, madrid("2027-03-25", "08:00")) as { at: number }).at).toISOString()).toBe("2027-03-25T08:00:00.000Z");
  });
  test("ends after a number of times", () => {
    const thrice = own("2027-01-04", "09:00", { freq: "day", every: 1, count: 3 });
    expect(nextMoment(thrice, open, madrid("2027-01-06", "08:00"))).toEqual({ at: madrid("2027-01-06", "09:00"), date: null });
    expect(nextMoment(thrice, open, madrid("2027-01-06", "10:00"))).toBeNull();
  });
  test("done then reopened drops the Mondays it missed", () => {
    expect(nextMoment(mondays, { status: "done" }, madrid("2027-01-10", "12:00"))).toBe("paused");
    expect(nextMoment(mondays, open, madrid("2027-01-14", "12:00"))).toEqual({ at: madrid("2027-01-18", "09:00"), date: null });
  });
});

describe("nextMoment: each time", () => {
  test("15 minutes before a timed series, following it when it moves", () => {
    expect(nextMoment(before(15), standup, madrid("2027-01-04", "09:50"))).toEqual({ at: madrid("2027-01-05", "09:45"), date: "2027-01-05" });
    expect(nextMoment(before(15), { ...standup, due_time: "10:30:00" }, madrid("2027-01-04", "09:50"))).toEqual({ at: madrid("2027-01-04", "10:15"), date: "2027-01-04" });
  });
  test("skips occurrences that are skipped or done", () => {
    const card = { ...standup, occurrences: [{ date: "2027-01-05", state: "skipped" as const }, { date: "2027-01-06", state: "done" as const }] };
    expect(nextMoment(before(15), card, madrid("2027-01-04", "12:00"))).toEqual({ at: madrid("2027-01-07", "09:45"), date: "2027-01-07" });
  });
  test("on the day of an untimed series, and days before", () => {
    expect(nextMoment(onDay(0, "09:00"), plants, madrid("2027-03-02", "12:00"))).toEqual({ at: madrid("2027-03-04", "09:00"), date: "2027-03-04" });
    const birthday = { status: null, due_date: "2027-05-12", repeat: { freq: "year" as const, every: 1 } };
    expect(nextMoment(onDay(2, "18:00"), birthday, madrid("2027-01-01", "00:00"))).toEqual({ at: madrid("2027-05-10", "18:00"), date: "2027-05-12" });
  });
  test("is gone when the card stops repeating or its time no longer fits the offset", () => {
    expect(nextMoment(before(15), { ...standup, repeat: null }, madrid("2027-01-04", "09:00"))).toBeNull();
    expect(nextMoment(before(15), { ...standup, due_time: null }, madrid("2027-01-04", "09:00"))).toBeNull();
    expect(nextMoment(onDay(0, "09:00"), { ...plants, due_time: "10:00:00", time_zone: "Europe/Madrid" }, madrid("2027-03-01", "00:00"))).toBeNull();
  });
});

describe("parseReminder", () => {
  const now = Date.parse("2027-01-04T00:00:00Z");
  const zone = "Europe/Madrid";
  test("accepts each mode and keeps only its fields", () => {
    expect(parseReminder({ mode: "once", zone, at: "2027-01-05T08:00:00Z", repeat: { freq: "day", every: 1 } }, open, now)).toEqual({ ok: true, value: { ...blank, mode: "once", zone, at: "2027-01-05T08:00:00.000Z" } });
    expect(parseReminder({ mode: "own_rule", zone, first_date: "2027-01-04", first_time: "09:00", repeat: { freq: "week", every: 1, weekdays: [1] } }, open, now).ok).toBe(true);
    expect(parseReminder({ mode: "each_time", zone, offset_minutes: 15 }, standup, now).ok).toBe(true);
    expect(parseReminder({ mode: "each_time", zone, offset_days: 0, time_of_day: "09:00" }, plants, now).ok).toBe(true);
  });
  test.each([
    ["a moment in the past", { mode: "once", zone, at: "2027-01-03T08:00:00Z" }, open, "reminderPast"],
    ["a rule that has ended", { mode: "own_rule", zone, first_date: "2026-01-05", first_time: "09:00", repeat: { freq: "day", every: 1, count: 2 } }, open, "reminderPast"],
    ["each time on a card that does not repeat", { mode: "each_time", zone, offset_minutes: 15 }, open, "reminderNeedsRepeat"],
    ["minutes on a series without a time", { mode: "each_time", zone, offset_minutes: 60 }, plants, "reminderOffset"],
    ["a time of day on a timed series", { mode: "each_time", zone, offset_days: 0, time_of_day: "09:00" }, standup, "reminderOffset"],
    ["an unknown zone", { mode: "once", zone: "Mars/Olympus", at: "2027-01-05T08:00:00Z" }, open, "reminder"],
    ["an unknown mode", { mode: "hourly", zone }, open, "reminder"],
    ["a bad rule", { mode: "own_rule", zone, first_date: "2027-01-04", first_time: "09:00", repeat: { freq: "day", every: 0 } }, open, "repeat"],
    ["a bad time", { mode: "own_rule", zone, first_date: "2027-01-04", first_time: "25:00", repeat: { freq: "day", every: 1 } }, open, "reminder"],
  ])("refuses %s", (_, raw, card, error) => expect(parseReminder(raw, card, now)).toEqual({ ok: false, error }));
  test("refuses the eleventh on a card", () => {
    expect(parseReminder({ mode: "once", zone, at: "2027-01-05T08:00:00Z" }, open, now, REMINDERS_MAX)).toEqual({ ok: false, error: "reminderLimit" });
  });
});

describe("describeReminder", () => {
  const words = (locale: "en" | "es" | "ar", r: ReminderFields, viewer = "Europe/Madrid") =>
    describeReminder(r, translatorFor(locale, "reminders"), translatorFor(locale, "repeat"), locale === "en" ? "en-US" : locale, viewer);
  const mondays = own("2027-01-04", "09:00", { freq: "week", every: 1, weekdays: [1] });
  test("English", () => {
    expect(words("en", mondays)).toBe("Every week on Monday, 09:00");
    expect(words("en", before(15))).toBe("15 minutes before each time");
    expect(words("en", before(60))).toBe("1 hour before each time");
    expect(words("en", before(2880))).toBe("2 days before each time");
    expect(words("en", before(0))).toBe("At its time, each time");
    expect(words("en", onDay(2, "18:00"))).toBe("2 days before at 18:00, each time");
  });
  test("Spanish", () => {
    expect(words("es", mondays)).toBe("Todas las semanas: lunes, 09:00");
    expect(words("es", before(15))).toBe("15 minutos antes, cada vez");
    expect(words("es", onDay(0, "09:00"))).toBe("El mismo día a las 09:00, cada vez");
  });
  test("Arabic", () => {
    expect(words("ar", before(15))).toBe("قبل 15 دقيقة، كل مرة");
  });
  test("a once reminder set in another zone names that zone's time alongside", () => {
    const r = once("2026-12-30T12:00:00.000Z"); // 9:00 in Buenos Aires
    expect(words("en", r, "Europe/Madrid")).toBe("Wed, Dec 30, 13:00 (09:00 Buenos Aires)");
    expect(words("en", r, "America/Argentina/Buenos_Aires")).toBe("Wed, Dec 30, 09:00");
  });
});

describe("reminders being saved", () => {
  const fields = (at: string) => ({ mode: "once" as const, zone: "UTC", at, first_date: null, first_time: null, repeat: null, offset_minutes: null, offset_days: null, time_of_day: null });
  const r = (id: string, at: string) => ({ id, ...fields(at) });

  test("changes show in place, removals are gone, and new ones come last, each saying if it is still saving", () => {
    const shown = withPendingReminders([r("a", "2027-01-01T09:00:00Z"), r("b", "2027-01-02T09:00:00Z"), r("c", "2027-01-03T09:00:00Z")], [
      { kind: "change", id: "a", fields: fields("2027-02-01T09:00:00Z"), saving: true },
      { kind: "remove", id: "b" },
      { kind: "add", key: "pending-7", fields: fields("2027-03-01T09:00:00Z"), saving: false },
    ]);
    expect(shown.map((x) => [x.id, x.at, x.saving])).toEqual([
      ["a", "2027-02-01T09:00:00Z", true],
      ["c", "2027-01-03T09:00:00Z", undefined],
      ["pending-7", "2027-03-01T09:00:00Z", false],
    ]);
  });

  test("adds being saved count toward the limit", () => {
    const saved = Array.from({ length: REMINDERS_MAX - 1 }, (_, i) => r(`r${i}`, "2027-01-01T09:00:00Z"));
    expect(withPendingReminders(saved, [{ kind: "add", key: "pending-1", fields: fields("2027-01-01T09:00:00Z"), saving: true }])).toHaveLength(REMINDERS_MAX);
  });
});
