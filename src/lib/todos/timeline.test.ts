import { describe, expect, test } from "vitest";
import type { ActivityRow } from "./activity";
import { timeline, tokenize, unconfirmedPosts, withPendingChanges, type CommentRow } from "./timeline";

const event = (id: number, at: string) => ({ id, created_at: at }) as ActivityRow;
const comment = (id: number, at: string, over: Partial<CommentRow> = {}): CommentRow =>
  ({ id, created_at: at, author_id: "a", author_name: "Sam", body: "hi", edited_at: null, deleted_at: null, ...over });

describe("timeline", () => {
  const keys = (...args: Parameters<typeof timeline>) => timeline(...args).map((i) => i.key);
  test("merges oldest first, whatever order the rows come in", () => {
    expect(keys([event(2, "2026-01-03"), event(1, "2026-01-01")], [comment(1, "2026-01-02")])).toEqual(["e1", "c1", "e2"]);
  });
  test("ties put events first, then go by id", () => {
    const t = "2026-01-01T10:00:00Z";
    expect(keys([event(9, t), event(3, t)], [comment(5, t), comment(2, t)])).toEqual(["e3", "e9", "c2", "c5"]);
  });
  test("leaves deleted comments out", () => {
    expect(keys([], [comment(1, "2026-01-01", { deleted_at: "2026-01-02", body: null }), comment(2, "2026-01-01")])).toEqual(["c2"]);
  });
});

describe("tokenize", () => {
  const link = (address: string) => ({ type: "link", text: address, href: new URL(address).href });
  test("plain text", () => {
    expect(tokenize("which day?")).toEqual([{ type: "text", text: "which day?" }]);
  });
  test("an address among text", () => {
    expect(tokenize("see https://example.com/menu ok")).toEqual([{ type: "text", text: "see " }, link("https://example.com/menu"), { type: "text", text: " ok" }]);
  });
  test.each([".", ",", "!", "?", ")", "...", "?)"])("trailing %s is not part of the address", (end) => {
    expect(tokenize(`https://example.com/menu${end}`)).toEqual([link("https://example.com/menu"), { type: "text", text: end }]);
  });
  test("a bracket the address opened stays", () => {
    expect(tokenize("https://en.wikipedia.org/wiki/Paper_(material)")).toEqual([link("https://en.wikipedia.org/wiki/Paper_(material)")]);
  });
  test.each(["javascript:alert(1)", "data:text/html,hi", "<img src=x onerror=alert(1)>", "ftp://example.com", "https://"])("%s is text", (body) => {
    expect(tokenize(body)).toEqual([{ type: "text", text: body }]);
  });
  test.each([
    ["https://docs.google.com/document/d/abc/edit", "Google Doc"],
    ["https://docs.google.com/spreadsheets/d/abc", "Google Sheet"],
    ["https://docs.google.com/presentation/d/abc", "Google Slides"],
    ["https://drive.google.com/file/d/abc", "Google Drive"],
  ])("%s is a %s chip", (href, label) => {
    expect(tokenize(href)).toEqual([{ type: "file", label, href }]);
  });
  test.each([
    "https://docs.google.com.example.net/spreadsheets/x",
    "https://docs.google.com@example.net/spreadsheets/x",
    "https://notdrive.google.com/file",
    "http://docs.google.com/document/d/abc",
    "https://docs.google.com/forms/d/abc",
  ])("%s is an ordinary link", (address) => {
    expect(tokenize(address)).toEqual([link(address)]);
  });
});

describe("comments being saved", () => {
  const c = (id: number, body: string, author = "lena"): CommentRow =>
    ({ id, author_id: author, author_name: author, body, created_at: "2026-12-16T10:00:00Z", edited_at: null, deleted_at: null });

  test("a post stays drawn until a newer comment of its author with its text is there, one comment per post", () => {
    const posts = [{ id: 1, text: "hi", after: 3 }, { id: 2, text: "hi", after: 3 }, { id: 3, text: "later", after: 3 }];
    expect(unconfirmedPosts(posts, [c(2, "hi"), c(3, "x")], "lena")).toEqual(posts);
    expect(unconfirmedPosts(posts, [c(2, "hi"), c(4, "hi")], "lena").map((p) => p.id)).toEqual([2, 3]);
    expect(unconfirmedPosts(posts, [c(4, "hi"), c(5, "hi"), c(6, "later")], "lena")).toEqual([]);
    expect(unconfirmedPosts(posts, [c(4, "hi", "sam")], "lena")).toEqual(posts);
  });

  test("edits being saved show their text, and deletes being saved are left out", () => {
    const rows = withPendingChanges([c(1, "old"), c(2, "gone"), c(3, "same")], new Map([[1, "new"]]), new Set([2]));
    expect(rows.map((r) => [r.id, r.body])).toEqual([[1, "new"], [3, "same"]]);
  });
});
