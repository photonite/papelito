import { describe, expect, test } from "vitest";
import { formatDueDate } from "@/lib/todos/order";
import { cardText, sendText } from "./text";

const U = "11111111-1111-4111-8111-111111111111";
const C = "22222222-2222-4222-8222-222222222222";
const mentions = (key: string) => ({ someone: "someone", privateCard: "private card" })[key] ?? key;
const see = { today: "2027-01-01", zone: "Europe/Madrid", tag: "en-GB", resolved: {}, mentions };
const card = (over: Partial<Parameters<typeof cardText>[0]> = {}) => ({ kind: "note" as const, status: null, title: "Groceries", description: null, due_date: null, due_time: null, time_zone: null, ...over });

describe("sendText", () => {
  test("a note with sub-items: title, description, then items marked by kind", () => {
    expect(sendText({ title: "Groceries", date: null, description: "for Saturday", items: [{ title: "milk", done: true }, { title: "eggs", done: false }, { title: "brands", done: null }] }))
      .toBe("Groceries\n\nfor Saturday\n\n☑ milk\n☐ eggs\nbrands");
  });

  test("a card with only a title is the title alone", () => {
    expect(sendText({ title: "Call the plumber", date: null, description: "  ", items: [] })).toBe("Call the plumber");
  });

  test("right-to-left lines are isolated, left-to-right lines are left as they are", () => {
    expect(sendText({ title: "قائمة", date: null, description: "شراء milk\nbuy", items: [{ title: "حليب", done: null }] }))
      .toBe("⁧قائمة⁩\n\n⁧شراء milk⁩\nbuy\n\n⁧حليب⁩");
  });
});

describe("cardText", () => {
  test("a dated todo has its date and time on the line after the title", () => {
    const text = cardText(card({ kind: "todo", status: "open", due_date: "2027-01-09", due_time: "10:30:00", time_zone: "Europe/Madrid" }), [], see);
    expect(text).toBe(`Groceries\n${formatDueDate("2027-01-09", "en-GB")} · 10:30`);
  });

  test("a time in another zone is shown in the viewer's, with the card's own beside it", () => {
    const text = cardText(card({ due_date: "2027-01-09", due_time: "10:30:00", time_zone: "America/Argentina/Buenos_Aires" }), [], see);
    expect(text.split("\n")[1]).toBe(`${formatDueDate("2027-01-09", "en-GB")} · 14:30 (10:30 Buenos Aires)`);
  });

  test("mentions are named as the screen names them, never by their code", () => {
    const resolved = { [`u:${U}`]: { state: "person" as const, name: "Dana", avatar: null, userId: U } };
    const text = cardText(card({ description: `ask @[u:${U}] about #[c:${C}]` }), [], { ...see, resolved });
    expect(text).toBe("Groceries\n\nask @Dana about #private card");
    expect(text).not.toContain(U);
    expect(text).not.toContain(C);
  });

  test("sub-items: todos marked done or open, notes unmarked", () => {
    const items = [card({ kind: "todo", status: "done", title: "milk" }), card({ kind: "todo", status: "open", title: "eggs" }), card({ title: "brands" })];
    expect(cardText(card(), items, see)).toBe("Groceries\n\n☑ milk\n☐ eggs\nbrands");
  });
});
