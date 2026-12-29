import { describe, expect, test, vi } from "vitest";
import { confirmWithPasskey, deviceName, isCancel, isRefusal } from "./passkeys";

describe("deviceName", () => {
  test.each([
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "Chrome on macOS"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1", "Safari on iOS"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0", "Edge on Windows"],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0", "Firefox on Linux"],
    ["Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36", "Chrome on Android"],
    ["curl/8", "Browser"],
  ])("%s", (ua, name) => expect(deviceName(ua)).toBe(name));
});

test("a closed prompt is a cancel, a server refusal is not", () => {
  expect(isCancel({ code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY", cause: { name: "NotAllowedError" } })).toBe(true);
  expect(isCancel({ code: "ERROR_CEREMONY_ABORTED" })).toBe(true);
  expect(isCancel({ code: "webauthn_credential_not_found", name: "AuthApiError" })).toBe(false);
});

describe("confirmWithPasskey", () => {
  const auth = (before: string, after: string | null, error: unknown = null) => ({
    getUser: vi.fn().mockResolvedValue({ data: { user: { id: before } } }),
    signInWithPasskey: vi.fn().mockResolvedValue({ data: { user: after ? { id: after } : null }, error }),
    signOut: vi.fn(),
  });

  test("the same account's passkey confirms", async () => {
    const a = auth("u1", "u1");
    expect(await confirmWithPasskey(a as never)).toBe("ok");
    expect(a.signOut).not.toHaveBeenCalled();
  });

  test("another account's passkey ends signed out", async () => {
    const a = auth("u1", "u2");
    expect(await confirmWithPasskey(a as never)).toBe("otherAccount");
    expect(a.signOut).toHaveBeenCalled();
  });

  test("closing the prompt changes nothing", async () => {
    const a = auth("u1", null, { code: "ERROR_CEREMONY_ABORTED" });
    expect(await confirmWithPasskey(a as never)).toBe("cancelled");
    expect(a.signOut).not.toHaveBeenCalled();
  });
});

test("only the server's answer counts as a refusal", () => {
  expect(isRefusal({ status: 400, code: "webauthn_credential_not_found" })).toBe(true);
  expect(isRefusal({ code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY", cause: { name: "NotSupportedError" } })).toBe(false);
  expect(isRefusal(null)).toBe(false);
});
