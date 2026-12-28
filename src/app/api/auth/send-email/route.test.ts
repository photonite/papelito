import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, test, vi } from "vitest";

const sendMail = vi.fn();
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail }) } }));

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
    expect(await res.json()).toEqual({ error: { http_code: 500, message: "Couldn't send the sign-in email" } });
  });
});
