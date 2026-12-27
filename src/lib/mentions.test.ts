import { describe, expect, test } from "vitest";
import { mentionPieces, mentionText, mentionsIn, shownLength, type Resolved } from "./mentions";

const U = "11111111-1111-4111-8111-111111111111";
const C = "22222222-2222-4222-8222-222222222222";
const I = "33333333-3333-4333-8333-333333333333";
const t = (key: string) => ({ invitedPerson: "invited person", someone: "someone", privateCard: "private card", deletedCard: "deleted card" })[key] ?? key;

describe("mentions", () => {
  test("finds each kind and keeps the text around them", () => {
    expect(mentionPieces(`hi @[u:${U}], see #[c:${C}]!`)).toEqual([
      { type: "text", text: "hi " },
      { type: "mention", mention: { kind: "u", id: U } },
      { type: "text", text: ", see " },
      { type: "mention", mention: { kind: "c", id: C } },
      { type: "text", text: "!" },
    ]);
  });

  test("adjacent mentions", () => {
    expect(mentionsIn(`@[u:${U}]@[i:${I}]`)).toEqual([{ kind: "u", id: U }, { kind: "i", id: I }]);
  });

  test("malformed tokens stay text", () => {
    for (const text of [`@[c:${U}]`, `#[u:${C}]`, "@[u:not-a-uuid]", "@[u:AAAAAAAA-1111-4111-8111-111111111111]", `@[u:${U}`, "@Dana"]) {
      expect(mentionPieces(text)).toEqual([{ type: "text", text }]);
    }
  });

  test("right-to-left text around a mention", () => {
    expect(mentionText(`مرحبا @[u:${U}] شكرا`, { [`u:${U}`]: { state: "person", name: "دانا", avatar: null, userId: U } }, t)).toBe("مرحبا @دانا شكرا");
  });

  test("counts each mention as one character", () => {
    expect(shownLength(`ab @[u:${U}] #[c:${C}]`)).toBe(6);
    expect(shownLength("@[u:nope]")).toBe(9);
  });

  test("text as each reader sees it", () => {
    const resolved: Resolved = {
      [`u:${U}`]: { state: "person", name: "Dana", avatar: null, userId: U },
      [`c:${C}`]: { state: "private" },
      [`i:${I}`]: { state: "invited", email: null },
    };
    expect(mentionText(`@[u:${U}] @[i:${I}] #[c:${C}]`, resolved, t)).toBe("@Dana @invited person #private card");
    expect(mentionText(`@[u:${U}] #[c:${C}]`, {}, t)).toBe("@someone #private card");
  });
});
