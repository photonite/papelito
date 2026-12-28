import { createHmac, timingSafeEqual } from "node:crypto";
import { createTransport } from "@/lib/mail";
import { renderSignInEmail } from "@/lib/email/sign-in";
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

type Payload = { user?: { email?: string }; email_data?: { token?: string; token_hash?: string; redirect_to?: string } };

export async function POST(request: Request) {
  const body = await request.text();
  if (!verified(request, body)) return failure(401, "Unauthorized");
  const { SMTP_URL, MAIL_FROM, APP_URL } = process.env;
  if (!SMTP_URL || !MAIL_FROM || !APP_URL) return failure(500, "Email is not configured");
  try {
    const { user, email_data: data } = JSON.parse(body) as Payload;
    if (!user?.email || !data?.token || !data.token_hash) return failure(400, "Missing email data");
    // Only `next` and `lang` are taken from the redirect; the link itself is built from configuration.
    const asked = new URL(data.redirect_to || APP_URL).searchParams;
    const lang = asked.get("lang");
    const locale = isLocale(lang) ? lang : DEFAULT_LOCALE;
    const url = new URL("/auth/confirm", APP_URL);
    url.search = new URLSearchParams({ token_hash: data.token_hash, type: "email", next: safeReturnPath(asked.get("next") ?? undefined) }).toString();
    await createTransport(SMTP_URL).sendMail({ from: MAIL_FROM, to: user.email, ...renderSignInEmail(data.token, url.href, locale) });
    return Response.json({});
  } catch (e) {
    console.error("sign-in email failed:", e instanceof Error ? e.message : e);
    return failure(500, "Couldn't send the sign-in email");
  }
}
