import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { messagesFor } from "@/i18n/messages";
import type { Notification } from "@/lib/notifications/copy";
import { Body } from "./notifications-bell";

const reminder: Notification = {
  id: 1, kind: "reminder", todo_id: "t1", actor_name: "", todo_title: "book flights", created_at: "2027-01-05T08:00:00Z",
  read_at: null, comment_count: 0, actor_names: [],
};
const render = (n: Notification) => renderToStaticMarkup(
  <NextIntlClientProvider locale="en" timeZone="UTC" messages={messagesFor("en")}><Body notification={n} unread={false} /></NextIntlClientProvider>,
);

test("a reminder in the list says so, with a bell where others show who acted", () => {
  const html = render(reminder);
  expect(html).toContain("Reminder: ");
  expect(html).toContain("book flights");
  expect(html).toContain("/emoji/1F514.svg");
  expect(html).not.toContain('data-testid="avatar-');
});

test("other news still shows who acted", () => {
  expect(render({ ...reminder, kind: "done_by_recipient", actor_name: "Sam" })).not.toContain("/emoji/1F514.svg");
});
