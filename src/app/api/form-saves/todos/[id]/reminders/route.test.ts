import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getClaims: vi.fn(), createClient: vi.fn(), card: vi.fn(), mine: vi.fn(), write: vi.fn() }));

vi.mock("@supabase/supabase-js", async (importOriginal) => ({
  ...await importOriginal<typeof import("@supabase/supabase-js")>(),
  createClient: mocks.createClient,
}));
vi.mock("@/lib/supabase/env", () => ({ supabaseUrl: "https://example.supabase.co", supabaseKey: "test-key" }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { POST as save } from "./route";
import { POST as remove } from "./remove/route";

const CARD = "52000000-0000-0000-0000-000000000001";
const REMINDER = "53000000-0000-0000-0000-000000000001";

function request(path: string, fields: Record<string, string>) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  return new Request(`https://app.example${path}`, {
    method: "POST",
    headers: { host: "app.example", origin: "https://app.example", authorization: "Bearer token", "x-form-locale": "en" },
    body: form,
  });
}
const params = { params: Promise.resolve({ id: CARD }) };
const once = (at = "2999-01-01T08:00:00Z") => JSON.stringify({ mode: "once", zone: "Europe/Madrid", at });

// Every call of a chain ends in a result: what the card (with the person's reminders on it) and a write resolve to.
const chain = (result: () => unknown) => {
  const c: Record<string, unknown> = {};
  for (const k of ["select", "eq", "insert", "update", "delete"]) c[k] = (...args: unknown[]) => { if (k !== "select" && k !== "eq") mocks.write(k, ...args); return c; };
  c.maybeSingle = async () => result();
  c.then = (ok: (v: unknown) => void) => ok(result());
  return c;
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "user-1" } }, error: null });
  mocks.card.mockReturnValue({ data: { due_date: null, due_time: null, time_zone: null, repeat: null, status: "open", card_occurrences: [] }, error: null });
  mocks.mine.mockReturnValue({ data: [], error: null });
  mocks.createClient.mockReturnValue({
    auth: { getClaims: mocks.getClaims },
    from: (table: string) => chain(() => {
      if (table !== "todos") return { error: null };
      const card = mocks.card() as { data: Record<string, unknown> | null; error: unknown };
      return card.data ? { ...card, data: { ...card.data, reminders: (mocks.mine() as { data: unknown }).data } } : card;
    }),
  });
});

it("adds a reminder to the card", async () => {
  expect((await save(request(`/api/form-saves/todos/${CARD}/reminders`, { reminder: once() }), params)).status).toBe(200);
  expect(mocks.write).toHaveBeenCalledWith("insert", expect.objectContaining({ card_id: CARD, mode: "once", at: "2999-01-01T08:00:00.000Z" }));
});

it("changes one of the person's reminders", async () => {
  mocks.mine.mockReturnValue({ data: [{ id: REMINDER }], error: null });
  expect((await save(request(`/api/form-saves/todos/${CARD}/reminders`, { id: REMINDER, reminder: once() }), params)).status).toBe(200);
  expect(mocks.write).toHaveBeenCalledWith("update", expect.objectContaining({ mode: "once" }));
});

it("says why in words when it is refused", async () => {
  const res = await save(request(`/api/form-saves/todos/${CARD}/reminders`, { reminder: once("2000-01-01T08:00:00Z") }), params);
  expect(res.status).toBe(400);
  expect(await res.json()).toEqual({ error: "reminderPast" });
  expect(mocks.write).not.toHaveBeenCalled();
});

it("refuses the eleventh on a card", async () => {
  mocks.mine.mockReturnValue({ data: Array.from({ length: 10 }, (_, i) => ({ id: `r${i}` })), error: null });
  const res = await save(request(`/api/form-saves/todos/${CARD}/reminders`, { reminder: once() }), params);
  expect(await res.json()).toEqual({ error: "reminderLimit" });
});

it.each<Record<string, string>>([{ reminder: "not json" }, { reminder: "[]" }, { id: "nope", reminder: once() }])("refuses %j", async (fields) => {
  expect((await save(request(`/api/form-saves/todos/${CARD}/reminders`, fields), params)).status).toBe(400);
  expect(mocks.write).not.toHaveBeenCalled();
});

it("removes a reminder", async () => {
  expect((await remove(request(`/api/form-saves/todos/${CARD}/reminders/remove`, { id: REMINDER }), params)).status).toBe(200);
  expect(mocks.write).toHaveBeenCalledWith("delete");
});
