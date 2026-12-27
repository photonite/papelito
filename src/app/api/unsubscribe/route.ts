import { readUnsubscribe } from "@/lib/notifications/unsubscribe";
import { systemClient } from "@/lib/notifications/send";

/**
 * Turns email off for the categories in a signed unsubscribe link, without a session. Mail apps post here
 * for one-click unsubscribe (RFC 8058); the confirm form on /unsubscribe posts here too and is sent back to it.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const link = readUnsubscribe(process.env.NOTIFICATIONS_SECRET, url.searchParams);
  if (!link) return new Response(null, { status: 403 });
  const supabase = systemClient();
  if (!supabase) return new Response(null, { status: 503 });
  const { error } = await supabase.rpc("unsubscribe_email", { p_user: link.user, p_categories: link.categories });
  if (error) {
    console.error("unsubscribe failed:", error.message);
    return new Response(null, { status: 500 });
  }
  const form = await request.formData().catch(() => null);
  if (form?.get("List-Unsubscribe") === "One-Click") return new Response(null, { status: 200 });
  const back = new URL("/unsubscribe", url);
  back.search = url.search;
  back.searchParams.set("done", "1");
  return Response.redirect(back, 303);
}
