import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";

vi.mock("next-intl", () => ({ useLocale: () => "ar", useTranslations: () => (key: string) => key }));

import { Toast } from "./toast";

const base = { icon: "🗑️" as const, onClose: () => {}, testid: "delete-toast", className: "bottom-5 start-4" };

test("a toast is a paper card with its icon, its text, a close button and the reading direction", () => {
  const html = renderToStaticMarkup(<Toast {...base} message={{}}>Deleted “Taxes”.</Toast>);
  expect(html).toContain('role="status"');
  expect(html).toContain('dir="rtl"');
  expect(html).toContain('data-testid="delete-toast"');
  expect(html).toContain("bg-surface");
  expect(html).toContain("toast-enter");
  expect(html).toContain("Deleted “Taxes”.");
  expect(html).toContain('aria-label="dismiss"');
  expect(html).not.toContain(">undo<");
});

test("a toast that offers Undo has its button", () => {
  const html = renderToStaticMarkup(<Toast {...base} message={{}} undo={() => {}} undoTestid="delete-undo">Deleted “Taxes”.</Toast>);
  expect(html).toContain('data-testid="delete-undo"');
  expect(html).toContain(">undo<");
});

test("the action can carry its own label instead of Undo", () => {
  const html = renderToStaticMarkup(<Toast {...base} message={{}} undo={() => {}} action="Install">Put it on your home screen</Toast>);
  expect(html).toContain(">Install<");
  expect(html).not.toContain(">undo<");
});

test("nothing to say shows nothing", () => {
  expect(renderToStaticMarkup(<Toast {...base} message={null}>Deleted “Taxes”.</Toast>)).toBe("");
});
