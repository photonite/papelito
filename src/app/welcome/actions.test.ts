import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ updateUser: vi.fn(), refreshSession: vi.fn(), redirect: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ supabase: { auth: { updateUser: mocks.updateUser, refreshSession: mocks.refreshSession } }, user: { id: "u1" } }) }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import { saveName } from "./actions";
import { googleName, hasName } from "@/lib/user-name";

const share = `/s/${"a".repeat(43)}`;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.updateUser.mockResolvedValue({ error: null });
  mocks.refreshSession.mockResolvedValue({ error: null });
});

describe("saveName", () => {
  test("saves the trimmed name, refreshes the session and goes on", async () => {
    await saveName("  Mia  ", share);
    expect(mocks.updateUser).toHaveBeenCalledWith({ data: { papelito_name: "Mia" } });
    expect(mocks.refreshSession).toHaveBeenCalled();
    expect(mocks.redirect).toHaveBeenCalledWith(share);
  });

  test("an untouched avatar records no choice; a changed one is saved with the name", async () => {
    await saveName("Mia");
    expect(mocks.updateUser).toHaveBeenLastCalledWith({ data: { papelito_name: "Mia" } });
    await saveName("Mia", undefined, "puma:red");
    expect(mocks.updateUser).toHaveBeenLastCalledWith({ data: { papelito_name: "Mia", papelito_avatar: "puma:red" } });
  });

  test("refuses an avatar it can't draw, and writes nothing", async () => {
    expect(await saveName("Mia", undefined, "dragon:red")).toEqual({ error: "nameFailed" });
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  test("refuses a blank name", async () => {
    expect(await saveName("   ", share)).toEqual({ error: "nameRequired" });
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  test("refuses more than 60 characters", async () => {
    expect(await saveName("a".repeat(61))).toEqual({ error: "nameTooLong" });
    await saveName("é".repeat(60));
    expect(mocks.updateUser).toHaveBeenCalledOnce();
  });

  test("ignores a return address outside Papelito", async () => {
    await saveName("Mia", "https://evil.test");
    expect(mocks.redirect).toHaveBeenCalledWith("/");
  });

  test("says when it couldn't save", async () => {
    mocks.updateUser.mockResolvedValue({ error: { message: "down" } });
    expect(await saveName("Mia")).toEqual({ error: "nameFailed" });
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});

describe("hasName", () => {
  test("only a saved name counts; Google's, nothing or spaces don't", () => {
    expect(hasName({ papelito_name: "Ali" })).toBe(true);
    expect(hasName({ papelito_name: " ", full_name: "Alice" })).toBe(false);
    expect(hasName({ full_name: "Alice" })).toBe(false);
    expect(hasName({ name: "Alice" })).toBe(false);
    expect(hasName({})).toBe(false);
    expect(hasName(undefined)).toBe(false);
  });

  test("Google's name is offered to keep", () => {
    expect(googleName({ full_name: " Alice Jones ", name: "Al" })).toBe("Alice Jones");
    expect(googleName({ full_name: " ", name: "Al" })).toBe("Al");
    expect(googleName({})).toBe("");
    expect(googleName({ full_name: "a".repeat(80) })).toHaveLength(60);
  });
});
