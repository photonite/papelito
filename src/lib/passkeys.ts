import type { SupabaseClient } from "@supabase/supabase-js";

type Auth = SupabaseClient["auth"];

/** A passkey's name, from the browser and system that added it: "Chrome on macOS". */
export function deviceName(ua: string) {
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const system = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "";
  return system ? `${browser} on ${system}` : browser;
}

/** Whether a passkey error is the person closing the prompt, which needs no message. */
export function isCancel(error: unknown) {
  const e = error as { code?: string; name?: string; cause?: { name?: string } } | null;
  return e?.code === "ERROR_CEREMONY_ABORTED" || e?.name === "NotAllowedError" || e?.cause?.name === "NotAllowedError" || e?.cause?.name === "AbortError";
}

/** Whether the server turned a passkey down, as opposed to the browser failing before it got there. */
export function isRefusal(error: unknown) {
  return typeof (error as { status?: unknown } | null)?.status === "number";
}

/**
 * Proves it is the person, with a passkey, without signing out: a fresh passkey sign-in in the same browser.
 * A passkey of another account would quietly switch to that account, so that ends signed out.
 */
export async function confirmWithPasskey(auth: Auth): Promise<"ok" | "cancelled" | "failed" | "otherAccount"> {
  const before = (await auth.getUser()).data.user?.id;
  const { data, error } = await auth.signInWithPasskey();
  if (error) return isCancel(error) ? "cancelled" : "failed";
  if (!before || data.user?.id !== before) {
    await auth.signOut();
    return "otherAccount";
  }
  return "ok";
}

/**
 * Sends a sign-in code to the account's own email, to prove a recent sign-in without leaving the page.
 * `confirm` makes that email carry the code alone, without a sign-in button.
 */
export async function sendConfirmCode(auth: Auth, email: string, { origin, locale }: { origin: string; locale: string }): Promise<"sent" | "tooSoon" | "failed"> {
  const confirm = new URL("/auth/confirm", origin);
  confirm.search = new URLSearchParams({ confirm: "1", lang: locale }).toString();
  const { error } = await auth.signInWithOtp({ email, options: { emailRedirectTo: confirm.href, shouldCreateUser: false } });
  if (!error) return "sent";
  return (error as { status?: number }).status === 429 ? "tooSoon" : "failed";
}

/** Signs in again with that code: a new session for the same person, which counts as a sign-in just now. */
export async function confirmWithCode(auth: Auth, email: string, code: string): Promise<"ok" | "wrong" | "otherAccount"> {
  const token = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(token)) return "wrong";
  const before = (await auth.getUser()).data.user?.id;
  const { data, error } = await auth.verifyOtp({ email, token, type: "email" });
  if (error) return "wrong";
  // Only if the account email moved to someone else in between.
  if (!before || data.user?.id !== before) {
    await auth.signOut();
    return "otherAccount";
  }
  return "ok";
}
