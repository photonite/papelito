import type { Translate } from "@/i18n/translate";
import { isColor, isPaper, type Color, type Paper } from "./notes";
import { parseRepeat, type Repeat } from "./repeat";
import { isZone } from "./zone";
import { MENTION_MAX, MENTION_PATTERN, mentionsIn } from "@/lib/mentions";

export type TodoFields = {
  color?: Color;
  paper?: Paper;
  title: string;
  description: string | null;
  due_date: string | null;
  /** Only when the form carried them: a save without them leaves the card's time, zone and rule as they are. */
  due_time?: string | null;
  time_zone?: string | null;
  repeat?: Repeat | null;
};

export type ValidationResult =
  | { ok: true; value: TodoFields }
  | { ok: false; error: string };

export const TITLE_MAX = 200;
export const DESCRIPTION_MAX = 2000;

// Count code points, as Postgres char_length does, rather than UTF-16 units.
const length = (s: string) => [...s].length;

export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateTodo(input: {
  title: string;
  description: string;
  dueDate: string;
  /** HH:MM, a local time in `timeZone`. Absent leaves the time and zone as they are. */
  dueTime?: string;
  timeZone?: string;
  /** The rule as JSON, or empty for none. Absent leaves it as it is. */
  repeat?: string;
  /** Absent leaves it to the database: a random color, plain paper, or unchanged. */
  color?: string;
  paper?: string;
}, t: Translate): ValidationResult {
  const title = input.title.trim();
  if (!title) return { ok: false, error: t("titleRequired") };
  if (length(title) > TITLE_MAX)
    return { ok: false, error: t("titleMax", { max: TITLE_MAX }) };

  // Browsers submit textarea line breaks as CRLF.
  const description = input.description.replace(/\r\n/g, "\n");
  // A mention counts as one character.
  if (length(description.replace(MENTION_PATTERN, "x")) > DESCRIPTION_MAX)
    return { ok: false, error: t("descriptionMax", { max: DESCRIPTION_MAX }) };
  if (mentionsIn(description).length > MENTION_MAX) return { ok: false, error: t("tooManyMentions", { max: MENTION_MAX }) };

  if (input.dueDate && !isCalendarDate(input.dueDate))
    return { ok: false, error: t("dueDate") };
  const time = input.dueTime ?? "";
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { ok: false, error: t("dueTime") };
  if (time && !input.dueDate) return { ok: false, error: t("timeNeedsDate") };
  if (time && !isZone(input.timeZone)) return { ok: false, error: t("timeZone") };
  let repeat: Repeat | null = null;
  if (input.repeat) {
    let raw: unknown;
    try { raw = JSON.parse(input.repeat); } catch { return { ok: false, error: t("repeat") }; }
    const rule = parseRepeat(raw, input.dueDate || null);
    if (!rule.ok) return { ok: false, error: t(rule.error) };
    repeat = rule.value;
  }

  const { color, paper } = input;
  if (color !== undefined && !isColor(color)) return { ok: false, error: t("pickColor") };
  if (paper !== undefined && !isPaper(paper)) return { ok: false, error: t("pickPaper") };

  return {
    ok: true,
    value: {
      title,
      description: description.trim() ? description : null,
      due_date: input.dueDate || null,
      ...(input.dueTime !== undefined && { due_time: time || null, time_zone: time ? input.timeZone! : null }),
      ...(input.repeat !== undefined && { repeat }),
      ...(color !== undefined && { color }),
      ...(paper !== undefined && { paper }),
    },
  };
}
