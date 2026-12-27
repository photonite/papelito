import { createClient } from "@supabase/supabase-js";
import { createTransport } from "@/lib/mail";
import type { NotificationKind } from "./copy";
import { renderGroupedEmail, type EmailDetails } from "./email";
import { unsubscribeQuery } from "./unsubscribe";
import { isLocale, type Locale } from "@/i18n/locales";

type Claimed = {
  id: number; user_id: string; category: string; kind: NotificationKind; actor_name: string; todo_id: string; todo_title: string;
  email: string; comment_count: number; actor_names: string[]; details: EmailDetails | null;
};

/** The client that uses the Supabase secret key, which bypasses RLS: never use it on behalf of a user request. */
export function systemClient() {
  const { SUPABASE_SECRET_KEY } = process.env;
  // Accessed directly: Next.js only inlines NEXT_PUBLIC_ variables that are not destructured.
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!SUPABASE_SECRET_KEY || !supabaseUrl) return null;
  return createClient(supabaseUrl, SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Each person's chosen language, for the people given. English is the default when they never chose. */
export async function localesOf(supabase: NonNullable<ReturnType<typeof systemClient>>, users: string[]) {
  const locales = new Map<string, Locale>();
  if (!users.length) return locales;
  const chosen = await supabase.from("user_settings").select("user_id, locale").in("user_id", users);
  for (const s of chosen.data ?? []) if (s.locale && isLocale(s.locale)) locales.set(s.user_id, s.locale);
  return locales;
}

/** Sends the notification emails that are due: one email per person, covering everything of theirs that is due. */
export async function sendDueEmails() {
  const { SMTP_URL, MAIL_FROM, APP_URL, NOTIFICATIONS_SECRET } = process.env;
  // Without a mail server, claim nothing, so no attempts are used up.
  if (!SMTP_URL) return { sent: 0, failed: 0 };
  const supabase = systemClient();
  if (!MAIL_FROM || !APP_URL || !supabase || !NOTIFICATIONS_SECRET)
    throw new Error("Email is half configured: set MAIL_FROM, APP_URL, NOTIFICATIONS_SECRET and SUPABASE_SECRET_KEY.");

  const { data, error } = await supabase.rpc("claim_due_emails");
  if (error) throw new Error(`Couldn't claim emails: ${error.message}`);
  const claimed = (data ?? []) as Claimed[];
  if (!claimed.length) return { sent: 0, failed: 0 };

  const people = new Map<string, Claimed[]>();
  for (const n of claimed) people.set(n.user_id, [...(people.get(n.user_id) ?? []), n]);
  // Each email is written in its recipient's language: the one they chose, English when they never did.
  const locales = await localesOf(supabase, [...people.keys()]);

  const transport = createTransport(SMTP_URL);
  const base = APP_URL.replace(/\/+$/, "");
  let sent = 0;
  let failed = 0;
  for (const [user, rows] of people) {
    const q = unsubscribeQuery(NOTIFICATIONS_SECRET, user, rows.map((r) => r.category));
    try {
      await transport.sendMail({
        from: MAIL_FROM,
        to: rows[0].email,
        ...renderGroupedEmail(rows, APP_URL, locales.get(user), `${base}/unsubscribe?${q}`),
        // One-click unsubscribe (RFC 8058): mail apps post to this address without opening a page.
        headers: { "List-Unsubscribe": `<${base}/api/unsubscribe?${q}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      });
    } catch (e) {
      failed++;
      console.error(`notifications ${rows.map((r) => r.id).join(",")}: email failed:`, e instanceof Error ? e.message : e);
      for (const r of rows) await supabase.rpc("mark_email_failed", { p_id: r.id });
      continue;
    }
    sent++;
    for (const r of rows) {
      const marked = await supabase.rpc("mark_email_sent", { p_id: r.id });
      if (marked.error) console.error(`notification ${r.id}: sent but not recorded:`, marked.error.message);
    }
  }
  return { sent, failed };
}
