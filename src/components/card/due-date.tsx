"use client";

import { useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { intlTag } from "@/i18n/translate";
import { hasDeadline, type Kind } from "@/lib/todos/kinds";
import { currentDate, formatDueDate, isOverdue, momentOn, serverToday, type Dated } from "@/lib/todos/order";
import { describeRepeat } from "@/lib/todos/repeat";
import type { Status } from "@/lib/todos/view";
import { city, deviceZone, wallTime } from "@/lib/todos/zone";
import { Icon } from "@/components/ui/icon";

const subscribe = () => () => {};

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const browserZone = () => deviceZone();

export type DueCard = Dated & { kind?: Kind; status: Status | null };

/**
 * A card's date on the board: its own, or a series' current occurrence, with its time in the viewer's zone and the card's
 * own time alongside when they differ. Only the browser knows the viewer's day and zone, so the server renders the card's own.
 */
export function DueDate({ card, compact = false, iconOnly = false }: { card: DueCard; /** Only the date is shown; the words are still read out. */ compact?: boolean; /** Only the icon is shown (for a small card); the rest is in the tooltip and read out. */ iconOnly?: boolean }) {
  const t = useTranslations("due");
  const repeatT = useTranslations("repeat");
  const tag = intlTag(useLocale());
  const words = compact ? "sr-only" : undefined;
  const today = useSyncExternalStore(subscribe, localToday, () => null);
  const zone = useSyncExternalStore(subscribe, browserZone, () => null);
  const date = currentDate(card, today ?? serverToday());
  const rule = card.repeat ? describeRepeat(card.repeat, repeatT, tag) : null;
  const repeats = rule && <span data-testid="repeats" className="me-0.5" data-tooltip={iconOnly ? undefined : t("repeats", { rule })}><Icon e="🔁" /><span className="sr-only">{t("repeats", { rule })}</span></span>;
  if (!date) return rule ? <span data-testid="ended" data-tooltip={iconOnly ? t("ended") : undefined}>{repeats}{" "}<span className={iconOnly ? "sr-only" : undefined}>{t("ended")}</span></span> : null;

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
  const deadline = !card.kind || hasDeadline(card.kind);
  const late = !!today && deadline && isOverdue(date, today, card.status, at);
  // On a card on the board the date is short, in numbers (the year only when it is not this one), and the full date and
  // the card's own time are in the tooltip. Only the browser knows this year, so the server renders the full date.
  const shown = compact && today
    ? new Intl.DateTimeFormat(tag, { day: "numeric", month: "numeric", ...(day.slice(0, 4) !== today.slice(0, 4) && { year: "2-digit" }), timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`))
    : formatDueDate(day, tag);
  const full = `${formatDueDate(day, tag)}${time ? ` · ${time}` : ""}${own ? ` (${own})` : ""}`;
  const text = <span className={iconOnly ? "sr-only" : undefined} data-tooltip={compact && !iconOnly ? full : undefined}>{/* Isolated, so a numeric date keeps its order inside a line of the other direction. */}<bdi>{shown}</bdi>{time && <>{compact ? " " : " · "}{time}</>}{own && <span className={compact ? "sr-only" : "opacity-70"}> ({own})</span>}</span>;
  if (late)
    return <span data-testid="overdue" className="font-medium text-danger" data-tooltip={iconOnly ? full : undefined}>{repeats}<Icon e={compact ? "⚠️" : "📅"} />{" "}<span><span className={words}>{t("overdue")}</span>{text}</span></span>;
  // On the board 🔁 already marks a date, so 📅 is left out to save room.
  return <span data-tooltip={iconOnly ? (rule ? `${full} · ${t("repeats", { rule })}` : full) : undefined}>{repeats}{!(compact && repeats) && <Icon e="📅" />}{" "}<span>{deadline && <span className={words}>{t("due")}</span>}{text}</span></span>;
}
