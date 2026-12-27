import { authorizeSave, readSaveForm } from "@/lib/form-operations/save-request";
import { savePushDeviceMutation } from "@/lib/todos/account-preference-mutations";
import { isPushService } from "@/lib/notifications/push-service";

/** Turns push on (endpoint and keys) or off (endpoint alone) for the device the request comes from. */
export async function POST(request: Request) {
  const authorized = await authorizeSave(request);
  if (authorized.response) return authorized.response;
  const body = await readSaveForm(request);
  if (body.response) return body.response;
  const [endpoint, p256dh, auth] = ["endpoint", "p256dh", "auth"].map((k) => body.form.get(k));
  if (typeof endpoint !== "string" || !isPushService(endpoint)) return new Response("Invalid device", { status: 400 });
  const keys = typeof p256dh === "string" && typeof auth === "string" && p256dh && auth ? { p256dh, auth } : null;
  try {
    await savePushDeviceMutation(endpoint, keys, authorized.actor);
  } catch {
    return new Response("Couldn't save this device", { status: 500 });
  }
  return Response.json({});
}
