import { createHash, timingSafeEqual } from "node:crypto";
import { sendDueEmails } from "@/lib/notifications/send";
import { sendDuePushes } from "@/lib/notifications/push";

const digest = (s: string) => createHash("sha256").update(s).digest();

function authorized(request: Request) {
  const secret = process.env.NOTIFICATIONS_SECRET;
  const header = request.headers.get("authorization");
  if (!secret || !header?.startsWith("Bearer ")) return false;
  return timingSafeEqual(digest(header.slice(7)), digest(secret));
}

export async function POST(request: Request) {
  if (!authorized(request)) return new Response(null, { status: 401 });
  try {
    // Pushes first: one that reaches a device moves its email an hour later.
    const pushes = await sendDuePushes();
    return Response.json({ ...(await sendDueEmails()), ...pushes });
  } catch (e) {
    console.error(e);
    return new Response(null, { status: 500 });
  }
}
