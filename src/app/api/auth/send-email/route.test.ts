import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, test, vi } from "vitest";

const sendMail = vi.fn();
const rpc = vi.fn();
const getUserById = vi.fn();
const chosen = vi.fn();
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail }) } }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ rpc, auth: { admin: { getUserById } }, from: () => ({ select: () => ({ in: async () => ({ data: chosen() }) }) }) }),
}));

import { POST } from "./route";

const key = Buffer.from("a-test-secret-of-some-length-000").toString("base64");
const share = `/s/${"a".repeat(43)}`;
const payload = (redirect = `http://localhost:3000/auth/confirm?next=${encodeURIComponent(share)}&lang=es`) => ({
  user: { email: "sam@work.test" },
  email_data: { token: "123456", token_hash: "pkce_abc", redirect_to: redirect, email_action_type: "magiclink" },
});

function call(body: object, { secret = key, age = 0 } = {}) {
  const raw = JSON.stringify(body);
  const id = "msg_1";
  const timestamp = String(Math.floor(Date.now() / 1000) - age);
  const signature = createHmac("sha256", Buffer.from(secret, "base64")).update(`${id}.${timestamp}.${raw}`).digest("base64");
  return POST(new Request("http://app/api/auth/send-email", {
    method: "POST",
    headers: { "webhook-id": id, "webhook-timestamp": timestamp, "webhook-signature": `v1,${signature}` },
    body: raw,
  }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("SEND_EMAIL_HOOK_SECRET", `v1,whsec_${key}`);
  vi.stubEnv("SMTP_URL", "smtp://127.0.0.1:1025");
  vi.stubEnv("MAIL_FROM", "papelito@localhost");
  vi.stubEnv("APP_URL", "https://papelito.test");
  vi.stubEnv("SUPABASE_SECRET_KEY", "key");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://db");
  chosen.mockReturnValue([]);
});

const change = {
  user: { id: "u1", email: "alice@old.test", new_email: "alice@new.test" },
  email_data: { token: "654321", token_hash: "hash_new", redirect_to: "http://localhost:3000/account?lang=ar", email_action_type: "email_change" },
};

describe("email change", () => {
  test("with a grant, sends the code to the new address only, naming the current one", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    expect((await call(change)).status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("email_change_granted", { p_user: "u1", p_email: "alice@new.test" });
    expect(sendMail).toHaveBeenCalledOnce();
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe("alice@new.test");
    expect(mail.html).toContain('dir="rtl"');
    expect(mail.text).toContain("https://papelito.test/auth/confirm?token_hash=hash_new&type=email_change&next=%2Faccount");
  });

  test("without a grant, refuses and sends nothing", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    expect((await call(change)).status).toBe(403);
    expect(sendMail).not.toHaveBeenCalled();
  });
});

describe("security notices", () => {
  test("the email-changed notice goes to the old address, in the language they chose", async () => {
    chosen.mockReturnValue([{ user_id: "u1", locale: "es" }]);
    const res = await call({ user: { id: "u1", email: "alice@new.test" }, email_data: { email_action_type: "email_changed_notification", old_email: "alice@old.test", redirect_to: "" } });
    expect(res.status).toBe(200);
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe("alice@old.test");
    expect(mail.text).toContain("a***@");
    expect(mail.text).toContain("escribinos a hola@mipapelito.com");
  });

  test("a connected Google account is named in a notice to the account email", async () => {
    getUserById.mockResolvedValue({ data: { user: { identities: [
      { provider: "email", identity_data: { email: "alice@new.test" }, created_at: "2027-01-01" },
      { provider: "google", identity_data: { email: "alice@gmail.com" }, created_at: "2027-01-05" },
    ] } } });
    await call({ user: { id: "u1", email: "alice@new.test" }, email_data: { email_action_type: "identity_linked_notification", provider: "google", redirect_to: "" } });
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe("alice@new.test");
    expect(mail.text).toContain("alice@\u200bgmail");
  });

  test("an unknown action sends nothing, never a sign-in email", async () => {
    const res = await call({ ...payload(), email_data: { ...payload().email_data, email_action_type: "recovery" } });
    expect(res.status).toBe(400);
    expect(sendMail).not.toHaveBeenCalled();
  });
});

describe("POST /api/auth/send-email", () => {
  test("sends the code and a confirm link in the visitor's language", async () => {
    const res = await call(payload());
    expect(res.status).toBe(200);
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe("sam@work.test");
    expect(mail.subject).toContain("123456");
    expect(mail.text).toContain("Escribí este código");
    expect(mail.text).toContain(`https://papelito.test/auth/confirm?token_hash=pkce_abc&type=email&next=${encodeURIComponent(share)}`);
  });

  test("a code asked for on the Account page comes without a link", async () => {
    expect((await call(payload("http://localhost:3000/auth/confirm?confirm=1&lang=es"))).status).toBe(200);
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe("sam@work.test");
    expect(mail.text).toContain("\n123456\n");
    expect(mail.text).toContain("Escribí este código en la página de tu cuenta");
    expect(mail.text + mail.html).not.toContain("/auth/confirm");
    expect(mail.html).not.toContain("<a ");
  });

  test("refuses a wrong signature and sends nothing", async () => {
    const res = await call(payload(), { secret: Buffer.from("another-secret-entirely-00000000").toString("base64") });
    expect(res.status).toBe(401);
    expect(sendMail).not.toHaveBeenCalled();
  });

  test("refuses a stale call", async () => {
    expect((await call(payload(), { age: 10 * 60 })).status).toBe(401);
    expect(sendMail).not.toHaveBeenCalled();
  });

  test("falls back to English and to the list for an unknown language or an outside return path", async () => {
    await call(payload("http://localhost:3000/auth/confirm?next=https%3A%2F%2Fevil.test&lang=xx"));
    const mail = sendMail.mock.calls[0][0];
    expect(mail.text).toContain("Enter this code");
    expect(mail.text).toContain("next=%2F\n");
    expect(mail.text).not.toContain("evil.test");
  });

  test("answers with an error Supabase passes on when sending fails", async () => {
    sendMail.mockRejectedValue(new Error("smtp down"));
    const res = await call(payload());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: { http_code: 500, message: "Couldn't send the email" } });
  });
});
