"use client";

import { quiet, smallIconButton } from "@/components/ui/buttons";

// Dates read in the plain face, not the handwriting.
const chip = `${quiet} !min-h-8 max-sm:!min-h-11 !font-sans`;
const tool = `${smallIconButton} max-sm:!size-11 max-sm:before:!inset-1.5 !text-lg`;
const arrow = `${tool} rtl:rotate-180`;
const field = "h-8 rounded-lg border border-foreground/25 bg-transparent px-2 max-sm:h-10";
/** A toggle that is on: filled, so it reads as chosen without its tooltip. */
const on = "before:!bg-foreground/15";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { dayTag } from "@/lib/todos/activity";
import { hasDeadline, type Kind } from "@/lib/todos/kinds";
import { isOverdue } from "@/lib/todos/order";
import { describeRepeat, weekday, type Freq, type Repeat } from "@/lib/todos/repeat";
import type { Status } from "@/lib/todos/view";
import type { When } from "@/lib/todos/when";
import { city, deviceZone, toInstant, wallTime } from "@/lib/todos/zone";
import { intlTag } from "@/i18n/translate";
import { Icon } from "@/components/ui/icon";
import { Picker } from "@/components/ui/picker";

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d;
};
const FREQS: Freq[] = ["day", "week", "month", "year"];
const same = (a: When, b: When) => a.date === b.date && a.time === b.time && a.zone === b.zone && JSON.stringify(a.repeat) === JSON.stringify(b.repeat);
const zones = () => { try { return Intl.supportedValuesOf("timeZone"); } catch { return []; } };
export const EMPTY_WHEN: When = { date: "", time: "", zone: "", repeat: null };

/**
 * A moment that must be ahead (a reminder's): a day always has a time, 09:00 unless one was set, and today's time is
 * moved to the next hour once it has passed.
 */
// shortcut: "now" is the device's, so a moment set in another zone is only checked on the server; fine while reminders default to the device zone.
export function aheadOf(v: When, now: Date, zone: string): When {
  if (!v.date) return v;
  const next = { ...v, date: v.date < iso(now) ? iso(now) : v.date, time: v.time || "09:00", zone: v.zone || zone };
  const clock = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  if (next.date === iso(now) && next.time <= clock) next.time = now.getHours() < 23 ? `${pad(now.getHours() + 1)}:00` : "23:59";
  return next;
}

/**
 * A card's date written on the note: pick a day from a small calendar or one of the usual answers, and, once there is a
 * day, a time in a zone and a repeat rule. Changes are given to `onChange` when the popup closes, all at once.
 */
// Saving on close can put a new field in place of the one that was open (its card changed), and the focus would be lost
// with the old button; the field named here takes it back if it appears within a few seconds.
let refocus: { name: string; until: number } | null = null;
const returnFocusTo = (name: string) => { refocus = { name, until: Date.now() + 3000 }; };

