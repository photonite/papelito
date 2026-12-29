"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { safeReturnPath } from "@/lib/sharing/return-path";
import { NAME_MAX } from "@/lib/user-name";

export async function saveName(name: string, next?: string): Promise<{ error?: "nameRequired" | "nameTooLong" | "nameFailed" }> {
  const value = name.trim();
  if (!value) return { error: "nameRequired" };
  if ([...value].length > NAME_MAX) return { error: "nameTooLong" };
  const { supabase } = await requireUser();
  // Google rewrites full_name on every sign-in; papelito_name is ours alone, so a chosen name stays.
  const { error } = await supabase.auth.updateUser({ data: { papelito_name: value } });
  // A new session token carries the name, so the proxy stops asking for it.
  if (error || (await supabase.auth.refreshSession()).error) return { error: "nameFailed" };
  redirect(safeReturnPath(next));
}
