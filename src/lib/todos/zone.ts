/**
 * A card's time is a local time in a named zone, never an instant, so a repeating 10:00 stays 10:00 when the clocks change.
 * These turn one into an instant and back with Intl only (Temporal is too new in Safari to rely on).
 */

export const deviceZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function isZone(name: unknown): name is string {
  if (typeof name !== "string" || !name) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

const parts = new Map<string, Intl.DateTimeFormat>();
function formatter(zone: string) {
  let f = parts.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    parts.set(zone, f);
  }
  return f;
}

/** The local date (YYYY-MM-DD) and time (HH:MM) of an instant in a zone. */
export function wallTime(instant: number, zone: string): { date: string; time: string } {
  const p = Object.fromEntries(formatter(zone).formatToParts(instant).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** How far the zone's clock is ahead of UTC at an instant, in ms. */
function offset(instant: number, zone: string): number {
  const { date, time } = wallTime(instant, zone);
  return Date.parse(`${date}T${time}:00Z`) - (instant - (instant % 60_000));
}

const HOUR = 3_600_000;

/**
 * The instant a local date and time in a zone stands for. Where the clocks change, it follows Temporal's "compatible"
 * choice: a time that does not exist moves forward by the gap, a time that happens twice is the first of the two.
 */
export function toInstant(date: string, time: string, zone: string): number {
  const guess = Date.parse(`${date}T${time}:00Z`);
  const before = offset(guess - 12 * HOUR, zone), after = offset(guess + 12 * HOUR, zone);
  const early = guess - before, late = guess - after;
  const fits = (t: number) => { const w = wallTime(t, zone); return w.date === date && w.time === time; };
  if (fits(early)) return early; // also the first of two when the time happens twice
  if (fits(late)) return late;
  return early; // in a gap: earlier offset, so the clock reads past the gap
}

/** A zone's name as people say it: the city, without underscores. */
export const city = (zone: string) => (zone.split("/").pop() ?? zone).replaceAll("_", " ");

/** The local day of an instant on the viewer's device. */
export const localDate = (instant: number) => wallTime(instant, deviceZone()).date;
