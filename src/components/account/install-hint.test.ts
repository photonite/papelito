import { expect, test, vi } from "vitest";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

import { hintFor } from "./install-hint";

test("shown on a phone that has not installed or seen it, with or without the browser's dialog", () => {
  expect(hintFor("prompt", true, false)).toBe(true);
  expect(hintFor("manual", true, false)).toBe(true);
});

test("not on a computer, not once seen, not when installed, not before the browser is asked", () => {
  expect(hintFor("prompt", false, false)).toBe(false);
  expect(hintFor("prompt", true, true)).toBe(false);
  expect(hintFor("installed", true, false)).toBe(false);
  expect(hintFor(null, true, false)).toBe(false);
});

test("on an iPhone or iPad the hint says installing brings notifications", async () => {
  const { hintMessage } = await import("./install-hint");
  expect(hintMessage(false, true)).toBe("hintIos");
  expect(hintMessage(false, false)).toBe("hintHow");
  expect(hintMessage(true, false)).toBe("hint");
});
