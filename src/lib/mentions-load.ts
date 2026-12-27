import type { createClient } from "@/lib/supabase/server";
import { mentionsIn, type Resolved } from "./mentions";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** What the mentions in these cards' texts show the signed-in person. Asks only when some text has one. */
export async function loadMentions(supabase: Supabase, texts: { id: string; text: string | null | undefined }[]): Promise<Resolved> {
  const ids = [...new Set(texts.filter((x) => mentionsIn(x.text).length).map((x) => x.id))];
  if (!ids.length) return {};
  const { data, error } = await supabase.rpc("resolve_mentions", { p_todo_ids: ids });
  // Unresolved mentions read as "someone" or "private card", which reveals nothing.
  return error ? {} : (data as Resolved);
}
