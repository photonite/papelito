import { expect, test, vi } from "vitest";
import { install, installState } from "./install";

function fakeWindow({ standalone = false, iosStandalone = false, kept = null as null | { prompt: () => Promise<unknown> } } = {}) {
  return {
    matchMedia: (q: string) => ({ matches: standalone && q === "(display-mode: standalone)" }),
    navigator: { standalone: iosStandalone },
    __installPrompt: kept,
    dispatchEvent: vi.fn(),
  } as unknown as Parameters<typeof installState>[0];
}

test("installed when running standalone, on Android or iOS, even with a kept event", () => {
  expect(installState(fakeWindow({ standalone: true, kept: { prompt: async () => {} } }))).toBe("installed");
  expect(installState(fakeWindow({ iosStandalone: true }))).toBe("installed");
});

test("prompt with a kept event, manual without one", () => {
  expect(installState(fakeWindow({ kept: { prompt: async () => {} } }))).toBe("prompt");
  expect(installState(fakeWindow())).toBe("manual");
});

test("install opens the dialog once and lets the event go", () => {
  const prompt = vi.fn(async () => {});
  const win = fakeWindow({ kept: { prompt } });
  install(win);
  install(win);
  expect(prompt).toHaveBeenCalledTimes(1);
  expect(installState(win)).toBe("manual");
  expect(win.dispatchEvent).toHaveBeenCalledTimes(1);
});
