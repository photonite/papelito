import type { requireUser } from "@/lib/auth";
import { hashToken, newToken } from "@/lib/sharing/token";

type Actor = Awaited<ReturnType<typeof requireUser>>;

/** An invite a mention made. Its email goes out only when the save's toast ends, so Undo can take it back unsent. */
export type MentionInvite = { todoId: string; inviteId: string; token: string; email: string };

/** Withdraws the invites a save made, when the save itself didn't go through. */
export async function takeBack(supabase: Actor["supabase"], invites: MentionInvite[]) {
  for (const invite of invites) await supabase.rpc("withdraw_invite", { p_invite_id: invite.inviteId });
}

const ADDRESS = /@\[e:([^\]\s]{3,254})\]/g;
const emailPattern = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

/**
 * Swaps each address the owner mentioned for its invite, inviting it if it isn't yet, or for the person if they are on the
 * card already. Only the owner can invite, which the database checks: anyone else gets `false`.
 */
export async function inviteMentioned(supabase: Actor["supabase"], todoId: string, text: string): Promise<{ text: string; invites: MentionInvite[] } | false> {
  const emails = [...new Set([...text.matchAll(ADDRESS)].map((m) => m[1]))];
  if (!emails.length) return { text, invites: [] };
  const tokens = new Map<string, string>();
  const invites: MentionInvite[] = [];
  // One address that can't be mentioned fails the save, so the invites made before it are taken back.
  const fail = async () => {
    await takeBack(supabase, invites);
    return false as const;
  };
  for (const email of emails) {
    if (!emailPattern.test(email)) return fail();
    const token = newToken();
    const { data, error } = await supabase.rpc("mention_invite", { p_todo_id: todoId, p_email: email, p_token_hash: hashToken(token) });
    const found = data as { status: string; id: string | null } | null;
    if (error || !found?.id) return fail();
    tokens.set(email, found.status === "member" ? `@[u:${found.id}]` : `@[i:${found.id}]`);
    if (found.status === "created") invites.push({ todoId, inviteId: found.id, token, email });
  }
  return { text: text.replace(ADDRESS, (_, email: string) => tokens.get(email)!), invites };
}
