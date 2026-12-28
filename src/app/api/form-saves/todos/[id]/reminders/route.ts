import { readActivityRequest } from "@/lib/form-operations/activity-request";
import { isBoardId } from "@/lib/todos/boards";
import { ReminderError, saveReminderMutation } from "@/lib/todos/reminder-mutations";

/** Adds a reminder of the viewer's to the card, or changes one of theirs: `reminder` is its fields as JSON, `id` the one changed. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const input = await readActivityRequest(request, id, "uuid");
  if (input.response) return input.response;
  const reminderId = input.form.get("id") || null;
  let raw: unknown;
  try {
    raw = JSON.parse(String(input.form.get("reminder") ?? ""));
  } catch {
    raw = null;
  }
  if ((reminderId !== null && !isBoardId(reminderId)) || typeof raw !== "object" || raw === null || Array.isArray(raw))
    return new Response("Invalid reminder", { status: 400 });
  try {
    await saveReminderMutation(id, reminderId as string | null, raw as Record<string, unknown>, input.actor);
  } catch (e) {
    if (e instanceof ReminderError) return Response.json({ error: e.error }, { status: 400 });
    return new Response("Couldn't save the reminder", { status: 500 });
  }
  return Response.json({});
}
