import { currentOn, type OccurrenceState, type Repeat } from "./repeat";
import { toInstant } from "./zone";

export const SORTS = ["newest", "oldest", "due", "title", "custom"] as const;
export type Sort = (typeof SORTS)[number];
export const isSort = (value: unknown): value is Sort => (SORTS as readonly unknown[]).includes(value);

/** What a card's date is made of. */
export type Dated = {
  due_date?: string | null;
  due_time?: string | null;
  time_zone?: string | null;
  repeat?: Repeat | null;
  occurrences?: { date: string; state: OccurrenceState }[];
};

type Sortable = Dated & { id: string; created_at: string; pinned: boolean; title?: string };

/**
 * The date a card is on for a viewer whose day is `today`: its own date, or for a series its current occurrence. Null when
 * it has no date, or is a series that has ended.
 */
export function currentDate(card: Dated, today: string): string | null {
  if (!card.due_date) return null;
  if (!card.repeat) return card.due_date;
  return currentOn(card.repeat, card.due_date, new Map(card.occurrences?.map((o) => [o.date, o.state])), today);
}

/** The instant of a card's time on `date`, or null when it has no time. */
export function momentOn(card: Dated, date: string): number | null {
  return card.due_time && card.time_zone ? toInstant(date, card.due_time.slice(0, 5), card.time_zone) : null;
}

/**
 * Today as the server sees it.
 * shortcut: the server does not know the viewer's zone, so it sorts series by the UTC day; the board can be a day off
 * near midnight for a far zone. Upgrade by sending the viewer's day with the request when that matters.
 */
export const serverToday = () => new Date().toISOString().slice(0, 10);

const newest = (a: Sortable, b: Sortable) => Date.parse(b.created_at) - Date.parse(a.created_at);

/**
 * The board's order. Pinned notes are first in every sort. In a custom order a note that is not arranged yet comes before
 * the arranged ones on its side of the line, newest first.
 */
export function orderTodos<T extends Sortable>(todos: T[], sort: Sort = "newest", positions: ReadonlyMap<string, number> = new Map(), today = serverToday()): T[] {
  // A calendar day sorts as text; no date (or an ended series) is last. On one day, a card with a time comes first, earliest first.
  const keys = new Map<string, string>();
  const key = (t: T) => {
    let k = keys.get(t.id);
    if (k === undefined) {
      const date = currentDate(t, today);
      const at = date ? momentOn(t, date) : null;
      k = `${date ?? "9999-99-99"}|${at === null ? "~" : String(at).padStart(16, "0")}`;
      keys.set(t.id, k);
    }
    return k;
  };
  const within: Record<Sort, (a: T, b: T) => number> = {
    newest,
    oldest: (a, b) => -newest(a, b),
    due: (a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0) || newest(a, b),
    title: (a, b) => (a.title ?? "").localeCompare(b.title ?? "", undefined, { sensitivity: "base" }) || newest(a, b),
    custom: (a, b) => (positions.get(a.id) ?? -Infinity) - (positions.get(b.id) ?? -Infinity) || newest(a, b),
  };
  return [...todos].sort((a, b) => Number(b.pinned) - Number(a.pinned) || within[sort](a, b));
}

/**
 * The ids in the order they are after one is dragged, to the place before `before` (or last). The pinned line holds:
 * pinned notes stay first, so a note dropped on the wrong side of it ends at the nearest place on its own side.
 */
export function moveNote(ids: string[], pinned: ReadonlySet<string>, id: string, before: string | null): string[] {
  const rest = ids.filter((x) => x !== id);
  const at = before === null ? -1 : rest.indexOf(before);
  const moved = at < 0 ? [...rest, id] : [...rest.slice(0, at), id, ...rest.slice(at)];
  return [...moved.filter((x) => pinned.has(x)), ...moved.filter((x) => !pinned.has(x))];
}

export function formatDueDate(value: string, tag = "en-US"): string {
  // A due date is a calendar day: format in UTC so it never shifts with the timezone.
  return new Intl.DateTimeFormat(tag, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

/** Splits an ordered list into what is left to do and what is done, keeping the order in each. */
export function splitDone<T extends { status: string | null }>(todos: T[]) {
  return { active: todos.filter((t) => t.status !== "done"), done: todos.filter((t) => t.status === "done") };
}

/**
 * Both dates are calendar days as YYYY-MM-DD, `today` in the viewer's timezone. A timed date is overdue once its moment
 * (`at`) has passed. For a series, pass its current occurrence. Only a card whose date is a deadline can be overdue
 * (kinds.ts hasDeadline); callers check that.
 */
export function isOverdue(dueDate: string, today: string, status: string | null, at: number | null = null, now = Date.now()): boolean {
  if (status === "done") return false;
  return at === null ? dueDate < today : at < now;
}
