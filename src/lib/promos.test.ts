import { expect, test } from "vitest";
import { afterClose, canShow, readPromos, RETIRE_AFTER, SNOOZE_MS, writePromo } from "./promos";

const DAY = 24 * 60 * 60 * 1000;

function memory(seed: Record<string, string> = {}) {
  const data = new Map(Object.entries(seed));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    data,
  } as unknown as Storage & { data: Map<string, string> };
}

test("never shown before means it can show", () => {
  expect(canShow(undefined, 0)).toBe(true);
});

test("a dismissal snoozes for 14 days, then it can show again", () => {
  const once = afterClose(undefined, "dismiss", 0);
  expect(once).toEqual({ dismissals: 1, until: SNOOZE_MS });
  expect(canShow(once, 13 * DAY)).toBe(false);
  expect(canShow(once, 15 * DAY)).toBe(true);
});

test("timing out counts as a dismissal", () => {
  expect(afterClose(undefined, "timeout", 0).dismissals).toBe(1);
});

test("the third dismissal retires it", () => {
  let record = afterClose(undefined, "dismiss", 0);
  for (let i = 1; i < RETIRE_AFTER; i++) record = afterClose(record, "dismiss", i * 15 * DAY);
  expect(record.retired).toBe(true);
  expect(canShow(record, 365 * DAY)).toBe(false);
});

test("using it retires it at once", () => {
  expect(canShow(afterClose(undefined, "undo", 0), 365 * DAY)).toBe(false);
});

test("the old install hint's key reads as one dismissal with no snooze, and is let go", () => {
  const storage = memory({ "install-hint": "1" });
  const promos = readPromos(storage);
  expect(promos?.install).toEqual({ dismissals: 1, until: 0 });
  expect(canShow(promos?.install, 0)).toBe(true);
  expect(storage.data.has("install-hint")).toBe(false);
  expect(readPromos(storage)?.install).toEqual({ dismissals: 1, until: 0 });
});

test("writes keep the other promos", () => {
  const storage = memory();
  writePromo("install", { dismissals: 1, until: 5 }, storage);
  writePromo("push", { dismissals: 0, until: 0, retired: true }, storage);
  expect(readPromos(storage)).toEqual({ install: { dismissals: 1, until: 5 }, push: { dismissals: 0, until: 0, retired: true } });
});

test("blocked storage reads as null, so nothing is shown", () => {
  const blocked = { getItem: () => { throw new Error("blocked"); } } as unknown as Storage;
  expect(readPromos(blocked)).toBeNull();
});
