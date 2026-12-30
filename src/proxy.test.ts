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

  test("a Google account without a saved name is asked once, and goes straight on after saving", async () => {
    mocks.claims = { sub: "u1", user_metadata: { full_name: "Alice" } };
    expect((await open("/")).headers.get("location")).toBe("https://example.test/welcome");
    mocks.claims = { sub: "u1", user_metadata: { full_name: "Alice", papelito_name: "Ali" } };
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

describe("a signed-in visit to the sign-in page", () => {
  const named = { sub: "u1", user_metadata: { papelito_name: "Mia" } };

  test("leaves it, for the Account page if that was next", async () => {
    mocks.claims = named;
    expect((await open("/login?next=%2Faccount")).headers.get("location")).toBe("https://example.test/account");
  });

  test("leaves it even when asked to sign in again, since nothing asks for that any more", async () => {
    mocks.claims = named;
    expect((await open("/login?reauth=1&next=%2Faccount")).headers.get("location")).toBe("https://example.test/account");
    expect((await open("/login?reauth=1&next=https%3A%2F%2Fevil.test")).headers.get("location")).toBe("https://example.test/");
  });
});

describe("the landing page", () => {
  const rewrittenTo = (response: Response) => response.headers.get("x-middleware-rewrite");

  test("a signed-out visitor at the root is shown it, at the same address", async () => {
    const response = await open("/");
    expect(rewrittenTo(response)).toBe("https://example.test/landing");
    expect(response.headers.get("location")).toBeNull();
  });

  test("someone signed in at the root gets the boards", async () => {
    mocks.claims = { sub: "u1", user_metadata: { papelito_name: "Mia" } };
    const response = await open("/");
    expect(rewrittenTo(response)).toBeNull();
    expect(response.headers.get("location")).toBeNull();
  });

  test("its own address leads to the root", async () => {
    expect((await open("/landing")).headers.get("location")).toBe("https://example.test/");
    mocks.claims = { sub: "u1", user_metadata: { papelito_name: "Mia" } };
    expect((await open("/landing")).headers.get("location")).toBe("https://example.test/");
  });

  test("a signed-out todo link still goes to sign in, not the landing page", async () => {
    const response = await open("/t/0b6c9a52-3f0e-4c4f-9f3a-1d2e3f4a5b6c");
    expect(response.headers.get("location")).toBe(`https://example.test/login?next=${encodeURIComponent("/t/0b6c9a52-3f0e-4c4f-9f3a-1d2e3f4a5b6c")}`);
    expect(rewrittenTo(response)).toBeNull();
  });
});
