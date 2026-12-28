import { sendNotification, WebPushError } from "web-push";
import { describeNotification, type NotificationKind } from "./copy";
import type { EmailDetails } from "./email";
import { localesOf, systemClient } from "./send";
import { translatorFor } from "@/i18n/translate";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { mentionText } from "@/lib/mentions";
import { isPushService } from "./push-service";

type Device = { endpoint: string; p256dh: string; auth: string };
type Claimed = {
  id: number; user_id: string; kind: NotificationKind; actor_name: string; todo_id: string | null; board_id: string | null;
  todo_title: string; unread: number; devices: Device[] | null; details: EmailDetails | null;
};
/** What the service worker shows. */
export type PushPayload = { title: string; body: string; url: string; tag: string; unread: number };

const short = (s: string, max: number) => ([...s].length > max ? `${[...s].slice(0, max).join("").trimEnd()}…` : s);
/** Past this many todos or boards at once, a person gets one push instead of one each. */
const BURST = 3;

/** The pushes for one person's claimed notifications. */
export function pushesFor(all: Claimed[], locale = DEFAULT_LOCALE): { ids: number[]; payload: PushPayload }[] {
  const t = translatorFor(locale, "notifications");
  const unread = Math.max(...all.map((r) => r.unread));
  // A reminder is never folded into a summary, nor replaces another push about its card.
  const reminders = all.filter((r) => r.kind === "reminder").map((r) => ({
    ids: [r.id],
    payload: { title: short(describeNotification(r, t), 120), body: "", url: r.todo_id ? `/t/${r.todo_id}?from=push` : "/?notifications", tag: `reminder-${r.id}`, unread },
  }));
  const rows = all.filter((r) => r.kind !== "reminder");
  const targets = new Set(rows.map((r) => r.todo_id ?? r.board_id));
  if (targets.size > BURST) {
    const actors = [...new Set(rows.map((r) => r.actor_name))];
    const who = actors.length === 1 ? actors[0] : actors.length === 2 ? t("twoNames", { a: actors[0], b: actors[1] }) : t("manyNames", { a: actors[0], count: actors.length - 1 });
    return [{ ids: rows.map((r) => r.id), payload: { title: short(t("pushSummary", { who, count: rows.length }), 120), body: "", url: "/?notifications", tag: "summary", unread } }, ...reminders];
  }
  return [...reminders, ...rows.map((r) => {
    const d = r.details ?? {};
    // The latest text there is: the newest comment, or the one with the mention.
    const said = d.comments?.at(-1)?.body;
    const body = said ? mentionText(said, d.mentions ?? {}, translatorFor(locale, "mentions")) : "";
    const url = r.todo_id ? `/t/${r.todo_id}?from=push` : r.board_id ? `/b/${r.board_id}?from=push` : "/?notifications";
    return {
      ids: [r.id],
      payload: { title: short(describeNotification(r, t), 120), body: short(body.replace(/\s+/g, " ").trim(), 160), url, tag: r.todo_id ?? r.board_id ?? `n${r.id}`, unread },
    };
  })];
}

/**
 * Pushes the notifications that are due to every device their addressee turned on. Each notification
 * is tried once; one that reached a device has its email moved an hour later, one that reached none
 * is emailed as usual.
 */
export async function sendDuePushes() {
  const supabase = systemClient();
  if (!supabase) return { pushed: 0, pushFailed: 0 };
  const { data, error } = await supabase.rpc("claim_due_pushes");
  if (error) throw new Error(`Couldn't claim pushes: ${error.message}`);
  const claimed = (data ?? []) as Claimed[];
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const { VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  // Without keys nothing is pushed; claiming still happened, so the emails go out as if there were no devices.
  if (!claimed.length || !publicKey || !VAPID_PRIVATE_KEY) return { pushed: 0, pushFailed: 0 };
  const vapidDetails = { subject: VAPID_SUBJECT || process.env.APP_URL || "mailto:noreply@localhost", publicKey, privateKey: VAPID_PRIVATE_KEY };

  const people = new Map<string, Claimed[]>();
  for (const n of claimed) people.set(n.user_id, [...(people.get(n.user_id) ?? []), n]);
  const locales = await localesOf(supabase, [...people.keys()]);

  const delivered: number[] = [];
  const gone = new Set<string>();
  let pushed = 0;
  let failed = 0;
  for (const [user, rows] of people) {
    for (const { ids, payload } of pushesFor(rows, locales.get(user))) {
      let reached = false;
      for (const device of rows[0].devices ?? []) {
        if (gone.has(device.endpoint) || !isPushService(device.endpoint)) continue;
        try {
          await sendNotification({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } }, JSON.stringify(payload), { vapidDetails, TTL: 3600 });
          reached = true;
          pushed++;
        } catch (e) {
          failed++;
          if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) gone.add(device.endpoint);
          else console.error(`notifications ${ids.join(",")}: push failed:`, e instanceof Error ? e.message : e);
        }
      }
      if (reached) delivered.push(...ids);
    }
  }
  for (const endpoint of gone) await supabase.rpc("forget_push_subscription", { p_endpoint: endpoint });
  if (delivered.length) {
    const marked = await supabase.rpc("mark_push_delivered", { p_ids: delivered });
    if (marked.error) console.error("pushes sent but not recorded:", marked.error.message);
  }
  return { pushed, pushFailed: failed };
}
