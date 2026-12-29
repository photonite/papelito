import { describe, expect, test } from "vitest";
import { describeNotification, type NotificationKind } from "./copy";
import { renderEmail, renderGroupedEmail } from "./email";
import { translatorFor } from "@/i18n/translate";

const kinds: [NotificationKind, string][] = [
  ["accepted", "Sam joined “book the flights”"],
  ["invite_declined", "Sam declined your invite to “book the flights”"],
  ["started", "Sam started working on “book the flights”"],
  ["done_by_recipient", "Sam finished “book the flights”"],
  ["reopened_by_recipient", "Sam reopened “book the flights”"],
  ["done_by_owner", "Sam marked “book the flights” as done"],
  ["reopened_by_owner", "Sam reopened “book the flights”"],
  ["revoked", "Sam stopped sharing “book the flights” with you"],
  ["deleted", "Sam deleted “book the flights”"],
  ["subtask_added", "Sam added the subtask “book the flights”"],
  ["assigned", "Sam gave you “book the flights”"],
  ["attached", "Sam attached a file to “book the flights”"],
  ["reminder", "Reminder: “book the flights”"],
];

test.each(kinds)("copy for %s", (kind, expected) => {
  expect(describeNotification({ kind, actor_name: "Sam", todo_title: "book the flights" }, translatorFor("en", "notifications"))).toBe(expected);
});

describe.each(["invite_declined", "done_by_recipient", "reopened_by_owner", "done_by_owner", "assigned"] as const)("email for %s", (kind) => {
  const n = { kind, actor_name: "Sam", todo_id: "todo-1", todo_title: "book the flights" };

  test("contains the actor, title and app link", () => {
    const mail = renderEmail(n, "http://localhost:3100");
    for (const part of [mail.text, mail.html]) {
      expect(part).toContain("Sam");
      expect(part).toContain("book the flights");
      expect(part).toContain("http://localhost:3100/t/todo-1");
    }
  });

  test("escapes HTML in titles and names", () => {
    const mail = renderEmail({ kind, todo_id: "todo-1", actor_name: "<b>Sam</b>", todo_title: '<img src=x onerror="alert(1)">' }, "http://x");
    expect(mail.html).not.toContain("<img src=x");
    expect(mail.html).not.toContain("<b>");
    expect(mail.html).toContain("&lt;img");
  });

  test("keeps line breaks out of the subject", () => {
    expect(renderEmail({ ...n, todo_title: "a\r\nBcc: x@evil.test" }, "http://x").subject).not.toMatch(/[\r\n]/);
  });

  test("shows the description, due date and subtasks", () => {
    const mail = renderEmail({ ...n, details: { description: "direct if possible", due_date: "2027-06-12", subtasks: [{ title: "passports", done: true }, { title: "seats", done: false }], subtask_count: 7 } }, "http://x");
    for (const part of [mail.text, mail.html]) {
      for (const bit of ["direct if possible", "Due ", "passports", "seats", "and 5 more"]) expect(part).toContain(bit);
    }
    expect(mail.text).toContain("[x] passports");
    expect(mail.text).toContain("[ ] seats");
  });
});

