import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";

/** Who is signed in, as their verified session token says. */
export type AuthUser = { id: string; email?: string };

/**
 * Verifies the session's signature, or redirects to sign-in. With the project's asymmetric signing keys this is checked
 * against its published keys, without a call to Supabase Auth.
 */
export async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");
  const user: AuthUser = { id: claims.sub, email: claims.email };
  return { supabase, user };
}
