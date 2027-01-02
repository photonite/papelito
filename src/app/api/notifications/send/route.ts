import { createHash, timingSafeEqual } from "node:crypto";
import { processPendingAttachmentTitles } from "@/lib/attachments/worker";
import { sendDueEmails } from "@/lib/notifications/send";
import { sendDuePushes } from "@/lib/notifications/push";
import { sendDueReminders } from "@/lib/notifications/reminders";
import { sendSecurityNotices } from "@/lib/notifications/security";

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
    // Reminders first, so one is pushed on the tick it fires. Then pushes: one that reaches a device moves its email an hour later.
    // A failure in reminders must not hold back pushes and emails.
    const reminders = await sendDueReminders().catch((e) => { console.error(e); return { reminded: 0 }; });
    // Security notices and attachment title backfill are independent of the rest, so their failure holds nothing back either.
    const security = await sendSecurityNotices().catch((e) => { console.error(e); return { notices: 0 }; });
    const attachmentTitles = await processPendingAttachmentTitles().catch((e) => { console.error(e); return { attachmentTitles: 0 }; });
    const pushes = await sendDuePushes();
    return Response.json({ ...(await sendDueEmails()), ...pushes, ...reminders, ...security, ...attachmentTitles });
  } catch (e) {
    console.error(e);
    return new Response(null, { status: 500 });
  }
}
