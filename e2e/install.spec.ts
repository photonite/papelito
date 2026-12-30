import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { devices, expect, test, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { localSessionCookies } from "./local-session";

test.use({ actionTimeout: 20_000 });

/** Stands in for Chrome's install event, so the dialog path can be checked anywhere. Records when the page opens it. */
async function offerInstall(page: Page) {
  await page.evaluate(() => {
    const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: () => { (window as unknown as { prompted: number }).prompted = ((window as unknown as { prompted?: number }).prompted ?? 0) + 1; return Promise.resolve(); },
    });
    dispatchEvent(event);
  });
}
const prompted = (page: Page) => page.evaluate(() => (window as unknown as { prompted?: number }).prompted ?? 0);

test("the install page is public, shareable and in the visitor's language", async ({ browser, baseURL }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const response = await page.goto("/install");
  expect(response?.status()).toBe(200);
  expect(page.url()).toBe(`${baseURL}/install`);
  await expect(page).toHaveTitle(/Install Papelito/);
  // A computer sees its own steps; the phones' are under Other devices.
  await expect(page.getByTestId("install-desktop")).toBeVisible();
  await expect(page.getByTestId("install-ios")).not.toBeVisible();
  await page.getByText("Other devices").click();
  for (const device of ["android", "ios"]) await expect(page.getByTestId(`install-${device}`)).toBeVisible();
  await expect(page.getByTestId("install-ios")).toContainText("Add to Home Screen");
  await expect(page.locator("footer")).toContainText("Privacy");

  await offerInstall(page);
  await page.getByTestId("install-button").click();
  expect(await prompted(page)).toBe(1);
  // Each offer works once: after it is used, the page falls back to the written steps.
  await expect(page.getByTestId("install-button")).toHaveCount(0);

  await context.addCookies([{ name: "locale", value: "es", url: baseURL! }]);
  await page.goto("/install");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Poné Papelito en tu teléfono");
  await context.close();
});

/** Whether the stylesheet hides an element in the installed app: a rule under `@media (display-mode: standalone)` that matches it and sets `display: none`. */
const hiddenWhenInstalled = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((element) => {
    const rules = (list: CSSRuleList): CSSRule[] => [...list].flatMap((r) => ("cssRules" in r ? [r, ...rules((r as CSSGroupingRule).cssRules)] : [r]));
    const all = [...document.styleSheets].flatMap((sheet) => { try { return rules(sheet.cssRules); } catch { return []; } });
    // The rule is either its own selector under the media query, or nested inside the class it belongs to.
    return all.some((r) => r instanceof CSSMediaRule && r.conditionText.includes("display-mode: standalone")
      && [...r.cssRules].some((inner) => {
        const selector = inner instanceof CSSStyleRule ? inner.selectorText : r.parentRule instanceof CSSStyleRule ? r.parentRule.selectorText : null;
        return !!selector && (inner as CSSStyleRule).style?.display === "none" && element.matches(selector);
      }));
  });

test("the landing page and the footer link to the install page, except in the installed app", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/");
  await page.getByTestId("landing-install").click();
  await expect(page).toHaveURL(/\/install$/);
  await page.goto("/privacy");
  await page.getByTestId("footer-install").click();
  await expect(page).toHaveURL(/\/install$/);

  // As the installed app sees it. Chromium ignores emulating display-mode, so this reads the rule that hides them instead.
  await page.goto("/");
  expect(await hiddenWhenInstalled(page, "landing-install")).toBe(true);
  expect(await hiddenWhenInstalled(page, "footer-install")).toBe(true);
  await context.close();
});

