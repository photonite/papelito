import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { localSessionCookies } from "./local-session";

// Runs against a local Supabase with throwaway users, never a hosted one. The app must be pointed at the same project.
test.skip(process.env.RUN_LOCAL_BOARD_E2E !== "1", "Requires explicitly enabled local Supabase test users.");

test.use({ actionTimeout: 20_000 });

test("deleting from the board asks first, can be undone, and is final once the toast ends or the page reloads", async ({ browser, baseURL }, testInfo) => {
  testInfo.setTimeout(180_000);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !publicKey || !secret || !["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
    throw new Error("A local Supabase URL and keys are required.");
  }
  if (!baseURL) throw new Error("Playwright's baseURL is required.");
  const admin = createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });
  const email = `delete-${randomUUID().slice(0, 8)}-sam@example.test`;
  const created = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { papelito_name: "Sam" } });
  if (created.error || !created.data.user) throw new Error("Could not create a local test user.");
  const userId = created.data.user.id;
  const context = await browser.newContext();
  const exists = async (title: string) => {
    const { data } = await admin.from("todos").select("id").eq("owner_id", userId).eq("title", title);
    return (data?.length ?? 0) > 0;
  };
  try {
    const cookies = await localSessionCookies(url, publicKey, userId, email);
    await context.addCookies(cookies.map(({ name, value }) => ({ name, value, url: baseURL })));
    const titles = ["Keep me", "Undo me", "Cancel me", "Time me", "Close me", "Retry me", "Hold me", "Shut me", "Escape me", "First me", "Second me", "Swipe me"];
    for (const title of titles) {
      const made = await admin.from("todos").insert({ owner_id: userId, title, kind: "todo", color: "yellow" }).select("id").single();
      if (made.error) throw new Error("Could not create a test note.");
      // A card with no placement is in Unsorted, so these are put on Focus.
      await admin.from("todo_focus").insert({ user_id: userId, todo_id: made.data.id });
    }
    const page = await context.newPage();
    await page.goto("/");
    const note = (title: string) => page.getByRole("listitem").filter({ hasText: title }).first();
    const press = async (title: string, name: RegExp) => {
      await note(title).hover();
      await note(title).getByTestId("delete").click();
      await page.getByRole("button", { name }).click();
    };
    await expect(note("Keep me")).toBeVisible({ timeout: 30_000 });
    await page.waitForLoadState("networkidle");

    // Cancelled: the note stays and nothing is sent.
    await note("Cancel me").hover();
    await note("Cancel me").getByTestId("delete").click();
    await expect(page.getByTestId("delete-confirm")).toBeVisible();
    await page.getByTestId("delete-no").click();
    await expect(note("Cancel me")).toBeVisible();
    await expect(page.getByTestId("delete-toast")).toHaveCount(0);

    // Undone: it leaves the board at once, comes back, and was never deleted.
    await press("Undo me", /yes, delete/i);
    await expect(note("Undo me")).toHaveCount(0);
    await expect(page.getByTestId("delete-toast")).toBeVisible();
    await page.getByTestId("delete-undo").click();
    await expect(note("Undo me")).toBeVisible();
    expect(await exists("Undo me")).toBe(true);

    // The toast ends: the note is deleted for good.
    await press("Time me", /yes, delete/i);
    await expect(note("Time me")).toHaveCount(0);
    expect(await exists("Time me")).toBe(true);
    await expect.poll(() => exists("Time me"), { timeout: 20_000 }).toBe(false);

    // Paused while the pointer is on it: past its 6 seconds Undo still brings the note back.
    const toast = page.getByTestId("delete-toast");
    await press("Hold me", /yes, delete/i);
    await toast.hover();
    await page.waitForTimeout(9_000);
    await expect(toast).toBeVisible();
    await page.getByTestId("delete-undo").click();
    await expect(toast).toHaveCount(0);
    await expect(note("Hold me")).toBeVisible();
    expect(await exists("Hold me")).toBe(true);

    // Closed by its button or by Escape: deleted for good at once, without waiting out the toast.
    await press("Shut me", /yes, delete/i);
    await toast.getByRole("button", { name: "Dismiss" }).click();
    await expect(toast).toHaveCount(0);
    await expect.poll(() => exists("Shut me"), { timeout: 4_000 }).toBe(false);
    await press("Escape me", /yes, delete/i);
    await page.getByTestId("delete-undo").focus();
    await page.keyboard.press("Escape");
    await expect(toast).toHaveCount(0);
    await expect.poll(() => exists("Escape me"), { timeout: 4_000 }).toBe(false);

    // A second delete replaces the toast: the first note is deleted for good, and Undo is for the second.
    await press("First me", /yes, delete/i);
    await press("Second me", /yes, delete/i);
    await expect(toast).toContainText("Second me");
    await expect.poll(() => exists("First me"), { timeout: 4_000 }).toBe(false);
    await page.getByTestId("delete-undo").click();
    await expect(note("Second me")).toBeVisible();
    expect(await exists("Second me")).toBe(true);

    // Swiped away on a touch screen: deleted for good. A short swipe springs back and keeps it.
    const touch = await browser.newContext({ hasTouch: true });
    await touch.addCookies(cookies.map(({ name, value }) => ({ name, value, url: baseURL })));
    const phone = await touch.newPage();
    await phone.goto("/");
    const phoneNote = phone.getByRole("listitem").filter({ hasText: "Swipe me" }).first();
    await expect(phoneNote).toBeVisible({ timeout: 30_000 });
    await phone.waitForLoadState("networkidle");
    await phoneNote.hover();
    await phoneNote.getByTestId("delete").click();
    await phone.getByRole("button", { name: /yes, delete/i }).click();
    const phoneToast = phone.getByTestId("delete-toast");
    await expect(phoneToast).toBeVisible();
    const cdp = await touch.newCDPSession(phone);
    const swipe = async (distance: number) => {
      const box = (await phoneToast.boundingBox())!;
      const y = box.y + box.height / 2;
      const x = box.x + 20;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      for (let step = 1; step <= 8; step++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (distance * step) / 8, y }] });
        await phone.waitForTimeout(40);
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    await swipe(30);
    await phone.waitForTimeout(300);
    await expect(phoneToast).toBeVisible();
    expect(await exists("Swipe me")).toBe(true);
    await swipe(Math.max(200, ((await phoneToast.boundingBox())!.width * 2) / 3));
    await expect(phoneToast).toHaveCount(0);
    await expect.poll(() => exists("Swipe me"), { timeout: 4_000 }).toBe(false);
    await touch.close();

    // Leaving the page: the delete is sent without waiting for the toast.
    await press("Close me", /yes, delete/i);
    await expect(note("Close me")).toHaveCount(0);
    await page.goto("about:blank");
    await expect.poll(() => exists("Close me"), { timeout: 20_000 }).toBe(false);
    expect(await exists("Keep me")).toBe(true);

    // No answer to the delete: the entry says so and offers Try again, which finishes it.
    const page2 = await context.newPage();
    let first = true;
    await page2.route("**/api/form-saves/todos/*/delete", async (route) => {
      if (first) { first = false; await route.abort(); } else await route.continue();
    });
    await page2.goto("/");
    await expect(page2.getByRole("listitem").filter({ hasText: "Retry me" }).first()).toBeVisible({ timeout: 30_000 });
    await page2.waitForLoadState("networkidle");
    const tile = page2.getByRole("listitem").filter({ hasText: "Retry me" }).first();
    await tile.hover();
    await tile.getByTestId("delete").click();
    await page2.getByRole("button", { name: /yes, delete/i }).click();
    const entry = page2.getByTestId("save-entry");
    await expect(entry).toBeVisible({ timeout: 20_000 });
    await expect(entry).toContainText("No answer came");
    expect(await exists("Retry me")).toBe(true);
    await page2.getByTestId("save-again").click();
    await expect.poll(() => exists("Retry me"), { timeout: 20_000 }).toBe(false);
    await expect(page2.getByTestId("save-entry")).toHaveCount(0);
  } finally {
    await context.close();
    await admin.auth.admin.deleteUser(userId);
  }
});
