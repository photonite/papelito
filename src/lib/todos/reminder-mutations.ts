import { revalidatePath } from "next/cache";
import type { requireUser } from "@/lib/auth";
import { parseReminder } from "./reminders";
import type { OccurrenceState, Repeat } from "./repeat";

type Actor = Awaited<ReturnType<typeof requireUser>>;

/** A reminder refused: `error` is the key of a message in "errors". */
export class ReminderError extends Error {
  constructor(public error: string) { super(error); }
}

/**
 * Adds a reminder of the viewer's to a card, or changes one of theirs (`reminderId`). The fields come as submitted and
 * are checked against the card as it is now; the database checks them again. Its moment is worked out by the sender.
 */
export async function saveReminderMutation(cardId: string, reminderId: string | null, raw: Record<string, unknown>, { supabase, user }: Actor) {
  const card = await supabase.from("todos").select("due_date, due_time, time_zone, repeat, status, card_occurrences(on_date, state)").eq("id", cardId).maybeSingle();
  if (card.error) throw new Error("Couldn't load the card.");
  if (!card.data) throw new ReminderError("thisTodoIsNoLongerAvailableTo");
  const mine = await supabase.from("reminders").select("id").eq("card_id", cardId).eq("user_id", user.id);
  if (mine.error) throw new Error("Couldn't load the reminders.");
  const others = (mine.data ?? []).filter((r) => r.id !== reminderId).length;
  const c = card.data;
  const parsed = parseReminder(raw, {
    due_date: c.due_date, due_time: c.due_time, time_zone: c.time_zone, repeat: c.repeat as Repeat | null, status: c.status,
    occurrences: (c.card_occurrences ?? []).map((o) => ({ date: o.on_date, state: o.state as OccurrenceState })),
  }, Date.now(), others);
  if (!parsed.ok) throw new ReminderError(parsed.error);
  const { error } = reminderId
    ? await supabase.from("reminders").update(parsed.value).eq("id", reminderId).eq("user_id", user.id)
    : await supabase.from("reminders").insert({ ...parsed.value, card_id: cardId });
  // The database's own checks (a card that changed meanwhile, the 11th added at once) say no in the same words.
  if (error?.code === "23514") throw new ReminderError(error.message.includes("10 of your") ? "reminderLimit" : "reminder");
  if (error) throw new Error("Couldn't save the reminder.");
  revalidatePath("/", "layout");
}

export async function removeReminderMutation(reminderId: string, { supabase, user }: Actor) {
  const { error } = await supabase.from("reminders").delete().eq("id", reminderId).eq("user_id", user.id);
  if (error) throw new Error("Couldn't remove the reminder.");
  revalidatePath("/", "layout");
}
