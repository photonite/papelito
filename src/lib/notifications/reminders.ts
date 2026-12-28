import { nextMoment, type ReminderFields } from "@/lib/todos/reminders";
import type { OccurrenceState, Repeat } from "@/lib/todos/repeat";
import { systemClient } from "./send";

/** A reminder whose next moment must be worked out again, with its card, as claim_stale_reminders returns it. */
export type StaleReminder = Omit<ReminderFields, "repeat"> & {
  id: string; version: number; repeat: Repeat | null; fired_at: string | null;
  due_date: string | null; due_time: string | null; time_zone: string | null; card_repeat: Repeat | null; status: string | null;
  occurrences: { date: string; state: OccurrenceState }[];
};
export type ReminderAnswer = { id: string; version: number; next_at: string | null; next_date: string | null; gone: boolean };

/** The sender's answer for one reminder: its next moment after now and after the one it last fired, or that it can go. */
export function momentFor(r: StaleReminder, now: number): ReminderAnswer {
  const after = r.fired_at ? Math.max(now, Date.parse(r.fired_at) + 1) : now;
  const card = { due_date: r.due_date, due_time: r.due_time, time_zone: r.time_zone, repeat: r.card_repeat, status: r.status, occurrences: r.occurrences };
  const next = nextMoment(r, card, after);
  if (next === null) return { id: r.id, version: r.version, next_at: null, next_date: null, gone: true };
  if (next === "paused") return { id: r.id, version: r.version, next_at: null, next_date: null, gone: false };
  return { id: r.id, version: r.version, next_at: new Date(next.at).toISOString(), next_date: next.date, gone: false };
}

/**
 * Works out the next moment of every reminder that may have moved, then turns those whose moment has come into
 * notifications. Run before pushes, so a reminder is pushed on the same tick it fires.
 */
export async function sendDueReminders(now = Date.now()) {
  const supabase = systemClient();
  if (!supabase) return { reminded: 0 };
  const stale = await supabase.rpc("claim_stale_reminders");
  if (stale.error) throw new Error(`Couldn't claim reminders: ${stale.error.message}`);
  const rows = (stale.data ?? []) as StaleReminder[];
  if (rows.length) {
    const set = await supabase.rpc("set_reminder_moments", { p_rows: rows.map((r) => {
      try {
        return momentFor(r, now);
      } catch (e) {
        // A zone the database knows but Intl does not (one written past the app's checks) would stop every tick: let it go.
        console.error(`reminder ${r.id}: can't work out its moment:`, e instanceof Error ? e.message : e);
        return { id: r.id, version: r.version, next_at: null, next_date: null, gone: true };
      }
    }) });
    if (set.error) throw new Error(`Couldn't keep reminder moments: ${set.error.message}`);
  }
  const fired = await supabase.rpc("fire_due_reminders");
  if (fired.error) throw new Error(`Couldn't fire reminders: ${fired.error.message}`);
  return { reminded: (fired.data as number | null) ?? 0 };
}
