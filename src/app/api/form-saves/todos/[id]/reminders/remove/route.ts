import { readActivityRequest } from "@/lib/form-operations/activity-request";
import { isBoardId } from "@/lib/todos/boards";
import { removeReminderMutation } from "@/lib/todos/reminder-mutations";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const input = await readActivityRequest(request, id, "uuid");
  if (input.response) return input.response;
  const reminderId = input.form.get("id");
  if (typeof reminderId !== "string" || !isBoardId(reminderId)) return new Response("Invalid reminder", { status: 400 });
  try {
    await removeReminderMutation(reminderId, input.actor);
  } catch {
    return new Response("Couldn't remove the reminder", { status: 500 });
  }
  return Response.json({});
}
