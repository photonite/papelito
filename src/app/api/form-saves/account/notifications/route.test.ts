import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getClaims: vi.fn(), createClient: vi.fn(), rpc: vi.fn(), eq: vi.fn() }));

vi.mock("@supabase/supabase-js", async (importOriginal) => ({
  ...await importOriginal<typeof import("@supabase/supabase-js")>(),
  createClient: mocks.createClient,
}));
vi.mock("@/lib/supabase/env", () => ({ supabaseUrl: "https://example.supabase.co", supabaseKey: "test-key" }));

import { POST as saveChannel } from "./route";
import { POST as saveDevice } from "../push/route";

function request(path: string, fields: Record<string, string>) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  return new Request(`https://app.example${path}`, {
    method: "POST",
    headers: { host: "app.example", origin: "https://app.example", authorization: "Bearer token", "x-form-locale": "en" },
    body: form,
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  const chain = { eq: mocks.eq };
  mocks.eq.mockReturnValueOnce(chain).mockResolvedValue({ error: null });
  mocks.createClient.mockReturnValue({ auth: { getClaims: mocks.getClaims }, rpc: mocks.rpc, from: () => ({ delete: () => chain }) });
  mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "user-1" } }, error: null });
  mocks.rpc.mockResolvedValue({ error: null });
});

it("saves one cell", async () => {
  const res = await saveChannel(request("/api/form-saves/account/notifications", { category: "comments", channel: "email", on: "0" }));
  expect(res.status).toBe(200);
  expect(mocks.rpc).toHaveBeenCalledWith("set_notification_channel", { p_category: "comments", p_channel: "email", p_on: false });
});

it("saves the Reminders row", async () => {
  expect((await saveChannel(request("/api/form-saves/account/notifications", { category: "reminders", channel: "email", on: "0" }))).status).toBe(200);
  expect(mocks.rpc).toHaveBeenCalledWith("set_notification_channel", { p_category: "reminders", p_channel: "email", p_on: false });
});

it.each([
  { category: "invitations", channel: "email", on: "1" },
  { category: "everything", channel: "push", on: "1" },
  { category: "people", channel: "sms", on: "1" },
  { category: "people", channel: "push", on: "yes" },
])("refuses %j", async (fields) => {
  expect((await saveChannel(request("/api/form-saves/account/notifications", fields))).status).toBe(400);
  expect(mocks.rpc).not.toHaveBeenCalled();
});

it("refuses another site", async () => {
  const req = request("/api/form-saves/account/notifications", { category: "comments", channel: "email", on: "0" });
  const forged = new Request(req, { headers: { ...Object.fromEntries(req.headers), origin: "https://evil.example" } });
  expect((await saveChannel(forged)).status).toBe(403);
});

it("turns a device on with its keys", async () => {
  await saveDevice(request("/api/form-saves/account/push", { endpoint: "https://fcm.googleapis.com/fcm/send/a", p256dh: "k", auth: "a" }));
  expect(mocks.rpc).toHaveBeenCalledWith("save_push_subscription", { p_endpoint: "https://fcm.googleapis.com/fcm/send/a", p_p256dh: "k", p_auth: "a" });
});

it("turns a device off with its endpoint alone", async () => {
  const res = await saveDevice(request("/api/form-saves/account/push", { endpoint: "https://fcm.googleapis.com/fcm/send/a" }));
  expect(res.status).toBe(200);
  expect(mocks.eq).toHaveBeenCalledWith("endpoint", "https://fcm.googleapis.com/fcm/send/a");
  expect(mocks.rpc).not.toHaveBeenCalled();
});

it("refuses a device that isn't a push service", async () => {
  expect((await saveDevice(request("/api/form-saves/account/push", { endpoint: "http://push.example/a" }))).status).toBe(400);
});
