import { createTransport } from "@/lib/mail";
import { renderPasskeyAddedNotice } from "@/lib/email/account";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/locales";
import { systemClient } from "./send";

type Claimed = { id: number; kind: "passkey_added"; passkey_name: string | null; created_at: string; email: string; locale: string | null };

/** Sends the security notices the database queued, such as a passkey being added. Each is tried once. */
export async function sendSecurityNotices() {
  const { SMTP_URL, MAIL_FROM, APP_URL } = process.env;
  const supabase = systemClient();
  if (!SMTP_URL || !MAIL_FROM || !APP_URL || !supabase) return { notices: 0 };
  const { data, error } = await supabase.rpc("claim_security_notices");
  if (error) throw new Error(error.message);
  const transport = createTransport(SMTP_URL);
  const account = new URL("/account", APP_URL).href;
  let notices = 0;
  for (const n of (data ?? []) as Claimed[]) {
    const locale = isLocale(n.locale) ? n.locale : DEFAULT_LOCALE;
    try {
      await transport.sendMail({ from: MAIL_FROM, to: n.email, ...renderPasskeyAddedNotice(n.passkey_name ?? "Passkey", new Date(n.created_at), account, locale) });
      notices++;
    } catch (e) {
      console.error("security notice failed:", e instanceof Error ? e.message : e);
    }
  }
  return { notices };
}
