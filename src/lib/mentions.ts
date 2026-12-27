import type { Translate } from "@/i18n/translate";

/**
 * Mentions are stored in descriptions and comments as `@[u:<user id>]`, `@[i:<invite id>]` or `#[c:<card id>]`.
 * Anything that only looks like one stays text. The database parses the same pattern (`private.mentions`).
 */
export type MentionKind = "u" | "i" | "c";
export type Mention = { kind: MentionKind; id: string };
export type MentionPiece = { type: "text"; text: string } | { type: "mention"; mention: Mention };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PATTERN = `@\\[(u|i):(${UUID})\\]|#\\[(c):(${UUID})\\]`;
export const MENTION_MAX = 50;

export const mentionKey = (m: Mention) => `${m.kind}:${m.id}`;
export const mentionToken = (m: Mention) => `${m.kind === "c" ? "#" : "@"}[${m.kind}:${m.id}]`;

export function mentionPieces(text: string): MentionPiece[] {
  const pieces: MentionPiece[] = [];
  let at = 0;
  for (const match of text.matchAll(new RegExp(PATTERN, "g"))) {
    if (match.index > at) pieces.push({ type: "text", text: text.slice(at, match.index) });
    pieces.push({ type: "mention", mention: { kind: (match[1] ?? match[3]) as MentionKind, id: match[2] ?? match[4] } });
    at = match.index + match[0].length;
  }
  if (at < text.length) pieces.push({ type: "text", text: text.slice(at) });
  return pieces;
}

export const mentionsIn = (text: string | null | undefined): Mention[] =>
  text ? mentionPieces(text).flatMap((p) => (p.type === "mention" ? [p.mention] : [])) : [];

/** The length a limit counts: each mention is one character. */
export const MENTION_PATTERN = new RegExp(PATTERN, "g");
export const shownLength = (text: string) => [...text.replace(MENTION_PATTERN, "x")].length;

/** What a mention shows a reader, as `resolve_mentions` worked it out for them. */
export type Shown =
  | { state: "person"; name: string; avatar: string | null; userId: string }
  | { state: "invited"; email: string | null }
  | { state: "gone" }
  | { state: "card"; title: string; color: string | null }
  | { state: "private" }
  | { state: "deleted" };
export type Resolved = Record<string, Shown>;

/** The words of a mention, without its sign. `t` is the "mentions" messages. */
export function mentionLabel(m: Mention, resolved: Resolved, t: Translate): string {
  const shown = resolved[mentionKey(m)];
  switch (shown?.state) {
    case "person": return shown.name;
    case "invited": return shown.email ?? t("invitedPerson");
    case "card": return shown.title;
    case "private": return t("privateCard");
    case "deleted": return t("deletedCard");
    // Not resolved yet, or no longer there.
    default: return m.kind === "c" ? t("privateCard") : t("someone");
  }
}

/** The text with each mention as the reader sees it, for email, export, search and history. */
export const mentionText = (text: string, resolved: Resolved, t: Translate) =>
  mentionPieces(text).map((p) => (p.type === "text" ? p.text : `${p.mention.kind === "c" ? "#" : "@"}${mentionLabel(p.mention, resolved, t)}`)).join("");
