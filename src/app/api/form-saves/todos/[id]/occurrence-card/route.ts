import { readActivityRequest } from "@/lib/form-operations/activity-request";
import { occurrenceCardMutation } from "@/lib/todos/activity-mutations";
import { isCalendarDate } from "@/lib/todos/validation";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const input = await readActivityRequest(request, id, "uuid");
  if (input.response) return input.response;
  const date = String(input.form.get("date") ?? "");
  if (!isCalendarDate(date)) return new Response("Invalid date", { status: 400 });
  return Response.json({ id: await occurrenceCardMutation(id, date, input.actor) });
}
