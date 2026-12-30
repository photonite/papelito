import { beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ updateUser: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ supabase: { auth: { updateUser: mocks.updateUser } }, user: { id: "u1" } }) }));

import { saveAvatar } from "./actions";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.updateUser.mockResolvedValue({ error: null });
});

test("keeps an animal in a color, or the photo", async () => {
  expect(await saveAvatar("puma:red")).toEqual({});
  expect(mocks.updateUser).toHaveBeenCalledWith({ data: { papelito_avatar: "puma:red" } });
  await saveAvatar("photo");
  expect(mocks.updateUser).toHaveBeenLastCalledWith({ data: { papelito_avatar: "photo" } });
});

test.each(["dragon:red", "puma:pink", "https://evil.test/x.png", 42, null])("refuses %s and writes nothing", async (value) => {
  expect(await saveAvatar(value)).toEqual({ error: "saveFailed" });
  expect(mocks.updateUser).not.toHaveBeenCalled();
});

test("says when it couldn't save", async () => {
  mocks.updateUser.mockResolvedValue({ error: { message: "down" } });
  expect(await saveAvatar("puma:red")).toEqual({ error: "saveFailed" });
});
