import type { Translate } from "@/i18n/translate";
import { mentionText, type Resolved } from "@/lib/mentions";
import { isolate } from "@/lib/text-direction";
import { hasStatus, type Kind } from "@/lib/todos/kinds";
import type { Dated } from "@/lib/todos/order";
import { fullDate, shownDate } from "@/lib/todos/shown-date";
import type { Status } from "@/lib/todos/view";

/** A sub-item as the card's screen lists it: `done` is null for a note, which has no status. */
export type SendItem = { title: string; done: boolean | null };

/**
 * A card as plain text to send to another app: title, date, description, then its sub-items, each on its own line, empty parts
 * left out. `date` and `description` come as the screen shows them, mentions already named. Each line people wrote is isolated,
 * so right-to-left text keeps its order beside left-to-right text in the app that receives it.
 */
export function sendText({ title, date, description, items }: { title: string; date: string | null; description: string | null; items: SendItem[] }): string {
  const own = (text: string) => text.split(/\r\n|\r|\n/).map(isolate);
  const item = (i: SendItem) => `${i.done === null ? "" : i.done ? "☑ " : "☐ "}${isolate(i.title)}`;
  return [
    ...own(title),
    ...(date ? [date] : []),
    ...(description?.trim() ? ["", ...own(description.trim())] : []),
    ...(items.length ? ["", ...items.map(item)] : []),
  ].join("\n");
}

type Card = Dated & { kind: Kind; status: Status | null; title: string; description: string | null };

/** The text of a card the way its screen shows it to this person: its date in their day, zone and language, mentions by name. */
export function cardText(card: Card, subItems: Card[], see: { today: string; zone: string | null; tag: string; resolved: Resolved; mentions: Translate }): string {
  const seen = shownDate(card, see.today, see.zone);
  return sendText({
    title: card.title,
    date: seen && fullDate(seen, see.tag),
    description: card.description && mentionText(card.description, see.resolved, see.mentions),
    items: subItems.map((s) => ({ title: s.title, done: hasStatus(s.kind) ? s.status === "done" : null })),
  });
}
