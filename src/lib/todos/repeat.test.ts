import { describe, expect, test } from "vitest";
import { translatorFor } from "@/i18n/translate";
import fixture from "./repeat.fixture.json";
import { currentOn, describeRepeat, fallsOn, lastOn, nextOn, occurrences, parseRepeat, prevOn, type OccurrenceState, type Repeat } from "./repeat";

const weekly = (...weekdays: number[]): Repeat => ({ freq: "week", every: 1, weekdays });

describe("parseRepeat", () => {
  const ok = (raw: unknown, start = "2027-01-04") => parseRepeat(raw, start);
  test("accepts every shape the spec allows", () => {
    expect(ok({ freq: "day", every: 3 })).toEqual({ ok: true, value: { freq: "day", every: 3 } });
    expect(ok({ freq: "week", every: 2, weekdays: [4, 1, 1] })).toEqual({ ok: true, value: { freq: "week", every: 2, weekdays: [1, 4] } });
    expect(ok({ freq: "month", every: 1, until: "2027-06-01" }).ok).toBe(true);
    expect(ok({ freq: "year", every: 99, count: 999 }).ok).toBe(true);
  });
  test.each([
    ["every 0", { freq: "day", every: 0 }],
    ["every 100", { freq: "day", every: 100 }],
    ["every 1.5", { freq: "day", every: 1.5 }],
    ["count 0", { freq: "day", every: 1, count: 0 }],
    ["count 1000", { freq: "day", every: 1, count: 1000 }],
    ["until and count", { freq: "day", every: 1, count: 2, until: "2027-02-01" }],
    ["an unknown frequency", { freq: "hour", every: 1 }],
    ["a week without weekdays", { freq: "week", every: 1 }],
    ["an empty weekday list", { freq: "week", every: 1, weekdays: [] }],
    ["weekday 0", { freq: "week", every: 1, weekdays: [0] }],
    ["weekday 8", { freq: "week", every: 1, weekdays: [8] }],
    ["weekdays on a month", { freq: "month", every: 1, weekdays: [1] }],
    ["a bad until", { freq: "day", every: 1, until: "2027-02-30" }],
    ["an unknown field", { freq: "day", every: 1, hour: 3 }],
    ["not an object", "daily"],
  ])("refuses %s", (_, raw) => expect(ok(raw)).toEqual({ ok: false, error: "repeat" }));
  test("needs a date and an end after the start", () => {
    expect(parseRepeat({ freq: "day", every: 1 }, null)).toEqual({ ok: false, error: "repeatNeedsDate" });
    expect(ok({ freq: "day", every: 1, until: "2027-01-01" })).toEqual({ ok: false, error: "repeatEndsBeforeStart" });
  });
});

describe("fallsOn, the cases the database shares", () => {
  test.each(fixture.fallsOn.map((c) => [JSON.stringify(c.rule), c.start, c.date, c.expected] as const))(
    "%s from %s on %s is %s",
    (rule, start, date, expected) => expect(fallsOn(JSON.parse(rule), start, date)).toBe(expected),
  );
});

describe("occurrences", () => {
  test("weekly on Monday", () => {
    expect(occurrences(weekly(1), "2027-01-04", "2027-01-01", "2027-01-31")).toEqual(["2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25"]);
  });
  test("every 3 days", () => {
    expect(occurrences({ freq: "day", every: 3 }, "2027-03-01", "2027-03-01", "2027-03-10")).toEqual(["2027-03-01", "2027-03-04", "2027-03-07", "2027-03-10"]);
  });
  test("every 2 weeks on Monday and Thursday", () => {
    expect(occurrences({ freq: "week", every: 2, weekdays: [1, 4] }, "2027-01-04", "2027-01-01", "2027-01-31"))
      .toEqual(["2027-01-04", "2027-01-07", "2027-01-18", "2027-01-21"]);
  });
  test("starting midweek on a weekly Monday rule", () => {
    expect(occurrences(weekly(1), "2027-01-06", "2027-01-01", "2027-01-20")).toEqual(["2027-01-06", "2027-01-11", "2027-01-18"]);
  });
  test("the 31st falls on the last day of shorter months", () => {
    expect(occurrences({ freq: "month", every: 1 }, "2027-01-31", "2027-01-01", "2027-04-30")).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  });
  test("a leap day falls on 28 February in other years", () => {
    expect(occurrences({ freq: "year", every: 1 }, "2028-02-29", "2028-01-01", "2032-12-31")).toEqual(["2028-02-29", "2029-02-28", "2030-02-28", "2031-02-28", "2032-02-29"]);
  });
  test("until a date and a number of times", () => {
    expect(occurrences({ ...weekly(1), until: "2027-01-20" }, "2027-01-04", "2027-01-01", "2027-12-31")).toEqual(["2027-01-04", "2027-01-11", "2027-01-18"]);
    expect(occurrences({ freq: "day", every: 1, count: 3 }, "2027-01-04", "2027-01-01", "2027-12-31")).toEqual(["2027-01-04", "2027-01-05", "2027-01-06"]);
  });
  test("a weekly count across weeks, from a start off the weekdays", () => {
    const rule: Repeat = { freq: "week", every: 2, weekdays: [1, 4], count: 5 };
    const all = occurrences(rule, "2027-01-06", "2027-01-01", "2027-12-31");
    expect(all).toEqual(["2027-01-06", "2027-01-07", "2027-01-18", "2027-01-21", "2027-02-01"]);
    expect(lastOn(rule, "2027-01-06")).toBe("2027-02-01");
  });
  test("lastOn agrees with the list for every frequency", () => {
    for (const rule of [{ freq: "day", every: 2, count: 7 }, { freq: "month", every: 1, count: 4 }, { freq: "year", every: 3, count: 3 }, { freq: "week", every: 1, weekdays: [2, 5, 6], count: 8 }] as Repeat[]) {
      const all = occurrences(rule, "2027-01-31", "2027-01-01", "2040-12-31");
      expect(all).toHaveLength(rule.count!);
      expect(lastOn(rule, "2027-01-31")).toBe(all.at(-1));
    }
    expect(lastOn({ freq: "day", every: 1 }, "2027-01-01")).toBeNull();
  });
  test("prev and next around a date", () => {
    expect(prevOn(weekly(1), "2027-01-04", "2027-01-14")).toBe("2027-01-11");
    expect(nextOn(weekly(1), "2027-01-04", "2027-01-14")).toBe("2027-01-18");
    expect(prevOn(weekly(1), "2027-01-04", "2027-01-03")).toBeNull();
    expect(nextOn({ ...weekly(1), count: 2 }, "2027-01-04", "2027-01-12")).toBeNull();
    expect(prevOn({ ...weekly(1), count: 2 }, "2027-01-04", "2027-06-01")).toBe("2027-01-11");
  });
});

