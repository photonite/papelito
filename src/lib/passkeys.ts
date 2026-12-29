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
