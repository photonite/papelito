import { addressToken, type Pick } from "./mention-edit";
import { mentionToken } from "./mentions";
import { mergeSuggestions, type Suggestion } from "./sharing/suggestions";
import { normalize } from "./todos/search";
import type { Color } from "./todos/notes";
import type { Person } from "./todos/view";

/** Whom and what the writer can mention here. */
export type Candidates = {
  /** The people on the card: its owner, members and the members of shared boards it is on. */
  people: Person[];
  /** The cards the writer can open. */
  cards: { id: string; title: string; color: Color }[];
  /** The owner's remembered invite addresses; null for anyone else, who can only mention people on the card. */
  addresses: Suggestion[] | null;
  writerId: string;
  /** The writer's address, for searching their Google contacts. */
  userEmail: string;
};

export type Option = Pick & { key: string; name: string; avatar?: string | null; color?: Color; hint?: string };

const LIMIT = 8;

/** What the list offers after `sign` and the typed `query`: people on the card first, then, for the owner, addresses. */
export function mentionOptions(sign: "@" | "#", query: string, candidates: Candidates, contacts: { name: string | null; email: string }[] = []): Option[] {
  const wanted = normalize(query);
  if (sign === "#")
    return candidates.cards
      .filter((c) => normalize(c.title).includes(wanted))
      .slice(0, LIMIT)
      .map((c) => ({ key: `c:${c.id}`, name: c.title, color: c.color, label: `#${c.title}`, token: mentionToken({ kind: "c", id: c.id }) }));
  const people: Option[] = candidates.people
    .filter((p) => p.id !== candidates.writerId && normalize(p.name).includes(wanted))
    .slice(0, LIMIT)
    .map((p) => ({ key: `u:${p.id}`, name: p.name, avatar: p.avatar, label: `@${p.name}`, token: mentionToken({ kind: "u", id: p.id }) }));
  if (!candidates.addresses || !query) return people;
  const merged = mergeSuggestions(candidates.addresses, query, contacts, LIMIT);
  const addresses: Option[] = [
    ...merged.remembered.map((s) => ({ key: `e:${s.canonical}`, name: s.email, label: `@${s.email}`, token: addressToken(s.email) })),
    ...merged.contacts.map((c) => ({ key: `e:${c.email}`, name: c.name || c.email, hint: c.name ? c.email : undefined, label: `@${c.name || c.email}`, token: addressToken(c.email) })),
  ];
  return [...people, ...addresses].slice(0, LIMIT);
}
