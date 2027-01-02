import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  after: vi.fn(),
  processAttachmentTitle: vi.fn(),
  getClaims: vi.fn(),
  rpc: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("@/lib/attachments/worker", () => ({ processAttachmentTitle: mocks.processAttachmentTitle }));
vi.mock("@supabase/supabase-js", async (importOriginal) => ({
  ...await importOriginal<typeof import("@supabase/supabase-js")>(),
  createClient: mocks.createClient,
}));
vi.mock("@/lib/supabase/env", () => ({ supabaseUrl: "https://example.supabase.co", supabaseKey: "test-key" }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { POST } from "./route";

const CARD = "52000000-0000-0000-0000-000000000001";
const ATTACHMENT = "54000000-0000-0000-0000-000000000001";
const params = { params: Promise.resolve({ id: CARD }) };

function request(fields: Record<string, string>) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  return new Request(`https://app.example/api/form-saves/todos/${CARD}/attachments`, {
    method: "POST",
    headers: { host: "app.example", origin: "https://app.example", authorization: "Bearer token", "x-form-locale": "en" },
    body: form,
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "user-1" } }, error: null });
  mocks.rpc.mockResolvedValue({ data: ATTACHMENT, error: null });
  mocks.createClient.mockReturnValue({
    auth: { getClaims: mocks.getClaims },
    rpc: mocks.rpc,
  });
  mocks.processAttachmentTitle.mockResolvedValue(true);
});

it("saves a pasted web link with its host and schedules after() title fetching", async () => {
  const res = await POST(request({ address: "https://example.test/guide" }), params);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({});
  expect(mocks.rpc).toHaveBeenCalledWith("add_attachment", {
    p_todo_id: CARD,
    p_name: "example.test",
    p_url: "https://example.test/guide",
    p_fetch_title: true,
  });
  expect(mocks.after).toHaveBeenCalledTimes(1);
  const callback = mocks.after.mock.calls[0][0] as () => Promise<unknown>;
  await callback();
  expect(mocks.processAttachmentTitle).toHaveBeenCalledWith(ATTACHMENT);
});

it("ignores a custom name supplied for a non-Drive link and still queues title fetching", async () => {
  const res = await POST(request({ address: "https://example.test/guide", name: "Custom Name" }), params);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({});
  expect(mocks.rpc).toHaveBeenCalledWith("add_attachment", {
    p_todo_id: CARD,
    p_name: "example.test",
    p_url: "https://example.test/guide",
    p_fetch_title: true,
  });
  expect(mocks.after).toHaveBeenCalledTimes(1);
});

it("keeps a Google Drive picker name and does not schedule title fetching", async () => {
  const res = await POST(
    request({ address: "https://docs.google.com/document/d/abc/edit", name: "Q4 Plan", source: "drive" }),
    params,
  );
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({});
  expect(mocks.rpc).toHaveBeenCalledWith("add_attachment", {
    p_todo_id: CARD,
    p_name: "Q4 Plan",
    p_url: "https://docs.google.com/document/d/abc/edit",
    p_fetch_title: false,
  });
  expect(mocks.after).not.toHaveBeenCalled();
});

it("returns validation errors without scheduling after()", async () => {
  const res = await POST(request({ address: "javascript:alert(1)" }), params);
  expect(res.status).toBe(200);
  expect((await res.json()).error).toMatch(/web address/);
  expect(mocks.rpc).not.toHaveBeenCalled();
  expect(mocks.after).not.toHaveBeenCalled();
});
