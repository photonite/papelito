import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { messagesFor } from "@/i18n/messages";
import type { Locale } from "@/i18n/locales";
import type { Todo } from "@/lib/todos/view";
import { SendMenu } from "./send-menu";

const card = { id: "c1", kind: "note", title: "Groceries", status: null, description: null, due_date: null, due_time: null, time_zone: null, repeat: null } as unknown as Todo;
const render = (locale: Locale = "en") =>
  renderToStaticMarkup(<NextIntlClientProvider locale={locale} timeZone="UTC" messages={messagesFor(locale)}><SendMenu card={card} subItems={[]} /></NextIntlClientProvider>);

describe("the Send control", () => {
  test("is an icon named for screen readers and by tooltip, opening its menu of formats", () => {
    const html = render();
    expect(html).toMatch(/<button[^>]*aria-label="Send card"[^>]*data-tooltip="Send card"/);
    expect(html).toMatch(/popovertarget="send-c1"/i);
    expect(html).toMatch(/id="send-c1"[^>]*popover/);
    expect(html).toMatch(/data-testid="send-text"[^>]*>.*Text<\/button>/);
  });

  test("speaks the person's language", () => {
    expect(render("es")).toContain('aria-label="Enviar papelito"');
    expect(render("ar")).toContain("نص");
  });
});
