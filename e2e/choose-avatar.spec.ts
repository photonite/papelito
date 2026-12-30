import { randomUUID } from "node:crypto";
import { createBrowserClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Browser, type Page } from "@playwright/test";

// Runs against a local Supabase with throwaway users, never a hosted one. The app must be pointed at the same project.
test.skip(process.env.RUN_LOCAL_BOARD_E2E !== "1", "Requires explicitly enabled local Supabase test users.");
test.use({ actionTimeout: 20_000 });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const admin = () => createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { autoRefreshToken: false, persistSession: false } });
const PHOTO = "https://lh3.googleusercontent.com/a/e2e-photo";

/** A real signed-in session (the welcome step refreshes it, which a minted token can't do). */
async function signedIn(browser: Browser, baseURL: string, meta: object, run: (page: Page, userId: string) => Promise<void>) {
  if (!url || !publicKey || !["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new Error("A local Supabase URL and keys are required.");
  const email = `avatar-${randomUUID().slice(0, 8)}@example.test`;
  const password = "correct horse battery";
  const created = await admin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: meta });
  if (created.error || !created.data.user) throw new Error("Could not create a local test user.");
  const userId = created.data.user.id;
  let cookies: { name: string; value: string }[] = [];
  const client = createBrowserClient(url, publicKey, {
    isSingleton: false,
    cookies: { getAll: () => cookies, setAll: (next) => { for (const c of next) { cookies = cookies.filter((o) => o.name !== c.name); if (c.options.maxAge !== 0) cookies.push({ name: c.name, value: c.value }); } } },
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    if ((await client.auth.signInWithPassword({ email, password })).error) throw new Error("Could not sign in.");
    await context.addCookies(cookies.map(({ name, value }) => ({ name, value, url: baseURL })));
    await run(await context.newPage(), userId);
  } finally {
    await context.close();
    await admin().auth.admin.deleteUser(userId);
  }
}

const avatarOf = async (userId: string) => (await admin().from("profiles").select("avatar_url").eq("id", userId).single()).data?.avatar_url;

test("an animal and color chosen on the Account page shows at once and is kept for everyone", async ({ browser, baseURL }, testInfo) => {
  testInfo.setTimeout(90_000);
  await signedIn(browser, baseURL!, { papelito_name: "Mia" }, async (page, userId) => {
    await page.goto("/account");
    const picture = page.getByRole("region", { name: "Picture" });
    await picture.getByRole("button", { name: "Red", exact: true }).click();
    await picture.getByRole("button", { name: "Puma", exact: true }).click();
    await expect(page.getByTestId("account-avatar").locator("img")).toHaveAttribute("src", "/avatars/puma.red.svg");
    await expect(picture.getByRole("button", { name: "Puma", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("account-avatar")).toHaveAttribute("aria-busy", "false", { timeout: 20_000 });
    await expect.poll(() => avatarOf(userId)).toBe("origami:puma:red");
    await page.reload();
    await expect(page.getByTestId("account-avatar").locator("img")).toHaveAttribute("src", "/avatars/puma.red.svg");
  });
});

test("a Google account is asked for its name once, with Google's filled in, and keeps its photo", async ({ browser, baseURL }, testInfo) => {
  testInfo.setTimeout(90_000);
  await signedIn(browser, baseURL!, { full_name: "Alice Jones", avatar_url: PHOTO }, async (page, userId) => {
    // Google isn't reached in tests: its photo is any small image.
    await page.route(`${PHOTO}**`, (route) => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>' }));
    await page.goto("/");
    await expect(page).toHaveURL(/\/welcome/);
    await expect(page.getByLabel("Your name")).toHaveValue("Alice Jones");
    await expect(page.getByTestId("avatar-photo")).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).not.toHaveURL(/\/welcome/, { timeout: 20_000 });
    await page.goto("/");
    await expect(page).not.toHaveURL(/\/welcome/);
    expect(await avatarOf(userId)).toBe(PHOTO);
    const meta = (await admin().auth.admin.getUserById(userId)).data.user?.user_metadata;
    expect(meta?.papelito_name).toBe("Alice Jones");
    expect(meta?.papelito_avatar).toBeUndefined();
  });
});

test("an avatar changed on the welcome screen is saved with the name", async ({ browser, baseURL }, testInfo) => {
  testInfo.setTimeout(90_000);
  await signedIn(browser, baseURL!, {}, async (page, userId) => {
    await page.goto("/welcome");
    await page.getByTestId("welcome-change-avatar").click();
    await page.getByRole("button", { name: "Natural colors" }).click();
    await page.getByRole("button", { name: "Capybara", exact: true }).click();
    await page.getByLabel("Your name").fill("Mia");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).not.toHaveURL(/\/welcome/, { timeout: 20_000 });
    expect(await avatarOf(userId)).toBe("origami:carpincho:original");
  });
});
