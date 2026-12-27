import { expect, test } from "vitest";
import { insertPick, toEditable, toStored, triggerAt, type Pick } from "./mention-edit";

const A = "11111111-1111-4111-8111-111111111111";
const B = "44444444-4444-4444-8444-444444444444";
const C = "22222222-2222-4222-8222-222222222222";
const t = (key: string) => key;

test("a picked person is stored as their mention", () => {
  const picks: Pick[] = [];
  const typed = "ask @Da";
  const at = triggerAt(typed, typed.length)!;
  const { text, caret } = insertPick(typed, at.start, typed.length, { label: "@Dana", token: `@[u:${A}]` }, picks);
  expect(toStored(text, picks)).toBe(`ask @[u:${A}] `);
  expect(caret).toBe(text.length);
});

test("reopening the field shows labels and saves the same text", () => {
  const stored = `ask @[u:${A}] about #[c:${C}]`;
  const { text, picks } = toEditable(stored, { [`u:${A}`]: { state: "person", name: "Dana", avatar: null, userId: A }, [`c:${C}`]: { state: "card", title: "Groceries", color: null } }, t);
  expect(text.replace(/[⁣​]/g, "")).toBe("ask @Dana about #Groceries");
  expect(toStored(text, picks)).toBe(stored);
});

test("a label edited away is text", () => {
  const { text, picks } = toEditable(`hi @[u:${A}]`, { [`u:${A}`]: { state: "person", name: "Dana", avatar: null, userId: A } }, t);
  expect(toStored(text.replace("Dana", "Dan"), picks)).toBe("hi @Dan");
  // Cut in half: the rest of it is text, with no separators left in it.
  expect(toStored(text.slice(0, -3), picks)).toBe("hi @Da");
});

test("two people with the same name stay apart", () => {
  const picks: Pick[] = [];
  let { text } = insertPick("", 0, 0, { label: "@Dana", token: `@[u:${A}]` }, picks);
  ({ text } = insertPick(text, text.length, text.length, { label: "@Dana", token: `@[u:${B}]` }, picks));
  expect(toStored(text, picks)).toBe(`@[u:${A}] @[u:${B}] `);
  // Deleting the first leaves the second as the second.
  const second = text.slice(text.indexOf(" ") + 1);
  expect(toStored(second, picks)).toBe(`@[u:${B}] `);
});

test("typing a name without picking it stays text", () => {
  expect(toStored("@Dana", [])).toBe("@Dana");
});

test("a sign opens the list only at the start of a word", () => {
  expect(triggerAt("@", 1)).toEqual({ sign: "@", query: "", start: 0 });
  expect(triggerAt("see #gro", 8)).toEqual({ sign: "#", query: "gro", start: 4 });
  expect(triggerAt("mail me@home", 12)).toBeNull();
  expect(triggerAt("@dana smith", 11)).toBeNull();
  expect(triggerAt("مرحبا @دا", 9)).toEqual({ sign: "@", query: "دا", start: 6 });
});
