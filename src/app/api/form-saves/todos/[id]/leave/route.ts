import { readActivityRequest } from "@/lib/form-operations/activity-request";
import { leaveTodoMutation, NotAllowed } from "@/lib/todos/departure-mutations";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const input = await readActivityRequest(request, id, "uuid");
  if (input.response) return input.response;
  try {
    return Response.json({ destination: await leaveTodoMutation(id, input.actor) });
  } catch (error) {
    // A refusal is an answer, so the app says it could not be done rather than that it may have gone through.
    if (error instanceof NotAllowed) return new Response("Not allowed", { status: 403 });
    throw error;
  }
}
