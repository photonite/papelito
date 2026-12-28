"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { iconButton, quiet, secondary, smallIconButton } from "@/components/ui/buttons";
import { Icon } from "@/components/ui/icon";
import { intlTag } from "@/i18n/translate";
import { postTrackedSave } from "@/lib/form-operations/client-request";
import { describeReminder, formatMoment, nextMoment, OFFSET_DAYS_MAX, OFFSET_MINUTES_MAX, REMINDERS_MAX, type ReminderFields } from "@/lib/todos/reminders";
import { addDays } from "@/lib/todos/repeat";
import type { Reminder, Todo } from "@/lib/todos/view";
import type { When } from "@/lib/todos/when";
import { deviceZone, toInstant, wallTime } from "@/lib/todos/zone";
import { DateField, EMPTY_WHEN } from "./date-field";

const field = "h-8 rounded-lg border border-foreground/25 bg-transparent px-2 max-sm:h-10";
const chip = `${quiet} !min-h-8 max-sm:!min-h-11 text-sm`;
const noop = () => () => {};
// The minute, so the moment shown only moves once a minute.
const thisMinute = () => Math.floor(Date.now() / 60_000) * 60_000;
const BLANK = { at: null, first_date: null, first_time: null, repeat: null, offset_minutes: null, offset_days: null, time_of_day: null };
type Fields = Partial<ReminderFields> & Pick<ReminderFields, "mode" | "zone">;
type Unit = "minutes" | "hours" | "days";
const UNIT: Record<Unit, number> = { minutes: 1, hours: 60, days: 1440 };

async function token() {
  const { createClient } = await import("@/lib/supabase/client");
  return (await createClient().auth.getSession()).data.session?.access_token ?? null;
}

/** The viewer's next reminder on a card, or that they are paused, or nothing. */
export function nextReminder(todo: Pick<Todo, "reminders" | "due_date" | "due_time" | "time_zone" | "repeat" | "occurrences" | "status">, now: number) {
  let next: number | null = null, paused = false;
  for (const r of todo.reminders ?? []) {
    const m = nextMoment(r, todo, now);
    if (m === "paused") paused = true;
    else if (m && (next === null || m.at < next)) next = m.at;
  }
  return next !== null ? { at: next } : paused ? "paused" as const : null;
}

/** The quick choices a card's date offers: moments for a card that is due once, each time for one that repeats. */
function quickChoices(todo: Todo, zone: string, now: number, t: ReturnType<typeof useTranslations>): { label: string; fields: Fields }[] {
  if (!todo.due_date) return [];
  const timed = !!todo.due_time && !!todo.time_zone;
  if (todo.repeat) {
    return timed
      ? [["atItsTime", 0], ["hourBefore", 60], ["dayBefore", 1440]].map(([k, m]) => ({ label: t(k as string), fields: { mode: "each_time", zone, offset_minutes: m as number } }))
      : [{ label: t("onTheDayAt", { time: "09:00" }), fields: { mode: "each_time", zone, offset_days: 0, time_of_day: "09:00" } },
         { label: t("dayBeforeAt", { time: "09:00" }), fields: { mode: "each_time", zone, offset_days: 1, time_of_day: "09:00" } }];
  }
  const due = timed ? toInstant(todo.due_date, todo.due_time!, todo.time_zone!) : toInstant(todo.due_date, "09:00", zone);
  const moments: [string, number][] = timed
    ? [[t("atItsTime"), due], [t("hourBefore"), due - 3_600_000], [t("dayBefore"), due - 86_400_000]]
    : [[t("onTheDayAt", { time: "09:00" }), due], [t("dayBeforeAt", { time: "09:00" }), toInstant(addDays(todo.due_date, -1), "09:00", zone)]];
  return moments.filter(([, at]) => at > now).map(([label, at]) => ({ label, fields: { mode: "once", zone, at: new Date(at).toISOString() } }));
}

/** A reminder as the moment picker shows it: its date, time and rule in the zone it was set in. */
function whenOf(r: Reminder | null): When {
  if (r?.mode === "once") { const w = wallTime(Date.parse(r.at!), r.zone); return { date: w.date, time: w.time, zone: r.zone, repeat: null }; }
  if (r?.mode === "own_rule") return { date: r.first_date!, time: r.first_time!, zone: r.zone, repeat: r.repeat };
  return EMPTY_WHEN;
}

