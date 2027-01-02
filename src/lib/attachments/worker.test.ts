import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ rpc }),
}));

import { processAttachmentTitle, processPendingAttachmentTitles } from "./worker";

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("SUPABASE_SECRET_KEY", "secret");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("attachment title worker", () => {
  test("claims pending rows, stores fetched titles, and counts updated rows", async () => {
    rpc.mockImplementation(async (fn: string) => {
      if (fn === "claim_pending_attachment_titles") {
        return {
          data: [
            { id: "a1", url: "https://example.com/guide", name: "example.com", attempts: 1 },
            { id: "a2", url: "https://example.com/doc.pdf", name: "example.com", attempts: 1 },
            { id: "a3", url: "https://example.com/flaky", name: "example.com", attempts: 1 },
          ],
          error: null,
        };
      }
      if (fn === "complete_attachment_title") return { data: true, error: null };
      return { data: null, error: null };
    });

    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith("/guide")) return { status: "ok" as const, title: "Packing Guide", icon: "data:image/png;base64,iVBORw0KGgo=" };
      if (url.endsWith("/doc.pdf")) return { status: "permanent" as const };
      return { status: "retryable" as const };
    });

    const result = await processPendingAttachmentTitles({ limit: 5, fetcher });
    expect(rpc).toHaveBeenCalledWith("claim_pending_attachment_titles", { p_limit: 5 });
    expect(rpc).toHaveBeenCalledWith("complete_attachment_title", {
      p_id: "a1",
      p_title: "Packing Guide",
      p_status: "done",
      p_icon: "data:image/png;base64,iVBORw0KGgo=",
    });
    expect(rpc).toHaveBeenCalledWith("complete_attachment_title", { p_id: "a2", p_title: null, p_status: "failed" });
    expect(rpc).toHaveBeenCalledWith("complete_attachment_title", { p_id: "a3", p_title: null, p_status: "pending" });
    expect(result).toEqual({ attachmentTitles: 3 });
  });

  test("processAttachmentTitle targets a single attachment id and swallows errors safely", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "temporary db error" } });
    await expect(processAttachmentTitle("a1")).resolves.toBeUndefined();
    expect(rpc).toHaveBeenCalledWith("claim_pending_attachment_titles", { p_limit: 1, p_id: "a1" });
  });

  test("returns zero without calling rpc when system credentials are unset", async () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    expect(await processPendingAttachmentTitles()).toEqual({ attachmentTitles: 0 });
    expect(rpc).not.toHaveBeenCalled();
  });
});
