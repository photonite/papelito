import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const rpc = vi.fn();
const chosen = vi.fn();
// The language the recipients chose.
const from = () => ({ select: () => ({ in: async () => ({ data: chosen() }) }) });
const sendMail = vi.fn();
const sendNotification = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc, from }) }));
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail }) } }));
vi.mock("web-push", () => ({
  sendNotification: (...args: unknown[]) => sendNotification(...args),
  WebPushError: class WebPushError extends Error {
    constructor(public statusCode: number) { super("push"); }
  },
}));

const fetchPageTitle = vi.fn();
vi.mock("@/lib/attachments/fetch-title", () => ({ fetchPageTitle: (...args: unknown[]) => fetchPageTitle(...args) }));

import { POST } from "./route";

const row = (id: number, user: string, extra = {}) => ({ id, user_id: user, category: "progress", kind: "done_by_recipient", actor_name: "Sam", todo_id: `todo-${id}`, todo_title: "flights", email: `${user}@b.test`, ...extra });
let emails: object[] = [];
let pushes: object[] = [];
let notices: object[] = [];

const call = (authorization?: string) =>
  POST(new Request("http://app/api/notifications/send", { method: "POST", headers: authorization ? { authorization } : {} }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  chosen.mockReturnValue([]);
  vi.stubEnv("NOTIFICATIONS_SECRET", "s3cret");
  vi.stubEnv("SMTP_URL", "smtp://127.0.0.1:1025");
  vi.stubEnv("MAIL_FROM", "papelito@localhost");
  vi.stubEnv("APP_URL", "http://localhost:3000");
  vi.stubEnv("SUPABASE_SECRET_KEY", "key");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://db");
  emails = [row(7, "u1", { email: "a@b.test" })];
  pushes = [];
  notices = [];
  rpc.mockImplementation(async (fn: string) =>
    fn === "claim_due_emails" ? { data: emails, error: null }
      : fn === "claim_due_pushes" ? { data: pushes, error: null }
      : fn === "claim_security_notices" ? { data: notices, error: null }
      : fn === "claim_pending_attachment_titles" ? { data: [], error: null }
      : { error: null },
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("authorization", () => {
  test.each([undefined, "", "s3cret", "Bearer ", "Bearer wrong", "Bearer s3cret2"])("refuses %j", async (header) => {
    expect((await call(header)).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });
  test("refuses everything when no secret is configured", async () => {
    vi.stubEnv("NOTIFICATIONS_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
  });
});

test("sends what it claims and responds with counts only", async () => {
  const response = await call("Bearer s3cret");
  expect(await response.json()).toEqual({ sent: 1, failed: 0, pushed: 0, pushFailed: 0, reminded: 0, notices: 0, attachmentTitles: 0 });
  expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: "a@b.test" }));
  expect(rpc).toHaveBeenCalledWith("mark_email_sent", { p_id: 7 });
});

test("an SMTP failure leaves the row retryable", async () => {
  sendMail.mockRejectedValue(new Error("connection refused"));
  expect(await (await call("Bearer s3cret")).json()).toEqual({ sent: 0, failed: 1, pushed: 0, pushFailed: 0, reminded: 0, notices: 0, attachmentTitles: 0 });
  expect(rpc).toHaveBeenCalledWith("mark_email_failed", { p_id: 7 });
  expect(rpc).not.toHaveBeenCalledWith("mark_email_sent", expect.anything());
});

test("with SMTP_URL unset nothing is claimed or sent", async () => {
  vi.stubEnv("SMTP_URL", "");
  expect(await (await call("Bearer s3cret")).json()).toEqual({ sent: 0, failed: 0, pushed: 0, pushFailed: 0, reminded: 0, notices: 0, attachmentTitles: 0 });
  expect(rpc).not.toHaveBeenCalledWith("claim_due_emails");
  expect(sendMail).not.toHaveBeenCalled();
});

test("each email is written in its recipient's language, English when they chose none", async () => {
  await call("Bearer s3cret");
  expect(sendMail).toHaveBeenLastCalledWith(expect.objectContaining({ subject: "Sam finished “flights”" }));
  chosen.mockReturnValue([{ user_id: "u1", locale: "es" }]);
  await call("Bearer s3cret");
  expect(sendMail).toHaveBeenLastCalledWith(expect.objectContaining({ subject: "Sam terminó “flights”" }));
  chosen.mockReturnValue([{ user_id: "u1", locale: "ar" }]);
  await call("Bearer s3cret");
  expect(sendMail).toHaveBeenLastCalledWith(expect.objectContaining({ html: expect.stringContaining('dir="rtl"') }));
});

test("one email per person, covering all their due notifications", async () => {
  emails = [row(7, "u1"), row(8, "u1"), row(9, "u2")];
  expect(await (await call("Bearer s3cret")).json()).toMatchObject({ sent: 2, failed: 0 });
  expect(sendMail).toHaveBeenCalledTimes(2);
  expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: "u1@b.test", subject: "Sam: 2 updates in Papelito" }));
  for (const id of [7, 8, 9]) expect(rpc).toHaveBeenCalledWith("mark_email_sent", { p_id: id });
});