describe("email content per kind", () => {
  const mail = (kind: NotificationKind, details = {}) => renderEmail({ kind, actor_name: "Sam", todo_id: "t1", todo_title: "trip", details }, "http://app");
  test.each([
    ["assigned", ["Take a look: http://app/t/t1\n", "Start it: http://app/t/t1?do=start"], "pin"],
    ["done_by_recipient", ["Take a look: http://app/t/t1\n", "Reopen: http://app/t/t1?do=reopen"], "tick"],
    ["reopened_by_owner", ["Open card: http://app/t/t1\n", "Mark done: http://app/t/t1?do=done"], undefined],
    ["commented", ["Reply: http://app/t/t1?do=reply"], undefined],
    ["invite_declined", ["Invite someone else: http://app/t/t1?do=share"], undefined],
  ] as const)("%s", (kind, links, picture) => {
    const m = mail(kind);
    for (const link of links) expect(m.text).toContain(link);
    expect(m.attachments.map((a) => a.cid)).toEqual(["mark@papelito", ...(picture ? [`${picture}@papelito`] : [])]);
    expect(m.html).not.toMatch(/src="http/);
  });

  test("the header carries the mark as an attached image beside the name in text", () => {
    const m = mail("commented");
    expect(m.html).toContain('<img src="cid:mark@papelito" width="28" height="28" alt=""');
    expect(m.html).toContain("Papelito</span>");
    const png = m.attachments.find((a) => a.cid === "mark@papelito")! as { content: Buffer; contentDisposition: string };
    expect(png.contentDisposition).toBe("inline");
    // A real PNG, and small enough not to weigh on every mail.
    expect([...png.content.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(png.content.length).toBeLessThan(5_000);
  });

  test("a finished subtask points at its parent", () => {
    const m = mail("done_by_recipient", { parent: { id: "p1", title: "the wedding" } });
    expect(m.text).toContain("See what’s left: http://app/t/p1");
    expect(m.text).toContain("part of: the wedding");
    expect(m.text).not.toContain("do=reopen");
  });

  test("an assignment already started doesn't offer to start it", () => {
    expect(mail("assigned", { status: "in_progress" }).text).not.toContain("do=start");
  });

  test("uses the todo's color", () => {
    expect(mail("assigned", { color: "blue" }).html).toContain("#cde5f7");
  });

  test("shows comment text, without markup or links", () => {
    const m = mail("commented", { comments: [{ author: "Sam", body: "see <b>this</b> at https://evil.test/x" }] });
    expect(m.text).toContain("Sam: see <b>this</b>");
    expect(m.html).toContain("&lt;b&gt;this");
    for (const part of [m.text, m.html]) expect(part).not.toContain("https://evil.test");
  });

  test("shows each comment's author as their Google photo or their attached animal", async () => {
    const photo = "https://lh3.googleusercontent.com/a/sam";
    const m = mail("commented", {
      comments: [
        { author: "Sam", avatar: photo, body: "one" },
        { author: "Mia", avatar: "origami:7", body: "two" },
        { author: "Mia", avatar: "origami:7", body: "three" },
        { author: "Jo", avatar: "https://evil.test/jo.png", body: "four" },
      ],
    });
    expect(m.html).toContain(`<img src="${photo}" width="32"`);
    expect(m.html.match(/src="cid:animal-7@papelito"/g)).toHaveLength(2);
    expect(m.html).not.toContain("evil.test");
    expect(m.html).not.toMatch(/src="http(?!s:\/\/lh3\.googleusercontent\.com\/)/);
    const animals = m.attachments.filter((a) => a.cid.startsWith("animal-"));
    // Mia's animal once, and one picked from Jo's name in place of the foreign address.
    expect(animals).toHaveLength(2);
    expect(animals[0]).toMatchObject({ cid: "animal-7@papelito", filename: "animal-7.png", contentDisposition: "inline" });
    const png = await (animals[0].content as import("sharp").Sharp).toBuffer();
    expect([...png.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  test("shortens long text", () => {
    expect(mail("assigned", { description: "a".repeat(900) }).text).toContain(`${"a".repeat(400)}…`);
  });
});

describe("comment notifications", () => {
  const line = (count: number, names: string[]) =>
    renderEmail({ kind: "commented", actor_name: names.at(-1)!, actor_names: names, comment_count: count, todo_title: "trip", todo_id: "t1" }, "http://app").subject;
  test.each([
    [1, ["Sam"], "Sam commented on “trip”"],
    [2, ["Sam"], "Sam left 2 comments on “trip”"],
    [3, ["Sam", "Mia"], "Sam and Mia left 3 comments on “trip”"],
    [4, ["Sam", "Mia", "Jo"], "Sam and 2 others left 4 comments on “trip”"],
    [1, ["Sam", "Mia"], "Mia commented on “trip”"],
  ])("%i from %j", (count, names, expected) => {
    expect(line(count, names)).toBe(expected);
  });
});

test("a mention email writes mentions out as the recipient sees them, and never their ids", () => {
  const U = "11111111-1111-4111-8111-111111111111";
  const C = "22222222-2222-4222-8222-222222222222";
  const mail = renderEmail({
    kind: "mentioned", todo_id: "todo-1", actor_name: "Sam", todo_title: "trip",
    details: {
      description: `bring #[c:${C}]`,
      comments: [{ author: "Sam", body: `@[u:${U}] can you check?` }],
      mentions: { [`u:${U}`]: { state: "person", name: "Mia", avatar: null, userId: U }, [`c:${C}`]: { state: "private" } },
    },
  }, "http://x");
  expect(mail.subject).toBe("Sam mentioned you in “trip”");
  expect(mail.text).toContain("Mia");
  expect(mail.text).toContain("private card");
  expect(mail.text + mail.html).not.toContain(U);
  expect(mail.text + mail.html).not.toContain(C);
});

describe("grouped email", () => {
  const n = (id: number, kind: NotificationKind, todo: string, actor = "Sam", extra = {}) => ({ id, kind, actor_name: actor, todo_id: todo, todo_title: `card ${todo}`, ...extra });

  test("one notification looks exactly as when sent alone", () => {
    const one = n(1, "done_by_recipient", "t1");
    expect(renderGroupedEmail([one], "http://app")).toEqual(renderEmail(one, "http://app"));
  });

  test("the same thing by the same person on several cards is one line, a link per card, and no Reopen", () => {
    const mail = renderGroupedEmail(
      [n(1, "done_by_recipient", "t1"), n(2, "done_by_recipient", "t2"), n(3, "done_by_recipient", "t3"), n(4, "mentioned", "t2", "Mia", { details: { comments: [{ author: "Mia", body: "can you check?" }] } })],
      "http://app",
    );
    expect(mail.subject).toBe("Mia and Sam: 4 updates in Papelito");
    expect(mail.text.match(/Sam finished/g)).toHaveLength(1);
    expect(mail.text).toContain("and on 2 more cards");
    for (const t of ["t1", "t2", "t3"]) expect(mail.html).toContain(`http://app/t/${t}"`);
    expect(mail.html).not.toContain("?do=reopen");
    expect(mail.text).toContain("can you check?");
    // newest first: Mia's mention comes before Sam's line
    expect(mail.text.indexOf("Mia mentioned")).toBeLessThan(mail.text.indexOf("Sam finished"));
  });

  test("several things on one card share its note", () => {
    const mail = renderGroupedEmail([n(1, "done_by_recipient", "t1"), n(2, "commented", "t1", "Mia", { comment_count: 3, actor_names: ["Mia"] })], "http://app");
    expect(mail.text.match(/\[x\]|\[ \] card t1/g)).toHaveLength(1);
    expect(mail.text).toContain("Mia left 3 comments");
  });

  test("an unsubscribe link goes under the footer", () => {
    const mail = renderGroupedEmail([n(1, "done_by_recipient", "t1"), n(2, "done_by_recipient", "t2")], "http://app", "en", "http://app/unsubscribe?x");
    expect(mail.text).toContain("Stop emails like this: http://app/unsubscribe?x");
    expect(renderEmail(n(1, "assigned", "t1"), "http://app", "en", "http://app/unsubscribe?y").html).toContain("http://app/unsubscribe?y");
  });

  test("keeps line breaks out of the subject", () => {
    expect(renderGroupedEmail([n(1, "done_by_recipient", "t1", "a\r\nBcc: x"), n(2, "done_by_recipient", "t2")], "http://x").subject).not.toMatch(/[\r\n]/);
  });
});

describe("reminder emails", () => {
  const reminder = { kind: "reminder" as const, actor_name: "", todo_id: "t1", todo_title: "book flights", details: { due_date: "2027-01-12" } };
  test("say it is a reminder, link the card, show it, and say why it came", () => {
    const mail = renderEmail(reminder, "https://app.test");
    expect(mail.subject).toBe("Reminder: “book flights”");
    expect(mail.html).toContain("https://app.test/t/t1");
    expect(mail.text).toContain("set this reminder");
    expect(mail.text).not.toContain("on this card in");
  });
  test("in Spanish", () => {
    expect(renderEmail(reminder, "https://app.test", "es").subject).toBe("Recordatorio: “book flights”");
  });
  test("an email of reminders only names no one", () => {
    const mail = renderGroupedEmail([{ ...reminder, id: 1 }, { ...reminder, id: 2, todo_id: "t2", todo_title: "pack" }], "https://app.test");
    expect(mail.subject).toBe("2 reminders in Papelito");
  });
  test("with other news, it names the people who acted", () => {
    const mail = renderGroupedEmail([{ ...reminder, id: 1 }, { kind: "done_by_recipient", actor_name: "Sam", todo_id: "t2", todo_title: "pack", id: 2 }], "https://app.test");
    expect(mail.subject).toBe("Sam: 2 updates in Papelito");
  });
});
