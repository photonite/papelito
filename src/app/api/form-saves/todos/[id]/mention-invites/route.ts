import { readActivityRequest } from "@/lib/form-operations/activity-request";
import { sendInviteEmail } from "@/lib/sharing/invite-email";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Sends the emails of invites a mention made, once the save's toast has ended without Undo. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const input = await readActivityRequest(request, id, "uuid");
  if (input.response) return input.response;
  const pairs = input.form.getAll("invite").map((v) => String(v).split(" "));
  if (!pairs.length || pairs.length > 50 || pairs.some(([invite, token]) => !UUID.test(invite ?? "") || !/^[\w-]{43}$/.test(token ?? "")))
    return new Response("Invalid form data", { status: 400 });
  // Only the owner of the invite's card can claim its email; anything else is refused there.
  const sent = await Promise.all(pairs.map(([invite, token]) => sendInviteEmail(input.actor.supabase, invite, token)));
  return Response.json({ sent });
}
