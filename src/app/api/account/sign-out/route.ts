import { endLocalSession } from "@/lib/auth-transition";
import { isSameOrigin } from "@/lib/form-operations/save-request";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Invalid origin", { status: 403 });
  // A device that is signed out of stops getting this person's pushes.
  const endpoint = (await request.formData().catch(() => null))?.get("endpoint");
  if (typeof endpoint === "string" && endpoint) {
    const supabase = await createClient();
    const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
    if (error) console.error("Couldn't forget this device's pushes:", error.message);
  }
  await endLocalSession();
  return Response.json({ destination: "/login" });
}
