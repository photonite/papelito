import type { Translate } from "@/i18n/translate";
import { momentOn, type Dated } from "./order";
import { addDays, describeRepeat, nextOn, parseRepeat, type Repeat } from "./repeat";
import { city, isZone, toInstant, wallTime } from "./zone";

/**
 * A person's reminder on a card, as the `reminders` table holds it. Only the fields of its mode are set:
 * once: `at`; own_rule: `first_date`, `first_time`, `repeat`; each_time: `offset_minutes` on a timed series, or
 * `offset_days` and `time_of_day` on one without a time. `zone` is the zone the person was in when they set it.
 */
export type ReminderMode = "once" | "own_rule" | "each_time";
export type ReminderFields = {
  mode: ReminderMode;
  zone: string;
  at: string | null;
  first_date: string | null;
  first_time: string | null;
  repeat: Repeat | null;
  offset_minutes: number | null;
  offset_days: number | null;
  time_of_day: string | null;
};
export type ReminderCard = Dated & { status?: string | null };

export const REMINDERS_MAX = 10;
export const OFFSET_MINUTES_MAX = 30 * 1440;
export const OFFSET_DAYS_MAX = 30;

/** The next moment a reminder fires and, for each time, the occurrence it is for. */
export type Moment = { at: number; date: string | null };

const hhmm = (t: string) => t.slice(0, 5);
const timed = (card: ReminderCard) => !!card.due_time && !!card.time_zone;
const utcDate = (instant: number) => new Date(instant).toISOString().slice(0, 10);

/**
 * The first moment at or after `now` the reminder fires; "paused" while its todo is done; null when it will never fire
 * again (a once reminder past, a rule that has ended, or each time on a card that no longer fits it), so it can go.
 * Moments before `now` are never returned: a reminder recomputed after a pause or an edit drops what it missed.
 */
export function nextMoment(r: ReminderFields, card: ReminderCard, now: number): Moment | "paused" | null {
  if (card.status === "done") {
    // A once reminder whose moment passes while paused is gone, so it is not kept for the reopening.
    return r.mode === "once" && Date.parse(r.at!) < now ? null : "paused";
  }
  if (r.mode === "once") {
    const at = Date.parse(r.at!);
    return at >= now ? { at, date: null } : null;
  }
  if (r.mode === "own_rule") {
    const rule = r.repeat!, start = r.first_date!, time = hhmm(r.first_time!);
    let d = nextOn(rule, start, addDays(wallTime(now, r.zone).date, -1));
    while (d && toInstant(d, time, r.zone) < now) d = nextOn(rule, start, addDays(d, 1));
    return d ? { at: toInstant(d, time, r.zone), date: null } : null;
  }
  // each_time: follows the card's series, skipping occurrences that are done or skipped.
  if (!card.repeat || !card.due_date) return null;
  const isTimed = timed(card);
  if (isTimed !== (r.offset_minutes !== null)) return null;
  const moment = (d: string) => isTimed
    ? momentOn(card, d)! - r.offset_minutes! * 60_000
    : toInstant(addDays(d, -r.offset_days!), hhmm(r.time_of_day!), r.zone);
  const states = new Set(card.occurrences?.map((o) => o.date));
  // An occurrence at or after now is on or after yesterday in UTC, in any zone.
  let d = nextOn(card.repeat, card.due_date, addDays(utcDate(now), -1));
  for (let i = 0; d && (states.has(d) || moment(d) < now) && i < 5000; i++) d = nextOn(card.repeat, card.due_date, addDays(d, 1));
  return d && !states.has(d) && moment(d) >= now ? { at: moment(d), date: d } : null;
}

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const isTime = (v: unknown): v is string => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const int = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const unset = (...vs: unknown[]) => vs.every((v) => v === undefined || v === null);

/**
 * A reminder as submitted, checked against its card, or why it is refused: the key of a message in "errors". `count` is
 * how many reminders the person already has on the card. The database checks the same rules.
 */
