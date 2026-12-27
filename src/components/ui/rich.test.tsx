import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { messagesFor } from "@/i18n/messages";
import type { Resolved } from "@/lib/mentions";
import { MentionsProvider } from "./mention";
import { Rich } from "./rich";

const U = "11111111-1111-4111-8111-111111111111";
const I = "33333333-3333-4333-8333-333333333333";
const C = "22222222-2222-4222-8222-222222222222";

const render = (text: string, resolved: Resolved) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={messagesFor("en")}>
      <MentionsProvider value={resolved}><Rich text={text} /></MentionsProvider>
    </NextIntlClientProvider>,
  );

test("a person shows their name and photo", () => {
  const html = render(`hi @[u:${U}]!`, { [`u:${U}`]: { state: "person", name: "Dana", avatar: "https://lh3.googleusercontent.com/dana", userId: U } });
  expect(html).toContain("hi ");
  expect(html).toMatch(/@(<!-- -->)?Dana/);
  expect(html).toContain("googleusercontent.com/dana");
  expect(html).not.toContain(U);
});

test("a card the reader can open is a link with its color", () => {
  const html = render(`#[c:${C}]`, { [`c:${C}`]: { state: "card", title: "Groceries", color: "green" } });
  expect(html).toContain(`href="/t/${C}"`);
  expect(html).toContain('data-color="green"');
  expect(html).toMatch(/#(<!-- -->)?Groceries/);
});

test.each([
  ["a pending invite to a member", `@[i:${I}]`, { [`i:${I}`]: { state: "invited", email: null } }, "invited person"],
  ["a pending invite to the owner", `@[i:${I}]`, { [`i:${I}`]: { state: "invited", email: "dana@example.com" } }, "dana@example.com"],
  ["a withdrawn invite", `@[i:${I}]`, {}, "someone"],
  ["a private card", `#[c:${C}]`, { [`c:${C}`]: { state: "private" } }, "private card"],
  ["a deleted card", `#[c:${C}]`, { [`c:${C}`]: { state: "deleted" } }, "deleted card"],
] as [string, string, Resolved, string][])("%s", (_name, text, resolved, label) => {
  const html = render(text, resolved);
  expect(html).toContain(label);
  expect(html).not.toContain("href=");
});

test("text that only looks like a mention stays text", () => {
  expect(render("@Dana and @[u:nope]", {})).toBe("@Dana and @[u:nope]");
});
