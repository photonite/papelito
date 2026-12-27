import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({ value: "installed" as "installed" | "prompt" | "manual" }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/lib/install", () => ({ useInstall: () => state.value, install: () => {} }));

import { InstallRow } from "./install-row";

test("a button that opens the browser's dialog where it can", () => {
  state.value = "prompt";
  const html = renderToStaticMarkup(<InstallRow />);
  expect(html).toMatch(/^<button[^>]*data-testid="install-row"/);
  expect(html).toContain("menu");
});

test("a link to the install page where the browser cannot open its dialog", () => {
  state.value = "manual";
  expect(renderToStaticMarkup(<InstallRow />)).toMatch(/^<a[^>]*href="\/install"/);
});

test("nothing once installed", () => {
  state.value = "installed";
  expect(renderToStaticMarkup(<InstallRow />)).toBe("");
});