export function parseReminder(raw: Record<string, unknown>, card: ReminderCard, now: number, count = 0): { ok: true; value: ReminderFields } | { ok: false; error: string } {
  const bad = { ok: false as const, error: "reminder" };
  if (count >= REMINDERS_MAX) return { ok: false, error: "reminderLimit" };
  if (!isZone(raw.zone)) return bad;
  const value: ReminderFields = { mode: "once", zone: raw.zone, at: null, first_date: null, first_time: null, repeat: null, offset_minutes: null, offset_days: null, time_of_day: null };
  switch (raw.mode) {
    case "once": {
      const at = typeof raw.at === "string" ? Date.parse(raw.at) : NaN;
      if (Number.isNaN(at)) return bad;
      if (at < now) return { ok: false, error: "reminderPast" };
      value.at = new Date(at).toISOString();
      break;
    }
    case "own_rule": {
      if (!isDate(raw.first_date) || !isTime(raw.first_time)) return bad;
      const rule = parseRepeat(raw.repeat, raw.first_date);
      if (!rule.ok) return rule;
      Object.assign(value, { mode: "own_rule", first_date: raw.first_date, first_time: raw.first_time, repeat: rule.value });
      if (!nextMoment(value, { status: null }, now)) return { ok: false, error: "reminderPast" };
      break;
    }
    case "each_time": {
      if (!card.repeat || !card.due_date) return { ok: false, error: "reminderNeedsRepeat" };
      value.mode = "each_time";
      if (timed(card)) {
        if (!int(raw.offset_minutes, 0, OFFSET_MINUTES_MAX) || !unset(raw.offset_days, raw.time_of_day)) return { ok: false, error: "reminderOffset" };
        value.offset_minutes = raw.offset_minutes;
      } else {
        if (!int(raw.offset_days, 0, OFFSET_DAYS_MAX) || !isTime(raw.time_of_day) || !unset(raw.offset_minutes)) return { ok: false, error: "reminderOffset" };
        value.offset_days = raw.offset_days;
        value.time_of_day = raw.time_of_day;
      }
      break;
    }
    default:
      return bad;
  }
  return { ok: true, value };
}

/** An instant as a date and time in a zone, e.g. "Tue, Dec 30, 09:00". */
export function formatMoment(instant: number, zone: string, tag: string): string {
  return new Intl.DateTimeFormat(tag, { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: zone }).format(instant);
}

/**
 * The reminder in words, e.g. "Every week on Monday, 09:00" or "15 minutes before each time". `t` is the "reminders"
 * messages, `repeatT` the "repeat" ones. A moment set in another zone than the viewer's names that zone's time alongside.
 */
export function describeReminder(r: ReminderFields, t: Translate, repeatT: Translate, tag: string, viewerZone: string): string {
  const away = (instant: number, time: string) => (viewerZone !== r.zone && wallTime(instant, viewerZone).time !== time ? ` (${time} ${city(r.zone)})` : "");
  switch (r.mode) {
    case "once": {
      const at = Date.parse(r.at!);
      return t("once", { when: formatMoment(at, viewerZone, tag) }) + away(at, wallTime(at, r.zone).time);
    }
    case "own_rule":
      return t("ownRule", { rule: describeRepeat(r.repeat!, repeatT, tag), time: hhmm(r.first_time!) });
    case "each_time": {
      if (r.offset_minutes !== null) {
        const m = r.offset_minutes;
        if (m === 0) return t("atItsTimeEach");
        if (m % 1440 === 0) return t("daysBefore", { count: m / 1440 });
        if (m % 60 === 0) return t("hoursBefore", { count: m / 60 });
        return t("minutesBefore", { count: m });
      }
      const time = hhmm(r.time_of_day!);
      return r.offset_days === 0 ? t("onTheDay", { time }) : t("daysBeforeAt", { count: r.offset_days!, time });
    }
  }
}

/** A reminder save the panel shows before the server's list has caught up. */
export type PendingReminder =
  | { kind: "add"; key: string; fields: ReminderFields; saving: boolean }
  | { kind: "change"; id: string; fields: ReminderFields; saving: boolean }
  | { kind: "remove"; id: string };

/** The viewer's reminders as they will be: changes in place, removals gone, new ones last. Each says whether it is still saving. */
export function withPendingReminders<R extends ReminderFields & { id: string }>(saved: R[], pending: PendingReminder[]): (ReminderFields & { id: string; saving?: boolean })[] {
  const removed = new Set(pending.flatMap((p) => (p.kind === "remove" ? [p.id] : [])));
  const changed = new Map(pending.flatMap((p) => (p.kind === "change" ? [[p.id, p] as const] : [])));
  return [
    ...saved.filter((r) => !removed.has(r.id)).map((r) => {
      const change = changed.get(r.id);
      return change ? { ...r, ...change.fields, id: r.id, saving: change.saving } : r;
    }),
    ...pending.flatMap((p) => (p.kind === "add" ? [{ ...p.fields, id: p.key, saving: p.saving }] : [])),
  ];
}
