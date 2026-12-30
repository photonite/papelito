"use server";

import { requireUser } from "@/lib/auth";
import { choiceValue, parseChoice } from "@/lib/avatars";

/** Keep the avatar a person chose; the database carries it to their profile, where everyone sees it. */
export async function saveAvatar(value: unknown): Promise<{ error?: "saveFailed" }> {
  const choice = parseChoice(value);
  if (!choice) return { error: "saveFailed" };
  const { supabase } = await requireUser();
  const { error } = await supabase.auth.updateUser({ data: { papelito_avatar: choiceValue(choice) } });
  return error ? { error: "saveFailed" } : {};
}
