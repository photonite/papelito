import { readActivityRequest } from "@/lib/form-operations/activity-request";
import { isOccurrenceState, setOccurrenceMutation } from "@/lib/todos/activity-mutations";
import { isCalendarDate } from "@/lib/todos/validation";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const input = await readActivityRequest(request, id, "uuid");
  if (input.response) return input.response;
  const date = String(input.form.get("date") ?? "");
  const state = input.form.get("state") || null;
  if (!isCalendarDate(date) || !isOccurrenceState(state)) return new Response("Invalid occurrence", { status: 400 });
  await setOccurrenceMutation(id, date, state, input.actor);
  return Response.json({});
}
