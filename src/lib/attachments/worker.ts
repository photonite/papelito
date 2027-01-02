import { systemClient } from "@/lib/notifications/send";
import { fetchPageTitle, type TitleFetchResult } from "./fetch-title";

type ClaimedAttachment = {
  id: string;
  url: string;
  name: string;
  attempts: number;
};

type Fetcher = (url: string) => Promise<TitleFetchResult>;

async function resolveClaimed(
  supabase: NonNullable<ReturnType<typeof systemClient>>,
  row: ClaimedAttachment,
  fetcher: Fetcher,
): Promise<boolean> {
  const result = await fetcher(row.url);
  let nextStatus: "pending" | "done" | "failed";
  let title: string | null = null;
  let icon: string | null = null;
  if (result.status === "ok") {
    nextStatus = "done";
    title = result.title;
    icon = result.icon ?? null;
  } else if (result.status === "empty") {
    nextStatus = "done";
    icon = result.icon ?? null;
  } else if (result.status === "retryable") {
    nextStatus = "pending";
  } else {
    nextStatus = "failed";
  }

  const { data, error } = await supabase.rpc("complete_attachment_title", {
    p_id: row.id,
    p_title: title,
    p_status: nextStatus,
    ...(icon !== null && { p_icon: icon }),
  });
  if (error) {
    console.error(`attachment ${row.id}: couldn't store fetched title:`, error.message);
    return false;
  }
  return data === true;
}

/** Claims and resolves pending attachment page titles in bounded batches. */
export async function processPendingAttachmentTitles(
  { limit = 5, id, fetcher = fetchPageTitle }: { limit?: number; id?: string; fetcher?: Fetcher } = {},
): Promise<{ attachmentTitles: number }> {
  const supabase = systemClient();
  if (!supabase) return { attachmentTitles: 0 };

  const args: { p_limit: number; p_id?: string } = { p_limit: limit };
  if (id) args.p_id = id;

  const { data, error } = await supabase.rpc("claim_pending_attachment_titles", args);
  if (error) throw new Error(`Couldn't claim attachment titles: ${error.message}`);
  const rows = (data ?? []) as ClaimedAttachment[];
  if (!rows.length) return { attachmentTitles: 0 };

  const settled = await Promise.allSettled(rows.map((row) => resolveClaimed(supabase, row, fetcher)));
  let updated = 0;
  for (const item of settled) {
    if (item.status === "fulfilled" && item.value) updated++;
    else if (item.status === "rejected") console.error("attachment title worker failed:", item.reason);
  }
  return { attachmentTitles: updated };
}

/** Immediate best-effort worker run invoked from Next.js after() right after saving an attachment. */
export async function processAttachmentTitle(id: string, fetcher: Fetcher = fetchPageTitle): Promise<void> {
  try {
    await processPendingAttachmentTitles({ limit: 1, id, fetcher });
  } catch (e) {
    // Failure here is safe: the periodic scheduler tick will claim and retry the pending row.
    console.error(`attachment ${id}: background title fetch failed:`, e instanceof Error ? e.message : e);
  }
}
