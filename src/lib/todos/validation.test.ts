import { translatorFor } from "@/i18n/translate";
import { describe, expect, test } from "vitest";
import { validateTodo } from "./validation";

const check = (over: Partial<Parameters<typeof validateTodo>[0]>) =>
  validateTodo({ title: "book the flights", description: "", dueDate: "", ...over }, translatorFor("en", "errors"));

describe("title", () => {
  test("is trimmed", () => {
    expect(check({ title: "  book  " })).toMatchObject({ ok: true, value: { title: "book" } });
  });
  test.each(["", "   ", "\n\t", "a".repeat(201)])("rejects %j", (title) => {
    expect(check({ title }).ok).toBe(false);
  });
  test("accepts exactly 200 characters, counting emoji once", () => {
    expect(check({ title: "a".repeat(200) }).ok).toBe(true);
    expect(check({ title: "🎉".repeat(200) }).ok).toBe(true);
  });
});

describe("description", () => {
  test.each(["", "   "])("%j is stored as null", (description) => {
    expect(check({ description })).toMatchObject({ ok: true, value: { description: null } });
  });
  test("accepts 2000 characters and rejects 2001", () => {
    expect(check({ description: "a".repeat(2000) }).ok).toBe(true);
    expect(check({ description: "a".repeat(2001) }).ok).toBe(false);
  });
  test("counts a CRLF line break once", () => {
    expect(check({ description: "a".repeat(1998) + "\r\nb" }).ok).toBe(true);
  });
});

describe("due date", () => {
  test("is optional", () => {
    expect(check({})).toMatchObject({ ok: true, value: { due_date: null } });
  });
  test.each(["2026-12-20", "2001-01-01", "2028-02-29"])("accepts %s", (dueDate) => {
    expect(check({ dueDate })).toMatchObject({ ok: true, value: { due_date: dueDate } });
  });
  test.each(["tomorrow", "2026-02-30", "2026-13-01", "2027-02-29", "0000-01-01", "20-12-2026"])(
    "rejects %s",
    (dueDate) => {
      expect(check({ dueDate }).ok).toBe(false);
    },
  );
});

describe("look", () => {
  test("is left out when not given", () => {
    expect(check({})).toEqual({ ok: true, value: { title: "book the flights", description: null, due_date: null } });
  });
  test("is kept when valid", () => {
    expect(check({ color: "pink", paper: "hstripes" })).toMatchObject({ ok: true, value: { color: "pink", paper: "hstripes" } });
  });
  test.each([{ color: "brown" }, { color: "" }, { paper: "papyrus" }])("rejects %j", (over) => {
    expect(check(over).ok).toBe(false);
  });
});

describe("time, zone and repeat", () => {
  const dated = { dueDate: "2027-01-12" };
  test("a time in a zone is kept", () => {
    expect(check({ ...dated, dueTime: "10:00", timeZone: "Europe/Madrid" })).toMatchObject({ ok: true, value: { due_time: "10:00", time_zone: "Europe/Madrid" } });
  });
  test("an empty time clears the time and the zone", () => {
    expect(check({ ...dated, dueTime: "", timeZone: "Europe/Madrid" })).toMatchObject({ ok: true, value: { due_time: null, time_zone: null } });
  });
  test("a form without them leaves them alone", () => {
    const result = check(dated);
    expect(result.ok && ("due_time" in result.value || "repeat" in result.value)).toBe(false);
  });
  test.each([
    ["a bad time", { ...dated, dueTime: "25:00", timeZone: "Europe/Madrid" }, "Enter a valid time."],
    ["a time without a date", { dueTime: "10:00", timeZone: "Europe/Madrid" }, "Give it a date before giving it a time."],
    ["an unknown zone", { ...dated, dueTime: "10:00", timeZone: "Mars/Olympus" }, "Choose a time zone."],
    ["a rule without a date", { repeat: '{"freq":"day","every":1}' }, "Give it a date before making it repeat."],
    ["a bad rule", { ...dated, repeat: '{"freq":"day","every":0}' }, "Choose a valid repeat rule."],
    ["a rule that is not JSON", { ...dated, repeat: "daily" }, "Choose a valid repeat rule."],
    ["an end before the start", { ...dated, repeat: '{"freq":"day","every":1,"until":"2027-01-01"}' }, "The repeat can't end before its first date."],
  ])("refuses %s", (_, over, error) => expect(check(over)).toEqual({ ok: false, error }));
  test("a rule is kept, and an empty one clears it", () => {
    expect(check({ ...dated, repeat: '{"freq":"week","every":1,"weekdays":[2]}' })).toMatchObject({ ok: true, value: { repeat: { freq: "week", every: 1, weekdays: [2] } } });
    expect(check({ ...dated, repeat: "" })).toMatchObject({ ok: true, value: { repeat: null } });
  });
});
