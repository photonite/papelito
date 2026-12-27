import { authorizeSave, readSaveForm } from "@/lib/form-operations/save-request";
import { saveNotificationChannelMutation } from "@/lib/todos/account-preference-mutations";

export async function POST(request: Request) {
  const authorized = await authorizeSave(request);
  if (authorized.response) return authorized.response;
  const body = await readSaveForm(request);
  if (body.response) return body.response;
  const [category, channel, on] = ["category", "channel", "on"].map((k) => body.form.get(k));
  if (typeof category !== "string" || typeof channel !== "string" || (on !== "1" && on !== "0"))
    return new Response("Invalid setting", { status: 400 });
  try {
    await saveNotificationChannelMutation(category, channel, on === "1", authorized.actor);
  } catch {
    return new Response("Invalid setting", { status: 400 });
  }
  return Response.json({});
}
