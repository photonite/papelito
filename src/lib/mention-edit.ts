import type { Translate } from "@/i18n/translate";
import { mentionLabel, mentionPieces, mentionToken, type Resolved } from "./mentions";

/**
 * While a field is edited, a mention is its label, such as `@Dana`, between two invisible separators, the first followed by
 * as many zero-width spaces as its place in `picks` plus one. Only labels the picker put there become mentions again on save,
 * and one whose label was edited goes back to being text. Two people with the same name stay apart by their place.
 */
const MARK = "⁣";
const PLACE = "​";
const MARKED = /⁣(​+)([^⁣]*)⁣/g;

/** A mention the picker put in the field: what it shows, and what is stored for it. */
export type Pick = { label: string; token: string };

/** An address only the owner can mention: the save invites it. Never stored: the server swaps it for the invite. */
export const addressToken = (email: string) => `@[e:${email}]`;

const marked = (label: string, place: number) => `${MARK}${PLACE.repeat(place + 1)}${label}${MARK}`;

/** Stored text as the field shows it, and the mentions in it. */
export function toEditable(stored: string, resolved: Resolved, t: Translate): { text: string; picks: Pick[] } {
  const picks: Pick[] = [];
  const text = mentionPieces(stored).map((p) => {
    if (p.type === "text") return p.text;
    const label = `${p.mention.kind === "c" ? "#" : "@"}${mentionLabel(p.mention, resolved, t)}`;
    picks.push({ label, token: mentionToken(p.mention) });
    return marked(label, picks.length - 1);
  }).join("");
  return { text, picks };
}

/** The field's text as it is stored. */
export const toStored = (text: string, picks: readonly Pick[]) =>
  text
    .replace(MARKED, (whole, place: string, label: string) => {
      const pick = picks[place.length - 1];
      return pick && pick.label === label ? pick.token : label;
    })
    // A separator left over from a label cut in half, or pasted from elsewhere.
    .replace(/⁣​*/g, "");

/** Puts `pick` in place of `from`..`to`, followed by a space. */
export function insertPick(text: string, from: number, to: number, pick: Pick, picks: Pick[]): { text: string; caret: number } {
  picks.push(pick);
  const put = `${marked(pick.label, picks.length - 1)} `;
  return { text: text.slice(0, from) + put + text.slice(to), caret: from + put.length };
}

/** A sign typed just before the caret, at the start or after a space, and what has been typed after it. */
export function triggerAt(text: string, caret: number): { sign: "@" | "#"; query: string; start: number } | null {
  const match = /(?:^|[\s(])([@#])([^\s@#⁣]{0,30})$/u.exec(text.slice(0, caret));
  if (!match) return null;
  return { sign: match[1] as "@" | "#", query: match[2], start: caret - match[2].length - 1 };
}
