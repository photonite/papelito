import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { messagesFor } from "@/i18n/messages";
import type { Locale } from "@/i18n/locales";
import type { Reminder, Todo } from "@/lib/todos/view";
import { BoardBell, nextReminder, ReminderBell, RemindersPanel } from "./reminders";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/components/saving/operation-provider", async () => {
  const { OperationOwner } = await import("@/lib/form-operations/operation-owner");
  const owner = new OperationOwner(() => null);
  return { useOperationOwner: () => owner, useOperations: () => owner.getSnapshot() };
});

const blank = { at: null, first_date: null, first_time: null, repeat: null, offset_minutes: null, offset_days: null, time_of_day: null };
const mondays: Reminder = { ...blank, id: "r1", mode: "own_rule", zone: "Europe/Madrid", first_date: "2027-01-04", first_time: "09:00", repeat: { freq: "week", every: 1, weekdays: [1] } };
const before: Reminder = { ...blank, id: "r2", mode: "each_time", zone: "Europe/Madrid", offset_minutes: 15 };
const card = (extra: Partial<Todo> = {}) => ({
  id: "c1", kind: "todo", title: "standup", status: "open", due_date: null, due_time: null, time_zone: null, repeat: null, occurrences: [],
  reminders: [], ...extra,
}) as unknown as Todo;

function render(node: React.ReactNode, locale: Locale = "en") {
  return renderToStaticMarkup(<NextIntlClientProvider locale={locale} timeZone="UTC" messages={messagesFor(locale)}>{node}</NextIntlClientProvider>);
}

describe("the panel on the card's screen", () => {
  test("lists the viewer's reminders in words, each with a way to change and to remove it", () => {
    const standup = card({ due_date: "2027-01-04", due_time: "10:00", time_zone: "Europe/Madrid", repeat: { freq: "week", every: 1, weekdays: [1, 2, 3, 4, 5] }, reminders: [mondays, before] });
    const html = render(<RemindersPanel todo={standup} onClose={() => {}} />);
    expect(html).toContain("Every week on Monday, 09:00");
    expect(html).toContain("15 minutes before each time");
    expect(html).toContain('aria-label="Remove reminder: 15 minutes before each time"');
    expect(html).toContain('aria-label="Change reminder: Every week on Monday, 09:00"');
    expect(html).toContain("Before each time");
    // The moment picker speaks of a reminder, not of the card's due date.
    expect(html).toContain('aria-label="When to remind you"');
    expect(html).toContain("Pick a day and time");
    expect(html).not.toContain("Add a due date");
  });
  test("shows one way of adding at a time, the others behind their switch", () => {
    const html = render(<RemindersPanel todo={card({ due_date: "2027-01-04", repeat: { freq: "week", every: 1, weekdays: [1] } })} onClose={() => {}} />);
    expect(html).toMatch(/aria-pressed="true"[^>]*>Pick a time</);
    expect(html).toMatch(/aria-pressed="false"[^>]*>Each time</);
    expect(html).not.toContain("Save reminder: Before each time");
  });
  test("with none, says that only the viewer sees theirs", () => {
    expect(render(<RemindersPanel todo={card()} onClose={() => {}} />)).toContain("No reminders yet. Only you see yours.");
  });
  test("offers reminding before each time only on a repeating card", () => {
    expect(render(<RemindersPanel todo={card({ due_date: "2027-01-04" })} onClose={() => {}} />)).not.toContain("Before each time");
  });
  test("in Spanish", () => {
    expect(render(<RemindersPanel todo={card({ reminders: [mondays] })} onClose={() => {}} />, "es")).toContain("Todas las semanas: lunes, 09:00");
  });
});

describe("bells", () => {
  test("the screen's bell is labelled for screen readers and keyboards", () => {
    expect(render(<ReminderBell todo={card({ reminders: [mondays] })} open={false} onToggle={() => {}} />)).toMatch(/<button[^>]*aria-expanded="false"[^>]*aria-label="Your reminders"/);
  });
  test("the board's bell is drawn only once the browser knows the time", () => {
    expect(render(<BoardBell todo={card({ reminders: [mondays] })} />)).toBe("");
  });
});

describe("nextReminder", () => {
  const now = Date.parse("2027-01-05T12:00:00Z");
  test("the soonest of a card's reminders", () => {
    const soon = { ...blank, id: "r3", mode: "once" as const, zone: "Europe/Madrid", at: "2027-01-06T08:00:00.000Z" };
    expect(nextReminder(card({ reminders: [mondays, soon] }), now)).toEqual({ at: Date.parse("2027-01-06T08:00:00.000Z") });
  });
  test("paused while the todo is done, so the board shows no bell", () => {
    expect(nextReminder(card({ status: "done", reminders: [mondays] }), now)).toBe("paused");
  });
  test("nothing without reminders", () => {
    expect(nextReminder(card(), now)).toBeNull();
  });
});
