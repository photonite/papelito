import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { devices, expect, test, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { localSessionCookies } from "./local-session";
import { unsubscribeQuery } from "../src/lib/notifications/unsubscribe";

test.use({ actionTimeout: 20_000 });
test.skip(process.env.RUN_LOCAL_BOARD_E2E !== "1", "Requires explicitly enabled local Supabase test users.");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const admin = () => createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { autoRefreshToken: false, persistSession: false } });

async function withLocalUser(browser: Browser, baseURL: string | undefined, options: BrowserContextOptions, run: (page: Page, userId: string) => Promise<void>) {
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publicKey || !process.env.SUPABASE_SECRET_KEY || !["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
    throw new Error("A local Supabase URL and keys are required.");
  }
  const email = `channels-${randomUUID().slice(0, 8)}@example.test`;
  const created = await admin().auth.admin.createUser({ email, email_confirm: true, user_metadata: { papelito_name: "Lena" } });
  if (created.error || !created.data.user) throw new Error("Could not create a local test user.");
  const userId = created.data.user.id;
  const context = await browser.newContext(options);
  try {
    const cookies = await localSessionCookies(url, publicKey, userId, email);
    await context.addCookies(cookies.map(({ name, value }) => ({ name, value, url: baseURL! })));
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Account" }).first()).toBeVisible({ timeout: 30_000 });
    await run(page, userId);
  } finally {
    await context.close();
    await admin().auth.admin.deleteUser(userId);
  }
}

const row = (page: Page, category: string) => page.getByTestId(`channel-${category}`);
const boxes = (page: Page, category: string) => row(page, category).locator('input[type="checkbox"]');
const notify = async (userId: string) => (await admin().from("user_settings").select("notify").eq("user_id", userId).maybeSingle()).data?.notify ?? {};

test("the settings show the defaults and save one cell at a time", async ({ browser, baseURL }, testInfo) => {
  testInfo.setTimeout(90_000);
  await withLocalUser(browser, baseURL, { viewport: { width: 1280, height: 800 } }, async (page, userId) => {
    await page.getByRole("button", { name: "Notifications" }).first().click();
    await page.getByTestId("notification-settings-open").click();
    await expect(page.getByTestId("notification-settings")).toBeVisible();

    const checked = async (category: string) => Promise.all((await boxes(page, category).all()).map((b) => b.isChecked()));
    await expect(boxes(page, "for_you")).toHaveCount(2);
    expect(await checked("for_you")).toEqual([true, true]);
    expect(await checked("comments")).toEqual([true, true]);
    expect(await checked("progress")).toEqual([false, true]);
    expect(await checked("people")).toEqual([false, false]);
    expect(await checked("invitations")).toEqual([true]);
    await expect(row(page, "invitations").getByTestId("email-fixed")).toBeVisible();
    // Push is chosen for some news, and no device has it yet.
    await expect(page.getByTestId("no-push-device")).toBeVisible();
    // Headless Chromium refuses notifications: the settings say where to allow them, instead of a button that can't work.
    await expect(page.getByTestId("push-device")).toContainText("blocked");
    await expect(page.getByTestId("push-device-toggle")).toHaveCount(0);

    await boxes(page, "comments").nth(1).uncheck();
    await expect.poll(() => notify(userId)).toEqual({ comments: { email: false } });
    await boxes(page, "progress").first().check();
    await expect.poll(() => notify(userId)).toEqual({ comments: { email: false }, progress: { push: true } });

    await page.reload();
    await page.getByRole("button", { name: "Notifications" }).first().click();
    await page.getByTestId("notification-settings-open").click();
    await expect(boxes(page, "comments").nth(1)).not.toBeChecked();
    await page.getByTestId("notification-settings-back").click();
    await expect(page.getByTestId("notification-settings")).toHaveCount(0);
  });
});

test("the account menu and a link open the settings", async ({ browser, baseURL }, testInfo) => {
  testInfo.setTimeout(90_000);
  await withLocalUser(browser, baseURL, { viewport: { width: 1280, height: 800 } }, async (page) => {
    await page.getByRole("button", { name: "Account" }).first().click();
    await page.getByTestId("notification-settings-row").filter({ visible: true }).click();
    await expect(page.getByTestId("notification-settings").filter({ visible: true })).toBeVisible();

    await page.goto("/?notifications=settings");
    await expect(page.getByTestId("notification-settings")).toBeVisible({ timeout: 30_000 });
    expect(new URL(page.url()).searchParams.has("notifications")).toBe(false);
  });
});

test("in an iPhone browser, push points to installing first", async ({ browser, baseURL }, testInfo) => {
  testInfo.setTimeout(90_000);
  const { defaultBrowserType: _, ...iphone } = devices["iPhone 13"];
  await withLocalUser(browser, baseURL, iphone, async (page) => {
    await page.goto("/?notifications=settings");
    await expect(page.getByTestId("push-unavailable")).toContainText("home screen", { timeout: 30_000 });
    await expect(page.getByTestId("push-unavailable").getByRole("link")).toHaveAttribute("href", "/install");
    await expect(page.getByTestId("push-device-toggle")).toHaveCount(0);
  });
});

test("an email's unsubscribe link asks first, then turns that email off", async ({ browser, baseURL }, testInfo) => {
  testInfo.setTimeout(90_000);
  const secret = process.env.NOTIFICATIONS_SECRET;
  test.skip(!secret, "Needs NOTIFICATIONS_SECRET in .env.local");
  await withLocalUser(browser, baseURL, { viewport: { width: 1280, height: 800 } }, async (page, userId) => {
    // A visitor without a session, as a link in an email is opened.
    const visitor = await browser.newPage();
    const q = unsubscribeQuery(secret!, userId, ["comments", "progress"]);
    await visitor.goto(`/unsubscribe?${q}`);
    await expect(visitor.getByTestId("unsubscribe")).toContainText("Comments");
    // Opening the page changed nothing.
    expect(await notify(userId)).toEqual({});
    await visitor.getByRole("button", { name: "Stop emails" }).click();
    await expect(visitor.getByTestId("unsubscribe")).toContainText("Done");
    expect(await notify(userId)).toEqual({ comments: { email: false }, progress: { email: false } });

    const tampered = new URLSearchParams(q);
    tampered.set("c", "for_you");
    await visitor.goto(`/unsubscribe?${tampered}`);
    await expect(visitor.getByTestId("unsubscribe")).toContainText("doesn't work");
    await visitor.close();
    void page;
  });
});

test("a push about a card or board that is gone opens the notifications", async ({ browser, baseURL }, testInfo) => {
  testInfo.setTimeout(90_000);
  await withLocalUser(browser, baseURL, { viewport: { width: 1280, height: 800 } }, async (page) => {
    const gone = randomUUID();
    for (const path of [`/t/${gone}?from=push`, `/b/${gone}?from=push`]) {
      await page.goto(path);
      await expect(page.locator("#notifications-menu").filter({ visible: true })).toBeVisible({ timeout: 30_000 });
      expect(new URL(page.url()).pathname).toBe("/");
    }
    // Opened any other way, a missing card still says so in place.
    await page.goto(`/t/${gone}`);
    await expect(page.getByTestId("not-available")).toBeVisible({ timeout: 30_000 });
  });
});
