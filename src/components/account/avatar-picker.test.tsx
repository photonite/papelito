import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import en from "../../../messages/en.json";

vi.mock("next-intl", () => ({
  useTranslations: (scope: "avatar" | "animals") => (key: string) =>
    key.split(".").reduce<unknown>((tree, part) => (tree as Record<string, unknown>)[part], en[scope]),
}));

import { AvatarPicker } from "./avatar-picker";

const pressed = (html: string) => [...html.matchAll(/aria-label="([^"]+)" data-tooltip="[^"]*" aria-pressed="true"/g)].map((m) => m[1]);
const render = (props: Partial<Parameters<typeof AvatarPicker>[0]>) =>
  renderToStaticMarkup(<AvatarPicker value={{ animal: "puma", color: "red" }} start={{ animal: "tero", color: "blue" }} photo={null} onChange={() => {}} {...props} />);

test("the current choice is pressed, and every animal is drawn in its color", () => {
  const html = render({});
  expect(pressed(html)).toEqual(["Red", "Puma"]);
  expect(html).toContain('src="/avatars/tero.red.svg"');
  expect(html.match(/aria-label=/g)).toHaveLength(9 + 86);
});

test("each animal is named in the page's language", () => {
  const html = render({});
  expect(html).toContain('aria-label="Maned wolf"');
  expect(html).toContain('aria-label="Natural colors"');
});

test("the photo choice appears only when there is a photo", () => {
  expect(render({})).not.toContain("Your Google photo");
  const html = render({ value: "photo", photo: "https://lh3.googleusercontent.com/a/x" });
  expect(html).toMatch(/aria-pressed="true"[^>]*>.*Your Google photo/);
  expect(pressed(html)).toEqual([]);
  expect(html).toContain('src="/avatars/tero.blue.svg"');
});
