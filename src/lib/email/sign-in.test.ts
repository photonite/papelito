import { describe, expect, test } from "vitest";
import { renderSignInEmail } from "./sign-in";

const url = "https://papelito.test/auth/confirm?token_hash=abc&type=email&next=%2F";

describe("renderSignInEmail", () => {
  test("carries the code and the link, in English by default", () => {
    const mail = renderSignInEmail("123456", url);
    expect(mail.subject).toBe("Your Papelito sign-in code: 123456");
    expect(mail.html).toContain(">123456</div>");
    expect(mail.html).toContain(url.replaceAll("&", "&amp;"));
    expect(mail.html).toContain("1 hour");
    expect(mail.html).toContain("ignore this email");
  });

  test("is in Spanish for a Spanish visitor", () => {
    const mail = renderSignInEmail("123456", url, "es");
    expect(mail.html).toContain('lang="es"');
    expect(mail.text).toContain("Escribí este código");
  });

  test("reads right to left in Arabic, with the code left to right", () => {
    const mail = renderSignInEmail("123456", url, "ar");
    expect(mail.html).toContain('dir="rtl"');
    expect(mail.html).toMatch(/<div dir="ltr"[^>]*>123456<\/div>/);
    expect(mail.subject).toContain("123456");
  });

  test("has the code and the link in plain text", () => {
    const { text } = renderSignInEmail("123456", url);
    expect(text).toContain("\n123456\n");
    expect(text).toContain(`Sign in to Papelito: ${url}`);
  });
});
