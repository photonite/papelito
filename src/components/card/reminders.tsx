"use client";

import { useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { iconButton, quiet, secondary, smallIconButton } from "@/components/ui/buttons";
import { cardPanel } from "@/components/ui/class-names";
import { Icon } from "@/components/ui/icon";
import { SheetCloseButton } from "@/components/ui/sheet";
import { intlTag } from "@/i18n/translate";
import { offerPromo } from "@/lib/promos";
import { describeReminder, formatMoment, nextMoment, OFFSET_DAYS_MAX, OFFSET_MINUTES_MAX, REMINDERS_MAX, withPendingReminders, type PendingReminder, type ReminderFields } from "@/lib/todos/reminders";
import { usePendingDetails } from "@/components/saving/pending-details";
import { useTrackedAction } from "@/components/saving/use-tracked-action";
import { SyncGlitter } from "./pending-notes";
import { addDays } from "@/lib/todos/repeat";
import type { Reminder, Todo } from "@/lib/todos/view";
import type { When } from "@/lib/todos/when";
import { deviceZone, toInstant, wallTime } from "@/lib/todos/zone";
import { DateField, EMPTY_WHEN } from "./date-field";

const field = "h-8 rounded-lg border border-foreground/25 bg-transparent px-2 max-sm:h-10";
// The panel reads in the plain face, like the dates it sets.
const chip = `${quiet} !min-h-8 max-sm:!min-h-11 text-sm !font-sans`;
const noop = () => () => {};
// The minute, so the moment shown only moves once a minute.
const thisMinute = () => Math.floor(Date.now() / 60_000) * 60_000;
const BLANK = { at: null, first_date: null, first_time: null, repeat: null, offset_minutes: null, offset_days: null, time_of_day: null };
type Fields = Partial<ReminderFields> & Pick<ReminderFields, "mode" | "zone">;
type Unit = "minutes" | "hours" | "days";
type Way = "quick" | "choose" | "eachTime";
const UNIT: Record<Unit, number> = { minutes: 1, hours: 60, days: 1440 };

/**
 * The viewer's reminders on a card as they will be once what is saving lands: the panel and the bell show the same list.
 * Saves are scoped `reminder:<card>:add`, `reminder:<card>:change:<id>` and `reminder:<card>:remove:<id>`.
 */
function useShownReminders(todo: Todo) {
  const details = usePendingDetails(`reminder:${todo.id}`);
  const pending = details.flatMap((d): PendingReminder[] => {
    const [, , kind, id] = d.scope.split(":");
    const fields = typeof d.snapshot.reminder === "string" ? (JSON.parse(d.snapshot.reminder) as ReminderFields) : null;
    const saving = d.status === "pending";
    if (kind === "remove" && id) return [{ kind, id }];
    if (kind === "change" && id && fields) return [{ kind, id, fields, saving }];
    if (kind === "add" && fields) return [{ kind, key: `pending-${d.id}`, fields, saving }];
    return [];
  });
  return withPendingReminders(todo.reminders ?? [], pending);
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
  const shown = useShownReminders(todo);
  const count = shown.length;
  const next = now ? nextReminder({ ...todo, reminders: shown }, now) : null;
  const text = next === "paused" ? t("bellPaused", { count }) : next ? t("bell", { count, when: formatMoment(next.at, zone, tag) }) : t("open");
  return (
    <button type="button" data-testid="reminders-button" className={`${iconButton} ${open ? "before:bg-foreground/15" : count ? "" : "opacity-60"}`} aria-expanded={open} aria-label={text} data-tooltip={text} onClick={onToggle}>
      <Icon e="🔔" className={count || open ? "" : "grayscale"} />
    </button>
  );
}

/**
 * The viewer's own reminders on a card, on its screen: the list in words, and ways to add one (quick choices from the
 * card's date, a moment with an optional rule, or before each time on a repeating card), change one or remove one.
 * Nobody else on the card sees any of it.
 */
export function RemindersPanel({ todo, onClose }: { todo: Todo; onClose: () => void }) {
  const t = useTranslations("reminders");
  const repeatT = useTranslations("repeat");
  const errorsT = useTranslations("errors");
  const operationsText = useTranslations("formOperations");
  const tag = intlTag(useLocale());
  const zone = useSyncExternalStore(noop, deviceZone, () => "UTC");
  const now = useSyncExternalStore(noop, thisMinute, () => 0);
  const action = useTrackedAction(`reminder:${todo.id}`);
  const error = action.error;
  const [editing, setEditing] = useState<Reminder | null>(null);
  const [picked, setPicked] = useState<Way | null>(null);
  const [offset, setOffset] = useState<{ n: number; unit: Unit; time: string }>({ n: 15, unit: "minutes", time: "09:00" });
  const mine = useShownReminders(todo);
  const timed = !!todo.due_time && !!todo.time_zone;
  const repeating = !!todo.repeat && !!todo.due_date;

  // Saved one after another, in the order they were made; each shows in the list at once.
  const order = `reminder:${todo.id}`;
  const explain = ({ error }: { error?: unknown }) => typeof error === "string" ? errorsT(error, { max: REMINDERS_MAX }) : undefined;
  const label = `${t("open")}: ${todo.title.trim().slice(0, 60)}`;
  function save(fields: Fields) {
    const reminder = JSON.stringify({ ...BLANK, ...fields });
    const changing = editing;
    action.clearError();
    action.run({
      key: changing ? `change:${changing.id}` : "add",
      label,
      path: `/api/form-saves/todos/${todo.id}/reminders`,
      fields: changing ? { reminder, id: changing.id } : { reminder },
      snapshot: { kind: "reminder", card: todo.id, reminder },
      order,
      rejected: errorsT("reminder"),
      explain,
      onSuccess: () => { if (!changing) offerPromo("reminder"); },
    });
    setEditing(null);
  }
  function remove(r: Reminder) {
    action.clearError();
    action.run({
      key: `remove:${r.id}`,
      label,
      path: `/api/form-saves/todos/${todo.id}/reminders/remove`,
      fields: { id: r.id },
      order,
      repeatable: true,
      rejected: errorsT("reminder"),
      explain,
    });
    if (editing?.id === r.id) setEditing(null);
  }
  // Picking the moment is the save: the picker gives it once, when it closes with a day.
  function saveMoment(moment: When) {
    if (!moment.date) return;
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
    if (r.mode === "each_time") {
      const m = r.offset_minutes;
      setOffset(m !== null
        ? { n: m % 1440 === 0 && m ? m / 1440 : m % 60 === 0 && m ? m / 60 : m, unit: m % 1440 === 0 && m ? "days" : m % 60 === 0 && m ? "hours" : "minutes", time: "09:00" }
        : { n: r.offset_days!, unit: "days", time: r.time_of_day! });
    }
  }

  const quick = editing || !now ? [] : quickChoices(todo, zone, now, t);
  const full = !editing && mine.length >= REMINDERS_MAX;
  // One way of adding at a time, so the choices don't pile up; a change opens the way its reminder was made.
  const ways = ([quick.length > 0 && "quick", "choose", repeating && "eachTime"] as const).filter((w): w is Way => !!w);
  const way: Way = editing ? (editing.mode === "each_time" ? "eachTime" : "choose") : picked && ways.includes(picked) ? picked : ways[0];
  return (
        <section data-testid="reminders" aria-label={t("title")} className={`note-drop ${cardPanel} p-3 text-sm text-foreground`}>
          <div className="-mt-1.5 -me-1.5 flex items-center justify-between">
            <h3 className="font-medium">{t("open")}</h3>
            <SheetCloseButton onClose={onClose} className="!size-9 !text-base" />
          </div>
          {mine.length === 0 ? <p className="note-muted">{t("none")}</p> : (
            <ul className="flex flex-col">
              {mine.map((r) => {
                const words = describeReminder(r, t, repeatT, tag, zone);
                const m = now ? nextMoment(r, todo, now) : null;
                // Not changed or removed before the server has it: it has no id there yet.
                const unsaved = r.id.startsWith("pending-");
                return (
                  <li key={r.id} data-testid="reminder" data-saving={r.saving || undefined} className={`relative flex items-center gap-1 ${editing?.id === r.id ? "font-medium" : ""}`}>
                    <Icon e="🔔" className="shrink-0" />
                    <span className="flex min-w-0 flex-1 flex-col py-0.5">
                      <span>{words}</span>
                      {m === "paused" && <span className="note-muted text-xs">{t("paused")}</span>}
                      {m && m !== "paused" && r.mode !== "once" && <span className="note-muted text-xs">{t("next", { when: formatMoment(m.at, zone, tag).replace(/ /g, " ") })}</span>}
                    </span>
                    <button type="button" className={smallIconButton} disabled={unsaved} aria-label={`${t("change")}: ${words}`} data-tooltip={t("change")} onClick={() => change(r)}><Icon e="✏️" /></button>
                    <button type="button" className={smallIconButton} disabled={unsaved} aria-label={`${t("remove")}: ${words}`} data-tooltip={t("remove")} onClick={() => remove(r)}><Icon e="🗑️" /></button>
                    {r.saving && <><SyncGlitter /><span className="sr-only">{operationsText("pending")}</span></>}
                  </li>
                );
              })}
            </ul>
          )}

          {!full && (
            <div className="mt-3 flex flex-col gap-2 rounded-lg border border-foreground/15 bg-foreground/[0.05] p-2">
              <h3 className="flex items-center gap-1 font-medium"><Icon e={editing ? "✏️" : "➕"} />{editing ? t("change") : t("add")}</h3>
              {!editing && ways.length > 1 && (
                <div className="flex gap-0.5 rounded-lg bg-foreground/[0.06] p-0.5">
                  {ways.map((w) => (
                    <button key={w} type="button" aria-pressed={way === w} data-tooltip={t(w)} onClick={() => setPicked(w)}
                      className={`${chip} min-w-0 flex-1 justify-center !px-1.5 whitespace-nowrap max-sm:text-xs ${way === w ? "!bg-foreground/85 font-medium !text-[var(--note,var(--surface))]" : "!bg-transparent"}`}>{t(`${w}Tab`)}</button>
                  ))}
                </div>
              )}
              {way === "quick" && (
                <div role="group" aria-label={t("quick")} className="flex flex-wrap gap-1">
                  {quick.map((q) => <button key={q.label} type="button" className={`${chip} border border-foreground/20`} onClick={() => save(q.fields)}>{q.label}</button>)}
                </div>
              )}
              {way === "choose" && (
                <div className="flex flex-wrap items-center gap-2">
                  <DateField key={editing?.id ?? `new-${mine.length}`} name="reminderDate" ahead label={t("momentLabel")} placeholder={t("pickMoment")} initial={whenOf(editing)} onChange={saveMoment} />
                </div>
              )}
              {way === "eachTime" && (
                <div className="flex flex-wrap items-center gap-2">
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
                  <button type="button" className={smallIconButton} aria-label={`${t("save")}: ${t("eachTime")}`} data-tooltip={t("save")} onClick={saveEachTime}><Icon e="✅" /></button>
                </div>
              )}
              {editing && <button type="button" className={`${secondary} self-start`} onClick={() => setEditing(null)}>{t("cancel")}</button>}
              {way === "choose" && <p className="note-muted text-xs">{t("chooseHint")}</p>}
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
