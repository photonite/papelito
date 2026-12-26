/**
 * The kinds of card and what each can do. A todo is something to finish; a note is something to keep. Every part of the app that
 * cares whether a card has a status, a date, a deadline (called due, can be overdue) or people assigned asks here instead of
 * testing for "todo". Both kinds can have a date, a time and a repeat rule. The database
 * spells the same rules for these two kinds (the `kind` check and the triggers), so a new kind is added in both places.
 * Any kind can hold cards of any kind, so what a card may hold is not part of the table.
 */
export const KINDS = {
  todo: { status: true, date: true, deadline: true, assign: true },
  note: { status: false, date: true, deadline: false, assign: false },
} as const;

export type Kind = keyof typeof KINDS;
export const KIND_LIST = Object.keys(KINDS) as Kind[];
export const isKind = (value: unknown): value is Kind => typeof value === "string" && Object.hasOwn(KINDS, value);

export const hasStatus = (kind: Kind) => KINDS[kind].status;
export const hasDate = (kind: Kind) => KINDS[kind].date;
/** Whether a card's date is a deadline: called due, and overdue once past. */
export const hasDeadline = (kind: Kind) => KINDS[kind].deadline;
export const canAssign = (kind: Kind) => KINDS[kind].assign;
