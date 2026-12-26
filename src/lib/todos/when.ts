import type { Repeat } from "./repeat";

/** A card's date as the date field edits it: a day, an optional time in a zone, and an optional rule. Empty strings are none. */
export type When = { date: string; time: string; zone: string; repeat: Repeat | null };

export const whenOf = (t: { due_date: string | null; due_time?: string | null; time_zone?: string | null; repeat?: Repeat | null }): When =>
  ({ date: t.due_date ?? "", time: t.due_time?.slice(0, 5) ?? "", zone: t.time_zone ?? "", repeat: t.repeat ?? null });

/** The form fields a date travels in. Clearing the day clears the time and the rule with it. */
export const whenFields = (w: When) => w.date
  ? { dueDate: w.date, dueTime: w.time, timeZone: w.time ? w.zone : "", repeat: w.repeat ? JSON.stringify(w.repeat) : "" }
  : { dueDate: "", dueTime: "", timeZone: "", repeat: "" };