test("a failed grouped email leaves all its notifications retryable", async () => {
  emails = [row(7, "u1"), row(8, "u1")];
  sendMail.mockRejectedValue(new Error("connection refused"));
  await call("Bearer s3cret");
  for (const id of [7, 8]) expect(rpc).toHaveBeenCalledWith("mark_email_failed", { p_id: id });
});

test("every email can be unsubscribed from in one click", async () => {
  await call("Bearer s3cret");
  const mail = sendMail.mock.calls[0][0];
  expect(mail.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
  expect(mail.headers["List-Unsubscribe"]).toMatch(/^<http:\/\/localhost:3000\/api\/unsubscribe\?u=u1&c=progress&t=[\w-]+>$/);
  expect(mail.text).toMatch(/http:\/\/localhost:3000\/unsubscribe\?u=u1&c=progress&t=/);
});

describe("pushes", () => {
  const device = { endpoint: "https://fcm.googleapis.com/fcm/send/a", p256dh: "k", auth: "a" };
  const due = (id: number, extra = {}) => ({ ...row(id, "u1"), board_id: null, unread: 2, devices: [device], details: null, ...extra });
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "pub");
    vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
  });

  test("a delivered push moves its email later", async () => {
    pushes = [due(7)];
    expect(await (await call("Bearer s3cret")).json()).toMatchObject({ pushed: 1, pushFailed: 0 });
    const [, body] = sendNotification.mock.calls[0];
    expect(JSON.parse(body)).toEqual({ title: "Sam finished “flights”", body: "", url: "/t/todo-7?from=push", tag: "todo-7", unread: 2 });
    expect(rpc).toHaveBeenCalledWith("mark_push_delivered", { p_ids: [7] });
  });

  test("a comment push shows the comment", async () => {
    pushes = [due(7, { kind: "commented", comment_count: 1, details: { comments: [{ author: "Sam", body: "Booked it\nfor Friday" }] } })];
    await call("Bearer s3cret");
    expect(JSON.parse(sendNotification.mock.calls[0][1]).body).toBe("Booked it for Friday");
  });

  test("more than three todos at once collapse into one push", async () => {
    pushes = [1, 2, 3, 4].map((i) => due(i));
    await call("Bearer s3cret");
    expect(sendNotification).toHaveBeenCalledTimes(1);
    expect(JSON.parse(sendNotification.mock.calls[0][1])).toMatchObject({ title: "4 updates from Sam", tag: "summary", url: "/?notifications" });
    expect(rpc).toHaveBeenCalledWith("mark_push_delivered", { p_ids: [1, 2, 3, 4] });
  });

  test("a reminder says so, names no one, and is never folded into a burst or replaced", async () => {
    pushes = [1, 2, 3, 4].map((i) => due(i)).concat(due(9, { kind: "reminder", actor_name: "", todo_id: "todo-1", todo_title: "book flights" }));
    await call("Bearer s3cret");
    expect(sendNotification).toHaveBeenCalledTimes(2);
    const sent = sendNotification.mock.calls.map(([, body]) => JSON.parse(body));
    expect(sent).toContainEqual({ title: "Reminder: “book flights”", body: "", url: "/t/todo-1?from=push", tag: "reminder-9", unread: 2 });
    expect(sent).toContainEqual(expect.objectContaining({ tag: "summary", title: "4 updates from Sam" }));
  });

  test("a reminder push is in the person's language", async () => {
    chosen.mockReturnValue([{ user_id: "u1", locale: "es" }]);
    pushes = [due(9, { kind: "reminder", actor_name: "", todo_title: "regar · 2027-03-07" })];
    await call("Bearer s3cret");
    expect(JSON.parse(sendNotification.mock.calls[0][1]).title).toBe("Recordatorio: “regar · 2027-03-07”");
  });

  test("three todos are pushed one by one", async () => {
    pushes = [1, 2, 3].map((i) => due(i));
    await call("Bearer s3cret");
    expect(sendNotification).toHaveBeenCalledTimes(3);
  });

  test("an expired device is forgotten, and the email is not moved", async () => {
    const { WebPushError } = await import("web-push");
    sendNotification.mockRejectedValue(new (WebPushError as unknown as new (code: number) => Error)(410));
    pushes = [due(7)];
    expect(await (await call("Bearer s3cret")).json()).toMatchObject({ pushed: 0, pushFailed: 1 });
    expect(rpc).toHaveBeenCalledWith("forget_push_subscription", { p_endpoint: device.endpoint });
    expect(rpc).not.toHaveBeenCalledWith("mark_push_delivered", expect.anything());
  });

  test("without keys, pushes are claimed but not sent", async () => {
    vi.stubEnv("VAPID_PRIVATE_KEY", "");
    pushes = [due(7)];
    await call("Bearer s3cret");
    expect(rpc).toHaveBeenCalledWith("claim_due_pushes");
    expect(sendNotification).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalledWith("mark_push_delivered", expect.anything());
  });
});

