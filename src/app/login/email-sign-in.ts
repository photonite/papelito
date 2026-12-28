import type { SupabaseClient } from "@supabase/supabase-js";
import { safeReturnPath } from "@/lib/sharing/return-path";

// Called from the browser, as Google sign-in is, so Supabase's per-address limits apply to each visitor, not to the app's server.
type Auth = Pick<SupabaseClient["auth"], "signInWithOtp" | "verifyOtp">;

export type SignInError = "emailInvalid" | "emailSendFailed" | "codeWrong";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Asks for a sign-in email; Papelito's hook writes it in `locale`. Only `next` and `lang` of the address it carries are used. */
export async function requestSignInEmail(auth: Auth, email: string, { origin, locale, returnTo }: { origin: string; locale: string; returnTo?: string }): Promise<{ error?: SignInError }> {
  const address = email.trim();
  if (address.length > 254 || !EMAIL.test(address)) return { error: "emailInvalid" };
  const confirm = new URL("/auth/confirm", origin);
  confirm.search = new URLSearchParams({ next: safeReturnPath(returnTo), lang: locale }).toString();
  const { error } = await auth.signInWithOtp({ email: address, options: { emailRedirectTo: confirm.href, shouldCreateUser: true } });
  return error ? { error: "emailSendFailed" } : {};
}

/** The 6-digit code from the email; signs in where it is typed, such as the installed app. Gives where to go next. */
export async function verifySignInCode(auth: Auth, email: string, code: string, returnTo?: string): Promise<{ error?: SignInError; next?: string }> {
  const token = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(token)) return { error: "codeWrong" };
  const { error } = await auth.verifyOtp({ email: email.trim(), token, type: "email" });
  return error ? { error: "codeWrong" } : { next: safeReturnPath(returnTo) };
}
