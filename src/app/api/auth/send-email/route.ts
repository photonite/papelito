import { createHmac, timingSafeEqual } from "node:crypto";
import { createTransport } from "@/lib/mail";
import { renderConfirmEmail, renderSignInEmail } from "@/lib/email/sign-in";
import { renderEmailChangeEmail, renderEmailChangedNotice, renderGoogleConnectedNotice } from "@/lib/email/account";
import { localesOf, systemClient } from "@/lib/notifications/send";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/locales";
import { safeReturnPath } from "@/lib/sharing/return-path";

const MAX_AGE_SECONDS = 5 * 60;

/** Supabase signs its hooks the Standard Webhooks way: HMAC-SHA256 of `id.timestamp.body` with the secret after `v1,whsec_`. */
function verified(request: Request, body: string) {
  const secret = process.env.SEND_EMAIL_HOOK_SECRET?.replace(/^v1,whsec_/, "");
  const id = request.headers.get("webhook-id");
  const timestamp = request.headers.get("webhook-timestamp");
  const signatures = request.headers.get("webhook-signature");
  if (!secret || !id || !timestamp || !signatures) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > MAX_AGE_SECONDS) return false;
  const expected = createHmac("sha256", Buffer.from(secret, "base64")).update(`${id}.${timestamp}.${body}`).digest();
  return signatures.split(" ").some((s) => {
    const given = Buffer.from(s.replace(/^v1,/, ""), "base64");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

const failure = (status: number, message: string) => Response.json({ error: { http_code: status, message } }, { status });

type Payload = {
  user?: { id?: string; email?: string; new_email?: string };
  email_data?: { token?: string; token_hash?: string; redirect_to?: string; email_action_type?: string; old_email?: string; provider?: string };
};

const SIGN_IN_ACTIONS = new Set(["magiclink", "signup", "email"]);

/** The language: the one the visitor asked in, else the one they chose, else English. */
async function localeFor(asked: string | null, userId: string | undefined, supabase: ReturnType<typeof systemClient>) {
  if (isLocale(asked)) return asked;
  if (!userId || !supabase) return DEFAULT_LOCALE;
  return (await localesOf(supabase, [userId])).get(userId) ?? DEFAULT_LOCALE;
}

export async function POST(request: Request) {
  const body = await request.text();
  if (!verified(request, body)) return failure(401, "Unauthorized");
  const { SMTP_URL, MAIL_FROM, APP_URL } = process.env;
  if (!SMTP_URL || !MAIL_FROM || !APP_URL) return failure(500, "Email is not configured");
  try {
    const { user, email_data: data } = JSON.parse(body) as Payload;
    const action = data?.email_action_type ?? "";
    if (!user?.email || !data) return failure(400, "Missing email data");
    // Only `next`, `lang` and `confirm` are taken from the redirect; links themselves are built from configuration.
    const asked = new URL(data.redirect_to || APP_URL).searchParams;
    const account = new URL("/account", APP_URL).href;
    const supabase = systemClient();
    const send = async (to: string, mail: { subject: string; html: string; text: string }) =>
      createTransport(SMTP_URL).sendMail({ from: MAIL_FROM, to, ...mail });

    if (SIGN_IN_ACTIONS.has(action)) {
      if (!data.token || !data.token_hash) return failure(400, "Missing email data");
      const locale = await localeFor(asked.get("lang"), undefined, null);
      if (asked.has("confirm")) {
        await send(user.email, renderConfirmEmail(data.token, locale));
        return Response.json({});
      }
      const url = new URL("/auth/confirm", APP_URL);
      url.search = new URLSearchParams({ token_hash: data.token_hash, type: "email", next: safeReturnPath(asked.get("next") ?? undefined) }).toString();
      await send(user.email, renderSignInEmail(data.token, url.href, locale));
    } else if (action === "email_change") {
      if (!data.token || !data.token_hash || !user.id || !user.new_email) return failure(400, "Missing email data");
      if (!supabase) return failure(500, "Email is not configured");
      // Supabase calls this before it stores the change; the database refuses the change itself without a grant.
      const granted = await supabase.rpc("email_change_granted", { p_user: user.id, p_email: user.new_email });
      if (granted.error) throw new Error(granted.error.message);
      if (granted.data !== true) return failure(403, "Confirm with your passkey first");
      const url = new URL("/auth/confirm", APP_URL);
      url.search = new URLSearchParams({ token_hash: data.token_hash, type: "email_change", next: "/account" }).toString();
      await send(user.new_email, renderEmailChangeEmail(data.token, url.href, user.email, await localeFor(asked.get("lang"), user.id, supabase)));
    } else if (action === "email_changed_notification") {
      if (!data.old_email) return failure(400, "Missing email data");
      await send(data.old_email, renderEmailChangedNotice(user.email, new Date(), account, await localeFor(null, user.id, supabase)));
    } else if (action === "identity_linked_notification" && data.provider === "google") {
      if (!user.id || !supabase) return failure(500, "Email is not configured");
      // The payload names the provider, not the account: read it from the identities.
      const found = await supabase.auth.admin.getUserById(user.id);
      const google = found.data.user?.identities?.filter((i) => i.provider === "google").sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))[0];
      const address = typeof google?.identity_data?.email === "string" ? google.identity_data.email : "";
      await send(user.email, renderGoogleConnectedNotice(address, new Date(), account, await localeFor(null, user.id, supabase)));
    } else if (action === "identity_linked_notification") {
      // Only Google can be connected; the email identity Papelito adds itself needs no notice.
    } else {
      // Never fall back to a sign-in email for an action this hook does not know.
      return failure(400, `Unsupported email action: ${action}`);
    }
    return Response.json({});
  } catch (e) {
    console.error("auth email failed:", e instanceof Error ? e.message : e);
    return failure(500, "Couldn't send the email");
  }
}
