import { afterEach, expect, test, vi } from "vitest";
import { attachmentDraft, attachmentLabel, saveAttachment, type AttachmentDraft } from "./attachment-client";

const pastedDraft: AttachmentDraft = {
  kind: "attachment", todo: "c0762fba-56b4-4f4f-9ada-ae9915650cf0", name: "", url: "https://example.test/a", source: "link",
};
const driveDraft: AttachmentDraft = {
  kind: "attachment", todo: "c0762fba-56b4-4f4f-9ada-ae9915650cf0", name: "Q4 Plan", url: "https://docs.google.com/document/d/abc/edit", source: "drive",
};
const errors = { authentication: "sign in", rejected: "rejected" };

afterEach(() => vi.unstubAllGlobals());

test("recovers attachment drafts and validates todo ids", () => {
  expect(attachmentDraft(pastedDraft)).toEqual(pastedDraft);
  expect(attachmentDraft(driveDraft)).toEqual(driveDraft);
  expect(attachmentDraft({ ...pastedDraft, todo: "invalid" })).toBeNull();
});

test("derives display labels from hostname for pasted links and name for Drive picks", () => {
  expect(attachmentLabel("https://example.test/guide", "Ignored", false)).toBe("example.test");
  expect(attachmentLabel("https://docs.google.com/document/d/abc/edit", "Q4 Plan", true)).toBe("Q4 Plan");
  expect(attachmentLabel("not-a-url")).toBe("not-a-url");
});

test("sends only the address for pasted links and retains validation failures", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ error: "Invalid URL" }));
  vi.stubGlobal("fetch", fetch);
  expect(await saveAttachment(pastedDraft, "token", "en", errors)).toEqual({ status: "failed", error: "Invalid URL" });
  expect(fetch.mock.calls[0][1].body.get("address")).toBe("https://example.test/a");
  expect(fetch.mock.calls[0][1].body.get("name")).toBeNull();
  expect(fetch.mock.calls[0][1].body.get("source")).toBeNull();
  expect(fetch.mock.calls[0][1].credentials).toBe("same-origin");
});

test("sends source=drive and name for Drive picks", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({}));
  vi.stubGlobal("fetch", fetch);
  expect(await saveAttachment(driveDraft, "token", "en", errors)).toEqual({ status: "succeeded", value: undefined });
  expect(fetch.mock.calls[0][1].body.get("address")).toBe("https://docs.google.com/document/d/abc/edit");
  expect(fetch.mock.calls[0][1].body.get("source")).toBe("drive");
  expect(fetch.mock.calls[0][1].body.get("name")).toBe("Q4 Plan");
});
