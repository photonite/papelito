import { beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ eq: vi.fn(), endLocalSession: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: () => ({ delete: () => ({ eq: mocks.eq }) }) }) }));
vi.mock("@/lib/auth-transition", () => ({ endLocalSession: mocks.endLocalSession }));

import { POST } from "./route";

const signOut = (endpoint?: string) => {
  const body = new FormData();
  if (endpoint) body.set("endpoint", endpoint);
  return POST(new Request("https://app.example/api/account/sign-out", { method: "POST", headers: { host: "app.example", origin: "https://app.example" }, body }));
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.eq.mockResolvedValue({ error: null });
});

test("signing out forgets this device's pushes before the session ends", async () => {
  mocks.endLocalSession.mockImplementation(async () => expect(mocks.eq).toHaveBeenCalledWith("endpoint", "https://fcm.googleapis.com/fcm/send/a"));
  expect(await (await signOut("https://fcm.googleapis.com/fcm/send/a")).json()).toEqual({ destination: "/login" });
  expect(mocks.endLocalSession).toHaveBeenCalled();
});

test("a device without push just signs out", async () => {
  await signOut();
  expect(mocks.eq).not.toHaveBeenCalled();
  expect(mocks.endLocalSession).toHaveBeenCalled();
});
