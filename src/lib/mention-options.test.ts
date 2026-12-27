import { expect, test } from "vitest";
import { mentionOptions, type Candidates } from "./mention-options";

const people = [
  { id: "lena", name: "Lena", avatar: null },
  { id: "sam", name: "Sam", avatar: null },
  { id: "ravi", name: "Ravi", avatar: null },
];
const cards = [{ id: "g", title: "Groceries", color: "green" as const }, { id: "t", title: "Trip", color: "blue" as const }];
const member: Candidates = { people, cards, addresses: null, writerId: "sam", userEmail: "sam@example.com" };
const owner: Candidates = { people, cards, addresses: [{ canonical: "dana@example.com", email: "dana@example.com" }], writerId: "lena", userEmail: "lena@example.com" };

test("a member is offered the people on the card, never themself, and no addresses", () => {
  expect(mentionOptions("@", "", member).map((o) => o.name)).toEqual(["Lena", "Ravi"]);
  expect(mentionOptions("@", "da", member)).toEqual([]);
});

test("the owner is offered people on the card first, then remembered addresses and contacts", () => {
  const options = mentionOptions("@", "a", owner, [{ name: "Jo Banks", email: "jo@example.com" }]);
  expect(options.map((o) => o.name)).toEqual(["Sam", "Ravi", "dana@example.com", "Jo Banks"]);
  expect(options.at(-1)!.token).toBe("@[e:jo@example.com]");
});

test("cards match by title, ignoring case and accents", () => {
  expect(mentionOptions("#", "GRO", member).map((o) => o.label)).toEqual(["#Groceries"]);
  expect(mentionOptions("#", "trîp", member).map((o) => o.token)).toEqual(["#[c:t]"]);
});
