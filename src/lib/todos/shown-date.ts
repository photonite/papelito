import { currentDate, formatDueDate, momentOn, type Dated } from "./order";
import { city, wallTime } from "./zone";

/** The date a card shows to someone on `today` in `zone`: a series' current occurrence, its time in that zone, and the card's own time when they differ. */
export function shownDate(card: Dated, today: string, zone: string | null) {
  const date = currentDate(card, today);
  if (!date) return null;
  const at = momentOn(card, date);
  let day = date, time = card.due_time?.slice(0, 5) ?? null, own: string | null = null;
  if (at !== null && zone && card.time_zone && zone !== card.time_zone) {
    const seen = wallTime(at, zone);
    if (seen.date !== date || seen.time !== time) {
      own = `${time} ${city(card.time_zone)}`;
      day = seen.date;
      time = seen.time;
    }
  }
  return { date, at, day, time, own };
}

/** The date in full words, as its tooltip on the board and the card's screen read it. */
export const fullDate = (s: NonNullable<ReturnType<typeof shownDate>>, tag: string) =>
  `${formatDueDate(s.day, tag)}${s.time ? ` · ${s.time}` : ""}${s.own ? ` (${s.own})` : ""}`;
