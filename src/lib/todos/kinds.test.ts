import { describe, expect, test } from "vitest";
import { canAssign, hasDate, hasDeadline, hasStatus, isKind, KIND_LIST, KINDS } from "./kinds";

describe("kinds", () => {
  test("a todo has a status, a date that is a deadline, and people to assign", () => {
    expect([hasStatus("todo"), hasDate("todo"), hasDeadline("todo"), canAssign("todo")]).toEqual([true, true, true, true]);
  });
  test("a note has a date, which is not a deadline, and none of the rest", () => {
    expect([hasStatus("note"), hasDate("note"), hasDeadline("note"), canAssign("note")]).toEqual([false, true, false, false]);
  });
  test("only the known kinds are kinds", () => {
    expect(KIND_LIST).toEqual(["todo", "note"]);
    expect(isKind("note")).toBe(true);
    expect(isKind("memo")).toBe(false);
    expect(isKind(undefined)).toBe(false);
    // Not an inherited property either.
    expect(isKind("toString")).toBe(false);
  });
  test("every kind says every thing, so a new one cannot leave one out", () => {
    for (const kind of KIND_LIST) expect(Object.keys(KINDS[kind]).sort()).toEqual(["assign", "date", "deadline", "status"]);
  });
});
