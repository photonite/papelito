import type { Translate } from "@/i18n/translate";

/**
 * A card's repeat rule. The series starts on the card's own date, which is not stored in the rule. Weekdays are ISO: 1 is
 * Monday. The database checks the same shapes (private.valid_repeat) and the same days (private.falls_on); both read
 * repeat.fixture.json in their tests, so the two stay in step.
 */
export type Freq = "day" | "week" | "month" | "year";
export type Repeat = { freq: Freq; every: number; weekdays?: number[]; until?: string; count?: number };
export type OccurrenceState = "done" | "skipped";

export const EVERY_MAX = 99;
export const COUNT_MAX = 999;
const FREQS: readonly Freq[] = ["day", "week", "month", "year"];

// validation.ts uses this module, so the date check is its own here.
const isCalendarDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !v.startsWith("0000") && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

const int = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** The rule, or why it is refused: the key of a message in "errors". */
export function parseRepeat(raw: unknown, start: string | null): { ok: true; value: Repeat } | { ok: false; error: string } {
  const bad = { ok: false as const, error: "repeat" };
  if (!start) return { ok: false, error: "repeatNeedsDate" };
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return bad;
  const r = raw as Record<string, unknown>;
  const known = new Set(["freq", "every", "weekdays", "until", "count"]);
  if (Object.keys(r).some((k) => !known.has(k))) return bad;
  if (!FREQS.includes(r.freq as Freq) || !int(r.every, 1, EVERY_MAX)) return bad;
  const value: Repeat = { freq: r.freq as Freq, every: r.every as number };
  if (value.freq === "week") {
    const days = r.weekdays;
    if (!Array.isArray(days) || days.length === 0 || !days.every((d) => int(d, 1, 7))) return bad;
    value.weekdays = [...new Set(days as number[])].sort((a, b) => a - b);
  } else if (r.weekdays !== undefined) return bad;
  if (r.until !== undefined && r.count !== undefined) return bad;
  if (r.until !== undefined) {
    if (typeof r.until !== "string" || !isCalendarDate(r.until)) return bad;
    if (r.until < start) return { ok: false, error: "repeatEndsBeforeStart" };
    value.until = r.until;
  }
  if (r.count !== undefined) {
    if (!int(r.count, 1, COUNT_MAX)) return bad;
    value.count = r.count;
  }
  return { ok: true, value };
}

// Calendar days as whole days since 1970-01-01, so arithmetic never meets a timezone.
const DAY = 86_400_000;
export const toDay = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY;
export const fromDay = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => fromDay(toDay(iso) + n);
/** ISO weekday, 1 is Monday. */
export const weekday = (iso: string) => ((new Date(toDay(iso) * DAY).getUTCDay() + 6) % 7) + 1;
const monday = (iso: string) => toDay(iso) - weekday(iso) + 1;
const daysIn = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
const ymd = (iso: string) => [+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)] as const;
/** The start's day of the month in the month `months` after it, or that month's last day when it is shorter. */
function monthsAfter(start: string, months: number): string {
  const [y, m, d] = ymd(start);
  const total = y * 12 + m + months;
  const ty = Math.floor(total / 12), tm = total % 12;
  return fromDay(Date.UTC(ty, tm, Math.min(d, daysIn(ty, tm))) / DAY);
}
const monthDiff = (a: string, b: string) => { const [ya, ma] = ymd(a), [yb, mb] = ymd(b); return (yb - ya) * 12 + (mb - ma); };
const step = (rule: Repeat) => (rule.freq === "year" ? 12 : 1) * rule.every;

/** Weekdays of the rule after the start's own weekday, in its first week. */
const firstWeek = (rule: Repeat, start: string) => rule.weekdays!.filter((w) => w > weekday(start));

/** How many occurrences come before `date`, which the rule falls on (ignoring its end). The start is index 0. */
function indexOf(rule: Repeat, start: string, date: string): number {
  if (date === start) return 0;
  switch (rule.freq) {
    case "day": return (toDay(date) - toDay(start)) / rule.every;
    case "month": case "year": return monthDiff(start, date) / step(rule);
    case "week": {
      const k = (monday(date) - monday(start)) / 7 / rule.every;
      const dw = weekday(date), sw = weekday(start), days = rule.weekdays!;
      if (k === 0) return 1 + days.filter((w) => w > sw && w < dw).length;
      return 1 + firstWeek(rule, start).length + (k - 1) * days.length + days.filter((w) => w < dw).length;
    }
  }
}

/** Whether the rule, ignoring its end, lands on `date`. */
function lands(rule: Repeat, start: string, date: string): boolean {
  if (date < start) return false;
  if (date === start) return true;
  switch (rule.freq) {
    case "day": return (toDay(date) - toDay(start)) % rule.every === 0;
    case "week": {
      const weeks = (monday(date) - monday(start)) / 7;
      return weeks % rule.every === 0 && rule.weekdays!.includes(weekday(date));
    }
    case "month": case "year": {
      const md = monthDiff(start, date);
      return md % step(rule) === 0 && monthsAfter(start, md) === date;
    }
  }
}