export function DateField({ name, initial, kind, status, onChange, label, placeholder, ahead = false }: {
  name: string;
  /** A moment still to come, as a reminder's: no past day, and always a time. */
  ahead?: boolean;
  /** What the button is called and says while empty, when it is not the card's own date (a reminder's moment). */
  label?: string;
  placeholder?: string;
  initial: When;
  kind?: Kind;
  /** Given for a card that can be late: an unfinished one past its date is marked, in words too. A series is not marked here. */
  status?: Status | null;
  onChange?: (value: When) => void;
}) {
  const t = useTranslations("date");
  const due = useTranslations("due");
  const repeatT = useTranslations("repeat");
  const locale = useLocale();
  const tag = dayTag(locale);
  const plain = intlTag(locale);
  const [value, setValue] = useState(initial);
  // The value as last changed, ahead of the render, so closing the popup right after a pick saves the pick.
  const latest = useRef(initial);
  const committed = useRef(initial);
  const [open, setOpen] = useState(false);
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (refocus?.name !== name || Date.now() > refocus.until) return;
    refocus = null;
    button.current?.focus();
  }, [name]);

  // Under the button when there's room, above it when there isn't, and always on screen.
  function place() {
    const at = button.current?.getBoundingClientRect();
    const el = popup.current;
    if (!at || !el) return;
    const below = at.bottom + 6;
    const top = below + el.offsetHeight <= window.innerHeight - 8 ? below : at.top - el.offsetHeight - 6;
    el.style.top = `${Math.max(8, top)}px`;
    el.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - el.offsetWidth - 8))}px`;
  }
  const [month, setMonth] = useState(() => (initial.date ? parse(initial.date) : new Date()));

  function commit(next: When) {
    if (same(next, committed.current)) return;
    committed.current = next;
    onChange?.(next);
  }
  function change(next: Partial<When>) {
    const v = latest.current;
    let merged = { ...v, ...next };
    // No day, no time and no rule; a weekly rule follows the day when it was only that day's weekday.
    if (!merged.date) merged = { ...EMPTY_WHEN };
    else {
      if (next.date && v.repeat?.freq === "week" && v.date && v.repeat.weekdays?.length === 1 && v.repeat.weekdays[0] === weekday(v.date))
        merged.repeat = { ...v.repeat, weekdays: [weekday(next.date)] };
      if (merged.repeat?.until && merged.repeat.until < merged.date) merged.repeat = { ...merged.repeat, until: merged.date };
      if (ahead) merged = aheadOf(merged, new Date(), deviceZone());
    }
    latest.current = merged;
    setValue(merged);
  }
  // A picked day keeps the popup open, so a time or a rule can follow; ✅, Escape or a click outside closes it.
  function pick(date: string) {
    change({ date });
    if (date) setMonth(parse(date));
  }
  // A time or a rule needs a day: with none picked yet, it starts today.
  const withDay = () => { if (!latest.current.date) change({ date: iso(new Date()) }); };
  const setRule = (rule: Partial<Repeat> | null) => {
    withDay();
    const v = latest.current;
    change({ repeat: rule ? ({ ...(v.repeat ?? { freq: "week", every: 1, weekdays: [weekday(v.date)] }), ...rule } as Repeat) : null });
  };
  const shift = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));

  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const blanks = (first.getDay() + 6) % 7; // weeks start on Monday
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const today = iso(new Date());
  // Only the browser knows the viewer's day, so the server renders it as not late.
  const viewerDay = useSyncExternalStore(() => () => {}, () => iso(new Date()), () => null);
  const at = value.date && value.time && value.zone ? toInstant(value.date, value.time, value.zone) : null;
  const late = !!value.date && !!viewerDay && status !== undefined && !value.repeat && (!kind || hasDeadline(kind)) && isOverdue(value.date, viewerDay, status, at);
  // The viewer's own time, with the card's alongside, when the card's time is in another zone.
  const viewerZone = useSyncExternalStore(() => () => {}, deviceZone, () => null);
  const seen = at !== null && viewerZone && viewerZone !== value.zone ? wallTime(at, viewerZone) : null;
  const shifted = seen && (seen.date !== value.date || seen.time !== value.time) ? seen : null;
  const rule = value.repeat;
  const ruleText = rule ? describeRepeat(rule, repeatT, plain) : "";
  const weekdayName = (w: number, style: "long" | "narrow") => new Intl.DateTimeFormat(plain, { weekday: style, timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, w)));
  const end = rule?.until ? "until" : rule?.count ? "count" : "never";
  // A note's date is only a date: nothing is due on it.
  const plainDate = !!kind && !hasDeadline(kind);

  return (
    <div>
      <input type="hidden" name={name} value={value.date} />
      <input type="hidden" name="dueTime" value={value.date ? value.time : ""} />
      <input type="hidden" name="timeZone" value={value.date && value.time ? value.zone : ""} />
      <input type="hidden" name="repeat" value={value.date && rule ? JSON.stringify(rule) : ""} />
      <button ref={button} type="button" popoverTarget={id} aria-expanded={open} aria-label={label ?? t(plainDate ? "dateLabel" : "label")} className={`${chip} -ms-3 gap-2 text-start ${late ? "text-danger" : ""}`}>
        <Icon e={late ? "⚠️" : "📅"} />
        <span data-testid={late ? "overdue" : undefined} className={`${value.date ? "text-base" : "text-sm opacity-60"} ${late ? "font-medium" : ""}`}>
          {late && due("overdue")}
          {value.date ? parse(shifted?.date ?? value.date).toLocaleDateString(tag, { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : placeholder ?? t(plainDate ? "addDate" : "add")}
          {value.date && value.time && <> · {shifted?.time ?? value.time}</>}
          {shifted && <span className="opacity-70"> ({value.time} {city(value.zone)})</span>}
        </span>
        {rule && <span data-testid="repeats" data-tooltip={ruleText}><Icon e="🔁" /><span className="sr-only">{ruleText}</span></span>}
      </button>
      <Picker
        ref={popup}
        id={id}
        data-testid="calendar"
        onToggle={(e) => {
          setOpen(e.newState === "open");
          if (e.newState === "open") place();
          else {
            const at = document.activeElement;
            const returning = at === button.current || at === document.body || !!popup.current?.contains(at);
            if (returning) returnFocusTo(name);
            commit(latest.current);
            // Unless a new field takes its place, this one keeps it.
            if (returning) window.setTimeout(() => button.current?.focus());
          }
        }}
        className="fixed inset-auto m-0 w-68 max-w-[calc(100vw-16px)] rounded-xl border border-foreground/20 bg-[var(--note,var(--surface))] p-2.5 text-inherit shadow-[3px_6px_16px_rgb(0_0_0/0.25)] max-sm:!top-auto max-sm:!bottom-0 max-sm:!start-0 max-sm:!w-full max-sm:!max-w-none max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:px-3 max-sm:pt-3 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))] max-sm:backdrop:bg-black/35"
      >
          <div className="flex items-center justify-between">
            <button type="button" className={arrow} disabled={ahead && iso(first) <= today} aria-label={t("prev")} data-tooltip={t("prev")} onClick={() => shift(-1)}>‹</button>
            <p className="font-medium" aria-live="polite">{month.toLocaleDateString(tag, { month: "long", year: "numeric" })}</p>
            <button type="button" className={arrow} aria-label={t("next")} data-tooltip={t("next")} onClick={() => shift(1)}>›</button>
          </div>
          <div className="grid grid-cols-7 justify-items-center text-sm">
            {Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(plain, { weekday: "narrow" }).format(new Date(2024, 0, 1 + i))).map((d, i) => (
              <span key={i} aria-hidden className="text-xs opacity-50">{d}</span>
            ))}
            {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
            {Array.from({ length: days }, (_, i) => {
              const date = new Date(month.getFullYear(), month.getMonth(), i + 1);
              const key = iso(date);
              return (
                <button
                  key={key}
                  type="button"
                  aria-label={date.toLocaleDateString(tag, { day: "numeric", month: "long", year: "numeric" })}
                  aria-pressed={key === value.date}
                  disabled={ahead && key < today}
                  onClick={() => pick(key)}
                  className={`flex size-8 max-sm:size-10 items-center justify-center rounded-[50%_45%_55%_48%] ${key === value.date ? "bg-foreground/85 text-[var(--note)]" : "hover:bg-foreground/10 disabled:opacity-30 disabled:hover:bg-transparent"} ${key === today && key !== value.date ? "border border-current/50" : ""}`}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-center border-t border-foreground/15 pt-1.5">
            <button type="button" className={chip} onClick={() => pick(today)}>{t("today")}</button>
            <button type="button" className={chip} onClick={() => pick(iso(addDays(1)))}>{t("tomorrow")}</button>
            <button type="button" className={chip} onClick={() => pick(iso(addDays(7)))}>{t("nextWeek")}</button>
          </div>
            <div className="mt-1.5 flex flex-col gap-1.5 border-t border-foreground/15 pt-1.5 text-sm">
              <div className="flex items-center gap-1">
                {!ahead && <button type="button" className={`${tool} ${value.time ? on : ""}`} aria-pressed={!!value.time} aria-label={value.time ? t("removeTime") : t("addTime")} data-tooltip={value.time ? t("removeTime") : t("addTime")}
                  onClick={() => { if (value.time) change({ time: "", zone: "" }); else { withDay(); change({ time: "09:00", zone: value.zone || deviceZone() }); } }}>
                  <Icon e="🕘" />
                </button>}
                <button type="button" className={`${tool} ${rule ? on : ""}`} aria-pressed={!!rule} aria-label={rule ? t("removeRepeat") : t("addRepeat")} data-tooltip={rule ? t("removeRepeat") : t("addRepeat")}
                  onClick={() => setRule(rule ? null : {})}>
                  <Icon e="🔁" />
                </button>
                {value.date && (
                  <button type="button" className={`${tool} ms-auto`} aria-label={t("clear")} data-tooltip={t("clear")} onClick={() => pick("")}>
                    <Icon e="🗑️" />
                  </button>
                )}
                <button type="button" className={`${tool} ${value.date ? "" : "ms-auto"}`} aria-label={t("done")} data-tooltip={t("done")} onClick={() => popup.current?.hidePopover()}>
                  <Icon e="✅" />
                </button>
              </div>
              {value.time && (
                <div className="flex min-w-0 items-center gap-2">
                  <input type="time" aria-label={t("time")} className={`${field} shrink-0`} value={value.time} onChange={(e) => e.target.value && change({ time: e.target.value })} />
                  <select aria-label={t("zone")} data-tooltip={t("zone")} className={`${field} min-w-0 flex-1`} value={value.zone} onChange={(e) => change({ zone: e.target.value })}>
                    {[...new Set([value.zone, ...zones()])].map((z) => <option key={z} value={z}>{z.replaceAll("_", " ")}</option>)}
                  </select>
                </div>
              )}
              {rule && (
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0">{t("every")}</span>
                  <input type="number" min={1} max={99} aria-label={t("everyHowMany")} className={`${field} w-14 shrink-0 text-center`} value={rule.every}
                    onChange={(e) => { const n = Math.round(Number(e.target.value)); if (n >= 1 && n <= 99) setRule({ every: n }); }} />
                  <select aria-label={t("unit")} className={`${field} min-w-0 flex-1`} value={rule.freq}
                    onChange={(e) => {
                      const freq = e.target.value as Freq;
                      change({ repeat: { freq, every: rule.every, ...(freq === "week" && { weekdays: [weekday(value.date)] }), ...(rule.until && { until: rule.until }), ...(rule.count && { count: rule.count }) } });
                    }}>
                    {FREQS.map((f) => <option key={f} value={f}>{t("unitName", { freq: f, every: rule.every })}</option>)}
                  </select>
                </div>
              )}
              {rule?.freq === "week" && (
                <div role="group" aria-label={t("onDays")} className="grid grid-cols-7 justify-items-center">
                  {[1, 2, 3, 4, 5, 6, 7].map((w) => {
                    const picked = rule.weekdays?.includes(w) ?? false;
                    return (
                      <button key={w} type="button" aria-pressed={picked} aria-label={weekdayName(w, "long")} data-tooltip={weekdayName(w, "long")}
                        className={`flex size-7 max-sm:size-10 items-center justify-center rounded-[50%_45%_55%_48%] text-xs ${picked ? "bg-foreground/85 text-[var(--note,var(--surface))]" : "border border-foreground/25 hover:bg-foreground/10"}`}
                        onClick={() => { const next = picked ? rule.weekdays!.filter((d) => d !== w) : [...(rule.weekdays ?? []), w].sort(); if (next.length) setRule({ weekdays: next }); }}>
                        {weekdayName(w, "narrow")}
                      </button>
                    );
                  })}
                </div>
              )}
              {rule && (
                <div className="flex min-w-0 items-center gap-2">
                  <select aria-label={t("ends")} className={`${field} min-w-0 flex-1`} value={end}
                    onChange={(e) => {
                      const base: Repeat = { freq: rule.freq, every: rule.every, ...(rule.weekdays && { weekdays: rule.weekdays }) };
                      change({ repeat: e.target.value === "until" ? { ...base, until: value.date } : e.target.value === "count" ? { ...base, count: 10 } : base });
                    }}>
                    <option value="never">{t("endsNever")}</option>
                    <option value="until">{t("endsOn")}</option>
                    <option value="count">{t("endsAfter")}</option>
                  </select>
                  {end === "until" && <input type="date" aria-label={t("endDate")} className={`${field} shrink-0`} min={value.date} value={rule.until}
                    onChange={(e) => e.target.value && e.target.value >= value.date && setRule({ until: e.target.value })} />}
                  {end === "count" && <input type="number" min={1} max={999} aria-label={t("times")} className={`${field} w-16 shrink-0 text-center`} value={rule.count}
                    onChange={(e) => { const n = Math.round(Number(e.target.value)); if (n >= 1 && n <= 999) setRule({ count: n }); }} />}
                  {end === "count" && <span className="shrink-0">{t("timesWord", { count: rule.count ?? 0 })}</span>}
                </div>
              )}
              {rule && <p className="text-xs opacity-70" aria-live="polite">{ruleText}</p>}
            </div>
      </Picker>
    </div>
  );
}
