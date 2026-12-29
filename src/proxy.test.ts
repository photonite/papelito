import { NextRequest } from "next/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ claims: null as object | null }));
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getClaims: async () => ({ data: mocks.claims ? { claims: mocks.claims } : null }) } }) }));
vi.mock("@/lib/supabase/env", () => ({ supabaseUrl: "https://example.supabase.co", supabaseKey: "test-key" }));

import { proxy } from "./proxy";

const share = `/s/${"a".repeat(43)}`;
const open = (path: string) => proxy(new NextRequest(`https://example.test${path}`));
const nameless = { sub: "u1", user_metadata: {} };

beforeEach(() => { mocks.claims = null; });

describe("the name step", () => {
  test("someone without a name is asked for one, keeping where they were going", async () => {
    mocks.claims = nameless;
    const response = await open(share);
    expect(response.headers.get("location")).toBe(`https://example.test/welcome?next=${encodeURIComponent(share)}`);
  });

  test("a page that isn't a place to return to goes to the list after", async () => {
    mocks.claims = nameless;
    expect((await open("/")).headers.get("location")).toBe("https://example.test/welcome");
  });

  test("blank spaces don't count as a name", async () => {
    mocks.claims = { sub: "u1", user_metadata: { full_name: "  " } };
    expect((await open("/")).headers.get("location")).toBe("https://example.test/welcome");
  });

  test("someone with a name from Google goes straight on", async () => {
    mocks.claims = { sub: "u1", user_metadata: { full_name: "Alice" } };
    expect((await open(share)).headers.get("location")).toBeNull();
  });

  test.each(["/welcome", "/welcome?next=%2F", "/privacy", "/auth/confirm?token_hash=x", "/manifest.webmanifest"])("%s stays open without a name", async (path) => {
    mocks.claims = nameless;
    expect((await open(path)).headers.get("location")).toBeNull();
  });

  test("a signed-out visitor isn't sent there", async () => {
    expect((await open("/")).headers.get("location")).toBeNull();
  });
});

describe("signing in again", () => {
  const named = { sub: "u1", user_metadata: { papelito_name: "Mia" } };

  test("a signed-in person asked to sign in again stays on the sign-in page", async () => {
    mocks.claims = named;
    expect((await open("/login?reauth=1&next=%2Faccount")).headers.get("location")).toBeNull();
  });

  test("otherwise a signed-in person leaves it, for the Account page if that was next", async () => {
    mocks.claims = named;
    expect((await open("/login?next=%2Faccount")).headers.get("location")).toBe("https://example.test/account");
    expect((await open("/login?reauth=1&next=https%3A%2F%2Fevil.test")).headers.get("location")).toBeNull();
  });
});
