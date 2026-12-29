import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ verifyOtp: vi.fn() }));

vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { verifyOtp: mocks.verifyOtp } }) }));
vi.mock("next/cache", () => ({ io: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }) }));
vi.mock("@/lib/supabase/env", () => ({ supabaseUrl: "https://example.supabase.co", supabaseKey: "test-key" }));

import { GET } from "./route";

const share = `/s/${"a".repeat(43)}`;
const open = (query: string) => GET(new NextRequest(`https://example.test/auth/confirm?${query}`));

beforeEach(() => mocks.verifyOtp.mockReset());

it("signs in and returns to the invitation", async () => {
  mocks.verifyOtp.mockResolvedValue({ error: null });
  const response = await open(`token_hash=pkce_abc&type=email&next=${encodeURIComponent(share)}`);
  expect(mocks.verifyOtp).toHaveBeenCalledWith({ token_hash: "pkce_abc", type: "email" });
  expect(response.headers.get("location")).toBe(`https://example.test${share}`);
});

it("sends a used or expired link back to sign-in, keeping where they were going", async () => {
  mocks.verifyOtp.mockResolvedValue({ error: { code: "otp_expired" } });
  const response = await open(`token_hash=old&type=email&next=${encodeURIComponent(share)}`);
  expect(response.headers.get("location")).toBe(`https://example.test/login?error=link&next=${encodeURIComponent(share)}`);
});

it("ignores a return address outside Papelito", async () => {
  mocks.verifyOtp.mockResolvedValue({ error: null });
  const response = await open("token_hash=abc&type=email&next=https%3A%2F%2Fevil.test");
  expect(response.headers.get("location")).toBe("https://example.test/");
});

it("does not try a link of another type", async () => {
  const response = await open("token_hash=abc&type=recovery");
  expect(mocks.verifyOtp).not.toHaveBeenCalled();
  expect(response.headers.get("location")).toBe("https://example.test/login?error=link");
});

it("confirms an email change and lands on the Account page", async () => {
  mocks.verifyOtp.mockResolvedValue({ error: null });
  const response = await open("token_hash=hash_new&type=email_change&next=%2Faccount");
  expect(mocks.verifyOtp).toHaveBeenCalledWith({ token_hash: "hash_new", type: "email_change" });
  expect(response.headers.get("location")).toBe("https://example.test/account?changed=email");
});

it("sends an expired email-change link back to sign-in, then the Account page", async () => {
  mocks.verifyOtp.mockResolvedValue({ error: { code: "otp_expired" } });
  const response = await open("token_hash=old&type=email_change&next=%2Faccount");
  expect(response.headers.get("location")).toBe("https://example.test/login?error=link&next=%2Faccount");
});