test.describe("signed in", () => {
  test.skip(process.env.RUN_LOCAL_BOARD_E2E !== "1", "Requires explicitly enabled local Supabase test users.");

  async function withLocalUser(browser: Browser, baseURL: string | undefined, options: BrowserContextOptions, run: (page: Page) => Promise<void>) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const secret = process.env.SUPABASE_SECRET_KEY;
    if (!url || !publicKey || !secret || !["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
      throw new Error("A local Supabase URL and keys are required.");
    }
    if (!baseURL) throw new Error("Playwright's baseURL is required.");
    const admin = createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });
    const email = `install-${randomUUID().slice(0, 8)}@example.test`;
    const created = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { papelito_name: "Nora" } });
    if (created.error || !created.data.user) throw new Error("Could not create a local test user.");
    const userId = created.data.user.id;
    const context = await browser.newContext(options);
    try {
      const cookies = await localSessionCookies(url, publicKey, userId, email);
      await context.addCookies(cookies.map(({ name, value }) => ({ name, value, url: baseURL })));
      const page = await context.newPage();
      await page.goto("/");
      await expect(page.getByRole("button", { name: "Account" }).first()).toBeVisible({ timeout: 30_000 });
      await run(page);
    } finally {
      await context.close();
      await admin.auth.admin.deleteUser(userId);
    }
  }

  test("on a phone the hint offers Install, and once used it is gone for good", async ({ browser, baseURL }, testInfo) => {
    testInfo.setTimeout(90_000);
    const { defaultBrowserType: _, ...phone } = devices["Pixel 7"];
    await withLocalUser(browser, baseURL, phone, async (page) => {
      await offerInstall(page);
      const hint = page.getByTestId("install-hint");
      await expect(hint).toBeVisible({ timeout: 10_000 });
      await page.getByTestId("install-hint-install").click();
      expect(await prompted(page)).toBe(1);
      await expect(hint).toHaveCount(0);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem("promos")!).install.retired)).toBe(true);

      await page.reload();
      await expect(page.getByRole("button", { name: "Account" }).first()).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(3_500);
      await expect(hint).toHaveCount(0);
    });
  });

  test("on a phone a closed hint is snoozed, comes back after the snooze, and blocks any other promo on that page", async ({ browser, baseURL }, testInfo) => {
    testInfo.setTimeout(90_000);
    const { defaultBrowserType: _, ...phone } = devices["Pixel 7"];
    await withLocalUser(browser, baseURL, phone, async (page) => {
      // Headless Chromium always says "denied": tell the page push hasn't been asked yet, so only one-per-load holds it back.
      await page.context().addInitScript(() => Object.defineProperty(Notification, "permission", { get: () => "default" }));
      await page.reload();
      const hint = page.getByTestId("install-hint");
      await expect(hint).toBeVisible({ timeout: 10_000 });
      // A moment for the push promo while the install one is up: one promo per page load.
      await page.evaluate(() => dispatchEvent(new CustomEvent("promo", { detail: "reminder" })));
      await hint.getByRole("button", { name: "Dismiss" }).click();
      await expect(hint).toHaveCount(0);
      await page.waitForTimeout(1_000);
      await expect(page.getByTestId("push-promo")).toHaveCount(0);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem("promos")!).push)).toBeUndefined();

      await page.reload();
      await expect(page.getByRole("button", { name: "Account" }).first()).toBeVisible({ timeout: 30_000 });
      await page.waitForTimeout(3_500);
      await expect(hint).toHaveCount(0);

      // Fifteen days on, as the device remembers it.
      await page.evaluate(() => {
        const promos = JSON.parse(localStorage.getItem("promos")!);
        promos.install.until = Date.now() - 1;
        localStorage.setItem("promos", JSON.stringify(promos));
      });
      await page.reload();
      await expect(hint).toBeVisible({ timeout: 10_000 });
    });
  });

  test("a phone that saw the old hint counts it as one dismissal", async ({ browser, baseURL }, testInfo) => {
    testInfo.setTimeout(90_000);
    const { defaultBrowserType: _, ...phone } = devices["Pixel 7"];
    await withLocalUser(browser, baseURL, phone, async (page) => {
      await page.evaluate(() => { localStorage.clear(); localStorage.setItem("install-hint", "1"); });
      await page.reload();
      await expect(page.getByTestId("install-hint")).toBeVisible({ timeout: 10_000 });
      expect(await page.evaluate(() => [localStorage.getItem("install-hint"), JSON.parse(localStorage.getItem("promos")!).install.dismissals])).toEqual([null, 1]);
    });
  });

  test("on a computer there is no hint, and the menu offers Install", async ({ browser, baseURL }, testInfo) => {
    testInfo.setTimeout(90_000);
    await withLocalUser(browser, baseURL, { viewport: { width: 1280, height: 800 } }, async (page) => {
      await page.waitForTimeout(3_500);
      await expect(page.getByTestId("install-hint")).toHaveCount(0);

      await page.evaluate(() => { (window as unknown as { __installPrompt: null }).__installPrompt = null; dispatchEvent(new Event("installchange")); });
      await page.getByRole("button", { name: "Account" }).click();
      await expect(page.getByTestId("install-row")).toHaveAttribute("href", "/install");

      await offerInstall(page);
      await page.getByTestId("install-row").click();
      expect(await prompted(page)).toBe(1);
      await expect(page.locator("#account-menu")).toBeHidden();
    });
  });
});
