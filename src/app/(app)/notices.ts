import type { createClient } from "@/lib/supabase/server";
import { getTranslations } from "next-intl/server";
import type { Notification } from "@/lib/notifications/copy";
import { mentionText } from "@/lib/mentions";
import { loadMentions } from "@/lib/mentions-load";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** The notifications as the bell shows them: with the photo of who acted, and the start of the latest comment the viewer can still read. */
export async function buildNotices(
  supabase: Supabase,
  userId: string,
  rows: Notification[],
  profiles: { display_name: string; avatar_url: string | null }[],
) {
  // Read as the viewer, so a comment that was deleted or is no longer theirs to see has no preview.
  const commented = rows.filter((n) => n.kind === "commented" && n.todo_id);
  const previews = new Map<string, string>();
  if (commented.length) {
    const latest = await supabase
      .from("todo_entries")
      .select("todo_id, body")
      .in("todo_id", [...new Set(commented.map((n) => n.todo_id!))])
      .is("deleted_at", null)
      .not("body", "is", null)
      .neq("author_id", userId)
      .order("id", { ascending: false })
      .limit(100);
    const rows = (latest.data ?? []) as { todo_id: string; body: string }[];
    // Mentions are written out as the viewer sees them before the text is cut, so no mention is cut in half.
    const mentions = await loadMentions(supabase, rows.map((e) => ({ id: e.todo_id, text: e.body })));
    const tm = await getTranslations("mentions");
    for (const e of rows) if (!previews.has(e.todo_id)) previews.set(e.todo_id, mentionText(e.body, mentions, tm).slice(0, 140));
  }
  // A notification keeps the name of who acted. Their photo comes from the profile with that name, if it can only be one person.
  const photos = new Map<string, string | null>();
  for (const p of profiles) photos.set(p.display_name, photos.has(p.display_name) ? null : p.avatar_url);
  return rows.map((n) => ({
    ...n,
    avatar: photos.get(n.actor_name) ?? undefined,
    preview: n.kind === "commented" && n.todo_id ? previews.get(n.todo_id) : undefined,
  }));
}
