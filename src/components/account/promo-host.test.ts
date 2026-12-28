import { expect, test, vi } from "vitest";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key, useLocale: () => "en" }));

import { hintFor, hintMessage, whenNoToast } from "./promo-host";

test("shown on a phone where it is not snoozed, with or without the browser's dialog", () => {
  expect(hintFor("prompt", true, false)).toBe(true);
  expect(hintFor("manual", true, false)).toBe(true);
});

test("not on a computer, not while snoozed or retired, not when installed, not before the browser is asked", () => {
  expect(hintFor("prompt", false, false)).toBe(false);
  expect(hintFor("prompt", true, true)).toBe(false);
  expect(hintFor("installed", true, false)).toBe(false);
  expect(hintFor(null, true, false)).toBe(false);
});

test("on an iPhone or iPad the hint says installing brings notifications, in words that fit the moment", () => {
  expect(hintMessage(false, true)).toBe("hintIos");
  expect(hintMessage(false, true, "reminder")).toBe("hintIosReminder");
  expect(hintMessage(false, true, "invite")).toBe("hintIosInvite");
  expect(hintMessage(false, false)).toBe("hintHow");
  expect(hintMessage(true, false)).toBe("hint");
});

/** A page whose toasts come and go, and an observer that hears every change. */
function page(toasts: number) {
  const observers: (() => void)[] = [];
  vi.stubGlobal("MutationObserver", class {
    constructor(private run: () => void) {}
    observe() { observers.push(this.run); }
    disconnect() { observers.splice(observers.indexOf(this.run), 1); }
  });
  const doc = { body: {}, querySelector: () => (toasts > 0 ? {} : null) } as unknown as Document;
  return { doc, leave: () => { toasts--; [...observers].forEach((run) => run()); } };
}

test("a due promo shows at once when no toast is on screen", () => {
  const { doc } = page(0);
  const show = vi.fn();
  whenNoToast(show, doc);
  expect(show).toHaveBeenCalledOnce();
});

test("a due promo waits for every other toast to go, then shows once", () => {
  const { doc, leave } = page(2);
  const show = vi.fn();
  whenNoToast(show, doc);
  leave();
  expect(show).not.toHaveBeenCalled();
  leave();
  leave();
  expect(show).toHaveBeenCalledOnce();
});

test("a waiting promo can be let go", () => {
  const { doc, leave } = page(1);
  const show = vi.fn();
  whenNoToast(show, doc)();
  leave();
  expect(show).not.toHaveBeenCalled();
});
