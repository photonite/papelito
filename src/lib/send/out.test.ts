import { describe, expect, test, vi } from "vitest";
import { sendOut } from "./out";

const data = { text: "Groceries\n\n☐ eggs" };
const clipboard = (ok = true) => ({ writeText: vi.fn(() => (ok ? Promise.resolve() : Promise.reject(new Error("denied")))) });

describe("sendOut", () => {
  test("opens the share sheet with the text alone where there is one, so the title is not said twice", async () => {
    const share = vi.fn(() => Promise.resolve());
    const clip = clipboard();
    expect(await sendOut(data, { share, clipboard: clip })).toBe("shared");
    expect(share).toHaveBeenCalledWith(data);
    expect(clip.writeText).not.toHaveBeenCalled();
  });

  test("closing the sheet is a change of mind: nothing is copied", async () => {
    const clip = clipboard();
    expect(await sendOut(data, { share: () => Promise.reject(new DOMException("closed", "AbortError")), clipboard: clip })).toBe("cancelled");
    expect(clip.writeText).not.toHaveBeenCalled();
  });

  test("copies the text where there is no share sheet", async () => {
    const clip = clipboard();
    expect(await sendOut(data, { clipboard: clip })).toBe("copied");
    expect(clip.writeText).toHaveBeenCalledWith(data.text);
  });

  test("copies the text when the share sheet fails", async () => {
    expect(await sendOut(data, { share: () => Promise.reject(new DOMException("no", "NotAllowedError")), clipboard: clipboard() })).toBe("copied");
  });

  test("fails when it can neither share nor copy", async () => {
    expect(await sendOut(data, { clipboard: clipboard(false) })).toBe("failed");
    expect(await sendOut(data, {})).toBe("failed");
  });
});