/** Whether the series falls on `date`, its end included. */
export function fallsOn(rule: Repeat, start: string, date: string): boolean {
  if (!lands(rule, start, date)) return false;
  if (rule.until && date > rule.until) return false;
  if (rule.count && indexOf(rule, start, date) >= rule.count) return false;
  return true;
}

/** The last occurrence of a series that ends, or null when it goes on forever. */
export function lastOn(rule: Repeat, start: string): string | null {
  if (rule.until) return prevLanding(rule, start, rule.until);
  if (!rule.count) return null;
  const r = rule.count - 1;
  if (r === 0) return start;
  switch (rule.freq) {
    case "day": return addDays(start, r * rule.every);
    case "month": case "year": return monthsAfter(start, r * step(rule));
    case "week": {
      const first = firstWeek(rule, start), days = rule.weekdays!;
      if (r <= first.length) return addDays(start, first[r - 1] - weekday(start));
      const rest = r - first.length, q = Math.ceil(rest / days.length), within = rest - (q - 1) * days.length;
      return fromDay(monday(start) + q * rule.every * 7 + days[within - 1] - 1);
    }
  }
}

/** The latest day on or before `date` the rule lands on, ignoring its end. */
function prevLanding(rule: Repeat, start: string, date: string): string | null {
  if (date < start) return null;
  switch (rule.freq) {
    case "day": return addDays(start, Math.floor((toDay(date) - toDay(start)) / rule.every) * rule.every);
    case "week": {
      for (let d = date; d >= start; d = addDays(d, -1)) if (lands(rule, start, d)) return d;
      return null;
    }
    case "month": case "year": {
      let k = Math.floor(monthDiff(start, date) / step(rule));
      while (k > 0 && monthsAfter(start, k * step(rule)) > date) k--;
      return monthsAfter(start, k * step(rule));
    }
  }
}

/** The latest occurrence on or before `date`, or null. */
export function prevOn(rule: Repeat, start: string, date: string): string | null {
  const last = lastOn(rule, start);
  return prevLanding(rule, start, last && last < date ? last : date);
}

/** The first occurrence on or after `date`, or null. */
export function nextOn(rule: Repeat, start: string, date: string): string | null {
  let found: string | null;
  if (date <= start) found = start;
  else switch (rule.freq) {
    case "day": found = addDays(start, Math.ceil((toDay(date) - toDay(start)) / rule.every) * rule.every); break;
    case "week": {
      found = null;
      // A matching day is at most one cycle of weeks away.
      for (let i = 0; i < 7 * rule.every + 7 && !found; i++) { const d = addDays(date, i); if (lands(rule, start, d)) found = d; }
      break;
    }
    case "month": case "year": {
      let k = Math.ceil(monthDiff(start, date) / step(rule));
      while (monthsAfter(start, k * step(rule)) < date) k++;
      found = monthsAfter(start, k * step(rule));
    }
  }
  const last = lastOn(rule, start);
  return found && (!last || found <= last) ? found : null;
}

/** The occurrences from `from` to `to`, both included, in order. */
export function occurrences(rule: Repeat, start: string, from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = nextOn(rule, start, from); d && d <= to; d = nextOn(rule, start, addDays(d, 1))) out.push(d);
  return out;
}

/**
 * The occurrence a series is on for a viewer whose day is `today`: the latest one on or before today if it is neither done
 * nor skipped, otherwise the next one after today that is neither (a date ahead can be ticked early). Null when the series has ended.
 * shortcut: compares the viewer's day with the card's local dates, so a timed occurrence near midnight in a far zone can
 * be a day early or late; upgrade when the calendar view places timed occurrences by their instant.
 */
export function currentOn(rule: Repeat, start: string, states: ReadonlyMap<string, OccurrenceState>, today: string): string | null {
  const latest = prevOn(rule, start, today);
  if (latest && !states.has(latest)) return latest;
  let next = nextOn(rule, start, addDays(today, 1));
  while (next && states.has(next)) next = nextOn(rule, start, addDays(next, 1));
  return next;
}

/** The rule in words, e.g. "Every 2 weeks on Monday and Thursday, 5 times". `t` is the "repeat" messages. */
export function describeRepeat(rule: Repeat, t: Translate, tag: string): string {
  const days = rule.weekdays?.map((w) =>
    new Intl.DateTimeFormat(tag, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, w))), // 2024-01-01 is a Monday
  );
  const list = days ? new Intl.ListFormat(tag, { type: "conjunction" }).format(days) : "";
  const every = t(rule.freq, { every: rule.every, days: list });
  if (rule.until) {
    const until = new Intl.DateTimeFormat(tag, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${rule.until}T00:00:00Z`));
    return t("until", { rule: every, date: until });
  }
  return rule.count ? t("times", { rule: every, count: rule.count }) : every;
}