/** The bell on a card's screen that opens the viewer's reminders, saying when the next one is. */
export function ReminderBell({ todo, open, onToggle }: { todo: Todo; open: boolean; onToggle: () => void }) {
  const t = useTranslations("reminders");
  const tag = intlTag(useLocale());
  const zone = useSyncExternalStore(noop, deviceZone, () => "UTC");
  const now = useSyncExternalStore(noop, thisMinute, () => 0);
  const count = todo.reminders?.length ?? 0;
  const next = now ? nextReminder(todo, now) : null;
  const text = next === "paused" ? t("bellPaused", { count }) : next ? t("bell", { count, when: formatMoment(next.at, zone, tag) }) : t("open");
  return (
    <button type="button" data-testid="reminders-button" className={`${iconButton} ${count ? "" : "opacity-60"}`} aria-expanded={open} aria-label={text} data-tooltip={text} onClick={onToggle}>
      <Icon e="🔔" className={count ? "" : "grayscale"} />
    </button>
  );
}

/**
 * The viewer's own reminders on a card, on its screen: the list in words, and ways to add one (quick choices from the
 * card's date, a moment with an optional rule, or before each time on a repeating card), change one or remove one.
 * Nobody else on the card sees any of it.
 */
export function RemindersPanel({ todo }: { todo: Todo }) {
  const t = useTranslations("reminders");
  const repeatT = useTranslations("repeat");
  const errorsT = useTranslations("errors");
  const locale = useLocale();
  const tag = intlTag(locale);
  const router = useRouter();
  const [, startRefresh] = useTransition();
  const zone = useSyncExternalStore(noop, deviceZone, () => "UTC");
  const now = useSyncExternalStore(noop, thisMinute, () => 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Reminder | null>(null);
  const [moment, setMoment] = useState<When>(EMPTY_WHEN);
  const [offset, setOffset] = useState<{ n: number; unit: Unit; time: string }>({ n: 15, unit: "minutes", time: "09:00" });
  const mine = todo.reminders ?? [];
  const timed = !!todo.due_time && !!todo.time_zone;
  const repeating = !!todo.repeat && !!todo.due_date;

  async function post(path: string, form: FormData) {
    setBusy(true);
    setError(null);
    try {
      const access = await token();
      const res = access ? await postTrackedSave(path, access, locale, form) : null;
      if (res?.ok) {
        setEditing(null);
        setMoment(EMPTY_WHEN);
        startRefresh(() => router.refresh());
        return;
      }
      const key = res && res.status === 400 ? ((await res.json().catch(() => ({}))) as { error?: string }).error : undefined;
      setError(errorsT(key ?? "reminder", { max: REMINDERS_MAX }));
    } catch {
      setError(errorsT("reminder"));
    } finally {
      setBusy(false);
    }
  }
  function save(fields: Fields) {
    const form = new FormData();
    form.set("reminder", JSON.stringify({ ...BLANK, ...fields }));
    if (editing) form.set("id", editing.id);
    return post(`/api/form-saves/todos/${todo.id}/reminders`, form);
  }
  function remove(r: Reminder) {
    const form = new FormData();
    form.set("id", r.id);
    return post(`/api/form-saves/todos/${todo.id}/reminders/remove`, form);
  }
  function saveMoment() {
    if (!moment.date) return setError(errorsT("reminder"));
    const time = moment.time || "09:00", at = moment.zone || zone;
    save(moment.repeat
      ? { mode: "own_rule", zone: at, first_date: moment.date, first_time: time, repeat: moment.repeat }
      : { mode: "once", zone: at, at: new Date(toInstant(moment.date, time, at)).toISOString() });
  }
  function saveEachTime() {
    save(timed
      ? { mode: "each_time", zone, offset_minutes: offset.n * UNIT[offset.unit] }
      : { mode: "each_time", zone, offset_days: offset.n, time_of_day: offset.time });
  }
  function change(r: Reminder) {
    setEditing(r);
    setMoment(whenOf(r));
    if (r.mode === "each_time") {
      const m = r.offset_minutes;
      setOffset(m !== null
        ? { n: m % 1440 === 0 && m ? m / 1440 : m % 60 === 0 && m ? m / 60 : m, unit: m % 1440 === 0 && m ? "days" : m % 60 === 0 && m ? "hours" : "minutes", time: "09:00" }
        : { n: r.offset_days!, unit: "days", time: r.time_of_day! });
    }
  }

  const quick = editing || !now ? [] : quickChoices(todo, zone, now, t);
  const full = !editing && mine.length >= REMINDERS_MAX;
  return (
        <section data-testid="reminders" aria-label={t("title")} className="note-drop rounded-xl border border-dashed border-foreground/30 bg-foreground/[0.03] p-3 text-sm text-foreground">
          {mine.length === 0 ? <p className="note-muted">{t("none")}</p> : (
            <ul className="flex flex-col">
              {mine.map((r) => {
                const words = describeReminder(r, t, repeatT, tag, zone);
                const m = now ? nextMoment(r, todo, now) : null;
                return (
                  <li key={r.id} data-testid="reminder" className={`flex items-center gap-1 ${editing?.id === r.id ? "font-medium" : ""}`}>
                    <Icon e="🔔" className="shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span>{words}</span>
                      {m === "paused" && <span className="note-muted"> · {t("paused")}</span>}
                      {m && m !== "paused" && r.mode !== "once" && <span className="note-muted"> · {t("next", { when: formatMoment(m.at, zone, tag) })}</span>}
                    </span>
                    <button type="button" className={smallIconButton} disabled={busy} aria-label={`${t("change")}: ${words}`} data-tooltip={t("change")} onClick={() => change(r)}><Icon e="✏️" /></button>
                    <button type="button" className={smallIconButton} disabled={busy} aria-label={`${t("remove")}: ${words}`} data-tooltip={t("remove")} onClick={() => remove(r)}><Icon e="✖️" /></button>
                  </li>
                );
              })}
            </ul>
          )}

          {!full && (
            <div className="mt-2 flex flex-col gap-2 border-t border-foreground/15 pt-2">
              <p className="font-medium">{editing ? t("change") : t("add")}</p>
              {quick.length > 0 && (
                <div role="group" aria-label={t("quick")} className="flex flex-wrap gap-1">
                  {quick.map((q) => <button key={q.label} type="button" className={chip} disabled={busy} onClick={() => save(q.fields)}>{q.label}</button>)}
                </div>
              )}
              {(!editing || editing.mode !== "each_time") && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="shrink-0">{t("choose")}</span>
                  <DateField key={editing?.id ?? "new"} name="reminderDate" initial={whenOf(editing)} onChange={setMoment} />
                  <button type="button" className={smallIconButton} disabled={busy || !moment.date} aria-label={`${t("save")}: ${t("choose")}`} data-tooltip={t("save")} onClick={saveMoment}><Icon e="✅" /></button>
                </div>
              )}
              {repeating && (!editing || editing.mode === "each_time") && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="shrink-0">{t("eachTime")}</span>
                  <input type="number" min={0} max={timed ? OFFSET_MINUTES_MAX : OFFSET_DAYS_MAX} aria-label={timed ? t("howLong") : t("daysBeforeLabel")} className={`${field} w-16 text-center`} value={offset.n}
                    onChange={(e) => { const n = Math.round(Number(e.target.value)); if (n >= 0) setOffset({ ...offset, n }); }} />
                  {timed ? (
                    <select aria-label={t("unit")} className={field} value={offset.unit} onChange={(e) => setOffset({ ...offset, unit: e.target.value as Unit })}>
                      {(["minutes", "hours", "days"] as const).map((u) => <option key={u} value={u}>{t(`unit${u[0].toUpperCase()}${u.slice(1)}`)}</option>)}
                    </select>
                  ) : (
                    <>
                      <span className="shrink-0">{t("unitDays")} · {t("timeOfDay")}</span>
                      <input type="time" aria-label={t("timeOfDay")} className={field} value={offset.time} onChange={(e) => e.target.value && setOffset({ ...offset, time: e.target.value })} />
                    </>
                  )}
                  <button type="button" className={smallIconButton} disabled={busy} aria-label={`${t("save")}: ${t("eachTime")}`} data-tooltip={t("save")} onClick={saveEachTime}><Icon e="✅" /></button>
                </div>
              )}
              {editing && <button type="button" className={`${secondary} self-start`} onClick={() => { setEditing(null); setMoment(EMPTY_WHEN); }}>{t("cancel")}</button>}
              <p className="note-muted text-xs">{t("chooseHint")}</p>
            </div>
          )}
          {error && <p role="alert" className="mt-1 text-danger">{error}</p>}
        </section>
  );
}

/**
 * The bell on a card on the board, for the viewer's own reminders only: the next moment is in its tooltip and read out.
 * Not shown while they are paused. Only the browser knows the time, so the server renders nothing.
 */
export function BoardBell({ todo }: { todo: Pick<Todo, "reminders" | "due_date" | "due_time" | "time_zone" | "repeat" | "occurrences" | "status"> }) {
  const t = useTranslations("reminders");
  const tag = intlTag(useLocale());
  const zone = useSyncExternalStore(noop, deviceZone, () => "UTC");
  const now = useSyncExternalStore(noop, thisMinute, () => 0);
  const count = todo.reminders?.length ?? 0;
  const next = count && now ? nextReminder(todo, now) : null;
  if (!next || next === "paused") return null;
  const text = t("bell", { count, when: formatMoment(next.at, zone, tag) });
  return (
    <span data-testid="note-reminder" data-tooltip={text} className="shrink-0">
      <Icon e="🔔" />
      <span className="sr-only">{text}</span>
    </span>
  );
}
