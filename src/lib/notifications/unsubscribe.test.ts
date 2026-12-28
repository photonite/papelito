import { expect, test } from "vitest";
import { readUnsubscribe, unsubscribeQuery } from "./unsubscribe";

const lena = "00000000-0000-0000-0000-0000000000c1";
const sam = "00000000-0000-0000-0000-0000000000c2";
const read = (q: string, secret = "s3cret") => readUnsubscribe(secret, new URLSearchParams(q));

test("a link we made reads back as its person and categories", () => {
  expect(read(unsubscribeQuery("s3cret", lena, ["progress", "comments", "comments"]))).toEqual({ user: lena, categories: ["comments", "progress"] });
});

test("categories that are not emails are left out", () => {
  expect(read(unsubscribeQuery("s3cret", lena, ["invitations", "comments"]))?.categories).toEqual(["comments"]);
});

test("changing the person or the categories is refused", () => {
  const q = new URLSearchParams(unsubscribeQuery("s3cret", lena, ["comments"]));
  q.set("u", sam);
  expect(read(q.toString())).toBeNull();
  q.set("u", lena);
  q.set("c", "comments,for_you");
  expect(read(q.toString())).toBeNull();
});

test("a link signed with another secret, or with none configured, is refused", () => {
  const q = unsubscribeQuery("other", lena, ["comments"]);
  expect(read(q)).toBeNull();
  expect(readUnsubscribe(undefined, new URLSearchParams(unsubscribeQuery("s3cret", lena, ["comments"])))).toBeNull();
});

test("junk is refused", () => {
  expect(read("u=x&c=comments&t=abc")).toBeNull();
  expect(read("")).toBeNull();
  expect(read(`u=${lena}&c=sms&t=abc`)).toBeNull();
});

test("a reminder email unsubscribes from Reminders only", () => {
  const q = new URLSearchParams(unsubscribeQuery("s3cret", "00000000-0000-0000-0000-0000000000d1", ["reminders"]));
  expect(readUnsubscribe("s3cret", q)).toEqual({ user: "00000000-0000-0000-0000-0000000000d1", categories: ["reminders"] });
});