describe("currentOn", () => {
  const states = (entries: [string, OccurrenceState][] = []) => new Map(entries);
  test("today", () => expect(currentOn(weekly(1), "2027-01-04", states(), "2027-01-11")).toBe("2027-01-11"));
  test("between dates, once the last is done", () => {
    expect(currentOn(weekly(1), "2027-01-04", states([["2027-01-11", "done"]]), "2027-01-13")).toBe("2027-01-18");
  });
  test("missed: the latest one, the older one is just missed", () => {
    expect(currentOn(weekly(1), "2027-01-04", states(), "2027-01-13")).toBe("2027-01-11");
  });
  test("skipped moves on like done", () => {
    expect(currentOn(weekly(1), "2027-01-04", states([["2027-01-11", "skipped"]]), "2027-01-11")).toBe("2027-01-18");
  });
  test("before the start, the start", () => expect(currentOn(weekly(1), "2027-01-04", states(), "2026-12-30")).toBe("2027-01-04"));
  test("a date ahead that is already ticked is passed over", () => {
    expect(currentOn(weekly(1), "2027-01-04", states([["2027-01-04", "done"]]), "2026-12-30")).toBe("2027-01-11");
    expect(currentOn(weekly(1), "2027-01-04", states([["2027-01-18", "done"], ["2027-01-25", "skipped"]]), "2027-01-13")).toBe("2027-01-11");
    expect(currentOn(weekly(1), "2027-01-04", states([["2027-01-11", "done"], ["2027-01-18", "done"], ["2027-01-25", "skipped"]]), "2027-01-13")).toBe("2027-02-01");
  });
  test("ended", () => {
    const rule = { freq: "day", every: 1, count: 3 } as Repeat;
    const done = states([["2027-01-04", "done"], ["2027-01-05", "done"], ["2027-01-06", "done"]]);
    expect(currentOn(rule, "2027-01-04", done, "2027-01-09")).toBeNull();
    // The last one is not done, so it stays current, and overdue for a todo.
    expect(currentOn(rule, "2027-01-04", states(), "2027-01-09")).toBe("2027-01-06");
  });
});

describe("describeRepeat", () => {
  const en = translatorFor("en", "repeat"), es = translatorFor("es", "repeat");
  test("English", () => {
    expect(describeRepeat({ freq: "day", every: 3 }, en, "en-US")).toBe("Every 3 days");
    expect(describeRepeat({ freq: "week", every: 2, weekdays: [1, 4], count: 5 }, en, "en-US")).toBe("Every 2 weeks on Monday and Thursday, 5 times");
    expect(describeRepeat({ freq: "month", every: 1, until: "2027-06-01" }, en, "en-US")).toBe("Every month, until Jun 1, 2027");
    expect(describeRepeat({ freq: "year", every: 1, count: 1 }, en, "en-US")).toBe("Every year, once");
  });
  test("Spanish", () => {
    expect(describeRepeat({ freq: "week", every: 1, weekdays: [1] }, es, "es")).toBe("Todas las semanas: lunes");
    expect(describeRepeat({ freq: "day", every: 2 }, es, "es")).toBe("Cada 2 días");
  });
});

test("the database's test checks the same days as this fixture", async () => {
  const { readFileSync } = await import("node:fs");
  const sql = readFileSync(new URL("../../../supabase/tests/card_series.test.sql", import.meta.url), "utf8");
  const json = sql.split("$json$")[1];
  expect(JSON.parse(json)).toEqual(fixture);
});
