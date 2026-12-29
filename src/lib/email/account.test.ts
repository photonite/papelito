import { describe, expect, test } from "vitest";
import { maskEmail, renderEmailChangeEmail, renderEmailChangedNotice, renderGoogleConnectedNotice, renderPasskeyAddedNotice } from "./account";

const url = "https://papelito.test/auth/confirm?token_hash=abc&type=email_change&next=%2Faccount";
const account = "https://papelito.test/account";
const at = new Date("2027-01-05T10:30:00Z");

describe("renderEmailChangeEmail", () => {
  test("carries the code, the button, the current address and the time limit", () => {
    const mail = renderEmailChangeEmail("123456", url, "alice@old.test");
    expect(mail.subject).toContain("123456");
    expect(mail.html).toContain(">123456</div>");
    expect(mail.html).toContain(url.replaceAll("&", "&amp;"));
    expect(mail.text).toContain("alice@\u200bold.\u200btest");
    expect(mail.text).toContain("1 hour");
    expect(mail.text).toContain("ignore this email");
  });

  test("is in Spanish for a Spanish visitor", () => {
    expect(renderEmailChangeEmail("123456", url, "a@b.test", "es").text).toContain("Escribí este código");
  });

  test("reads right to left in Arabic, with the code left to right", () => {
    const mail = renderEmailChangeEmail("123456", url, "a@b.test", "ar");
    expect(mail.html).toContain('dir="rtl"');
    expect(mail.html).toMatch(/<div dir="ltr"[^>]*>123456<\/div>/);
  });

  test("has the code and the link in plain text", () => {
    const { text } = renderEmailChangeEmail("123456", url, "a@b.test");
    expect(text).toContain("\n123456\n");
    expect(text).toContain(url);
  });
});

describe("security notices", () => {
  const mails = [
    renderEmailChangedNotice("alice@new.test", at, account),
    renderPasskeyAddedNotice("Chrome on Mac", at, account),
    renderGoogleConnectedNotice("alice@gmail.com", at, account),
  ];

  test("hold no sign-in link or code, only the Account page", () => {
    for (const m of mails) {
      expect(m.html).not.toMatch(/token|auth\/confirm|letter-spacing:8px/);
      expect(m.html).toContain(`href="${account}"`);
    }
  });

  test("say when, in UTC, and what to do if it wasn't you", () => {
    for (const m of mails) {
      expect(m.text).toContain("January 5, 2027");
      expect(m.text).toContain("UTC");
      expect(m.text).toMatch(/If this wasn't you/);
      expect(m.text).toContain("hola@mipapelito.com");
    }
  });

  test("the email-changed notice names the new address partly hidden", () => {
    expect(maskEmail("alice@new.test")).toBe("a***@new.test");
    expect(mails[0].text).toContain("a***@\u200bnew.\u200btest");
    expect(mails[0].text).not.toContain("alice@");
  });

  test("a passkey's name is shown as text", () => {
    const m = renderPasskeyAddedNotice('<a href="https://evil.test">x</a>', at, account);
    expect(m.html).not.toContain('<a href="https://evil.test"');
    expect(m.html).toContain("&lt;a href=");
  });

  test("the Google notice names the Google account", () => {
    expect(mails[2].text).toContain("alice@\u200bgmail.\u200bcom");
  });
});