describe("reminders", () => {
  const stale = { id: "r1", version: 3, mode: "once", zone: "Europe/Madrid", at: "2999-01-01T08:00:00Z", first_date: null, first_time: null, repeat: null,
    offset_minutes: null, offset_days: null, time_of_day: null, fired_at: null, due_date: null, due_time: null, time_zone: null, card_repeat: null,
    status: "open", occurrences: [] };

  test("works out a moved reminder's moment and fires the due ones, before pushing", async () => {
    rpc.mockImplementation(async (fn: string) =>
      fn === "claim_stale_reminders" ? { data: [stale], error: null } : fn === "fire_due_reminders" ? { data: 2, error: null }
        : fn === "claim_due_emails" ? { data: [], error: null } : fn === "claim_due_pushes" ? { data: [], error: null } : { error: null },
    );
    expect(await (await call("Bearer s3cret")).json()).toMatchObject({ reminded: 2 });
    expect(rpc).toHaveBeenCalledWith("set_reminder_moments", { p_rows: [{ id: "r1", version: 3, next_at: "2999-01-01T08:00:00.000Z", next_date: null, gone: false }] });
    const order = rpc.mock.calls.map(([fn]) => fn);
    expect(order.indexOf("claim_stale_reminders")).toBeLessThan(order.indexOf("set_reminder_moments"));
    expect(order.indexOf("fire_due_reminders")).toBeLessThan(order.indexOf("claim_due_pushes"));
  });

  test("a reminder that will never fire again is let go of", async () => {
    rpc.mockImplementation(async (fn: string) =>
      fn === "claim_stale_reminders" ? { data: [{ ...stale, at: "2000-01-01T08:00:00Z" }], error: null } : { data: [], error: null },
    );
    await call("Bearer s3cret");
    expect(rpc).toHaveBeenCalledWith("set_reminder_moments", { p_rows: [expect.objectContaining({ id: "r1", gone: true })] });
  });

  test("a reminder that can't be worked out is let go of, and a failing reminder step holds back nothing else", async () => {
    rpc.mockImplementation(async (fn: string) =>
      fn === "claim_stale_reminders" ? { data: [{ ...stale, zone: "posix/Asia/Tokyo", mode: "own_rule", at: null, first_date: "2027-01-04", first_time: "09:00", repeat: { freq: "day", every: 1 } }], error: null }
        : fn === "fire_due_reminders" ? { data: null, error: { message: "boom" } }
        : fn === "claim_due_emails" ? { data: emails, error: null } : fn === "claim_due_pushes" ? { data: [], error: null } : { error: null },
    );
    const res = await call("Bearer s3cret");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ sent: 1, reminded: 0 });
    expect(rpc).toHaveBeenCalledWith("set_reminder_moments", { p_rows: [expect.objectContaining({ id: "r1", gone: true })] });
  });
});

test("sends a queued passkey notice to the account email, in its language", async () => {
  emails = [];
  notices = [{ id: 1, kind: "passkey_added", passkey_name: "Chrome on Mac", created_at: "2027-01-05T10:30:00Z", email: "alice@b.test", locale: "es" }];
  expect(await (await call("Bearer s3cret")).json()).toEqual({ sent: 0, failed: 0, pushed: 0, pushFailed: 0, reminded: 0, notices: 1, attachmentTitles: 0 });
  const mail = sendMail.mock.calls[0][0];
  expect(mail.to).toBe("alice@b.test");
  expect(mail.subject).toBe("Se agregó una llave de acceso a tu cuenta de Papelito");
  expect(mail.text).toContain("Chrome on Mac");
});

test("drains pending attachment titles and isolates title-worker failures from notifications", async () => {
  fetchPageTitle.mockResolvedValue({ status: "ok", title: "Fetched Title" });
  rpc.mockImplementation(async (fn: string) =>
    fn === "claim_due_emails" ? { data: emails, error: null }
      : fn === "claim_due_pushes" ? { data: [], error: null }
      : fn === "claim_security_notices" ? { data: [], error: null }
      : fn === "claim_pending_attachment_titles" ? { data: [{ id: "att-1", url: "https://example.test/page", attempts: 1 }], error: null }
      : { data: true, error: null },
  );
  const res = await call("Bearer s3cret");
  expect(await res.json()).toMatchObject({ sent: 1, attachmentTitles: 1 });
  expect(rpc).toHaveBeenCalledWith("complete_attachment_title", { p_id: "att-1", p_title: "Fetched Title", p_status: "done" });

  rpc.mockImplementation(async (fn: string) =>
    fn === "claim_due_emails" ? { data: emails, error: null }
      : fn === "claim_due_pushes" ? { data: [], error: null }
      : fn === "claim_security_notices" ? { data: [], error: null }
      : fn === "claim_pending_attachment_titles" ? { data: null, error: { message: "boom" } }
      : { error: null },
  );
  const resilient = await call("Bearer s3cret");
  expect(resilient.status).toBe(200);
  expect(await resilient.json()).toMatchObject({ sent: 1, attachmentTitles: 0 });
});
