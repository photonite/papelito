import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { unsubscribeQuery } from "@/lib/notifications/unsubscribe";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

import * as route from "./route";

const lena = "00000000-0000-0000-0000-0000000000c1";
const post = (query: string, body?: BodyInit) => route.POST(new Request(`http://app/api/unsubscribe?${query}`, { method: "POST", body }));
const oneClick = () => {
  const form = new FormData();
  form.set("List-Unsubscribe", "One-Click");
  return form;
};

beforeEach(() => {
  vi.resetAllMocks();
  rpc.mockResolvedValue({ error: null });
  vi.stubEnv("NOTIFICATIONS_SECRET", "s3cret");
  vi.stubEnv("SUPABASE_SECRET_KEY", "key");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://db");
});
afterEach(() => vi.unstubAllEnvs());

test("the confirm form turns email off and goes back to the page", async () => {
  const res = await post(unsubscribeQuery("s3cret", lena, ["comments"]), new FormData());
  expect(rpc).toHaveBeenCalledWith("unsubscribe_email", { p_user: lena, p_categories: ["comments"] });
  expect(res.status).toBe(303);
  expect(res.headers.get("location")).toMatch(/^http:\/\/app\/unsubscribe\?u=.*&done=1$/);
});

test("a mail app's one-click unsubscribe needs no page", async () => {
  const res = await post(unsubscribeQuery("s3cret", lena, ["progress"]), oneClick());
  expect(res.status).toBe(200);
  expect(rpc).toHaveBeenCalledWith("unsubscribe_email", { p_user: lena, p_categories: ["progress"] });
});

test("a grouped email turns off each of its categories", async () => {
  await post(unsubscribeQuery("s3cret", lena, ["progress", "comments"]), oneClick());
  expect(rpc).toHaveBeenCalledWith("unsubscribe_email", { p_user: lena, p_categories: ["comments", "progress"] });
});

test("an altered link changes nothing", async () => {
  const q = new URLSearchParams(unsubscribeQuery("s3cret", lena, ["comments"]));
  q.set("c", "comments,for_you");
  expect((await post(q.toString(), oneClick())).status).toBe(403);
  expect(rpc).not.toHaveBeenCalled();
});

test("a scanner following the link can't unsubscribe: only POST does", () => {
  expect("GET" in route).toBe(false);
});
