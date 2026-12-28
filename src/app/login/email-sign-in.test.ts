import { beforeEach, describe, expect, test, vi } from "vitest";
import en from "../../../messages/en.json";
import es from "../../../messages/es.json";
import ar from "../../../messages/ar.json";
import { requestSignInEmail, verifySignInCode, type SignInError } from "./email-sign-in";

const auth = { signInWithOtp: vi.fn(), verifyOtp: vi.fn() };
const share = `/s/${"a".repeat(43)}`;
const at = { origin: "https://papelito.test", locale: "es" };

beforeEach(() => vi.resetAllMocks());

describe("requestSignInEmail", () => {
  test("asks for an email that returns to the invitation, in the visitor's language", async () => {
    auth.signInWithOtp.mockResolvedValue({ error: null });
    expect(await requestSignInEmail(auth as never, "  sam@work.test ", { ...at, returnTo: share })).toEqual({});
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: "sam@work.test",
      options: { emailRedirectTo: `https://papelito.test/auth/confirm?next=${encodeURIComponent(share)}&lang=es`, shouldCreateUser: true },
    });
  });

  test("drops a return address outside Papelito", async () => {
    auth.signInWithOtp.mockResolvedValue({ error: null });
    await requestSignInEmail(auth as never, "sam@work.test", { ...at, returnTo: "https://evil.test" });
    expect(auth.signInWithOtp.mock.calls[0][0].options.emailRedirectTo).toBe("https://papelito.test/auth/confirm?next=%2F&lang=es");
  });

  test("refuses what isn't an email address without asking Supabase", async () => {
    expect(await requestSignInEmail(auth as never, "sam", at)).toEqual({ error: "emailInvalid" });
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
  });

  test("says the email wasn't sent when Supabase or the hook fails, or it is asked too often", async () => {
    auth.signInWithOtp.mockResolvedValue({ error: { message: "over_email_send_rate_limit" } });
    expect(await requestSignInEmail(auth as never, "sam@work.test", at)).toEqual({ error: "emailSendFailed" });
  });
});

describe("verifySignInCode", () => {
  test("signs in and says where the visitor was going", async () => {
    auth.verifyOtp.mockResolvedValue({ error: null });
    expect(await verifySignInCode(auth as never, "sam@work.test", " 123 456 ", share)).toEqual({ next: share });
    expect(auth.verifyOtp).toHaveBeenCalledWith({ email: "sam@work.test", token: "123456", type: "email" });
  });

  test("a wrong or expired code stays signed out", async () => {
    auth.verifyOtp.mockResolvedValue({ error: { code: "otp_expired" } });
    expect(await verifySignInCode(auth as never, "sam@work.test", "000000", share)).toEqual({ error: "codeWrong" });
  });

  test("something that isn't 6 digits isn't sent", async () => {
    expect(await verifySignInCode(auth as never, "sam@work.test", "12ab", share)).toEqual({ error: "codeWrong" });
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });
});

test("every error has a message in every language", () => {
  const errors: SignInError[] = ["emailInvalid", "emailSendFailed", "codeWrong"];
  for (const messages of [en, es, ar]) for (const key of [...errors, "linkFailed"]) expect((messages.login as Record<string, string>)[key]).toBeTruthy();
});
