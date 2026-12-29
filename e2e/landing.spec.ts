import { expect, test } from "@playwright/test";

test("signed out, the root is the landing page and sign-in has its own page", async ({ browser, baseURL }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  // The sample board's title.
  const sampleBoard = () => page.getByText("Weekend trip", { exact: true });

  await page.goto("/");
  expect(page.url()).toBe(`${baseURL}/`);
  await expect(sampleBoard()).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).not.toBeVisible();

  await page.getByTestId("landing-sign-in").click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await expect(sampleBoard()).not.toBeVisible();
  await expect(page).toHaveTitle(/^Sign in · Papelito$/);

  await page.getByTestId("login-what-is").click();
  await expect(page).toHaveURL(`${baseURL}/`);
  await expect(sampleBoard()).toBeVisible();

  await page.goto("/landing");
  expect(page.url()).toBe(`${baseURL}/`);
  await context.close();
});

for (const [name, viewport] of [["a big screen", { width: 2560, height: 1440 }], ["a laptop", { width: 1366, height: 768 }], ["a phone", { width: 390, height: 844 }], ["a small phone", { width: 375, height: 667 }]] as const) {
  test(`the landing, sign-in and reading pages fit one screen on ${name}, so the footer is in view`, async ({ browser }) => {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const fits = async () => {
      const { height, width } = await page.evaluate(() => ({ height: document.documentElement.scrollHeight, width: document.documentElement.scrollWidth }));
      expect(height).toBeLessThanOrEqual(viewport.height);
      expect(width).toBeLessThanOrEqual(viewport.width);
      await expect(page.locator("footer")).toBeInViewport();
    };
    await page.goto("/");
    await expect(page.getByText("Weekend trip", { exact: true })).toBeVisible();
    await fits();
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    await fits();
    // Reading pages keep their text in a box that scrolls instead.
    for (const path of ["/install", "/privacy"]) {
      await page.goto(path);
      await expect(page.getByTestId("page-back")).toBeVisible();
      await fits();
    }
    await context.close();
  });
}

test("the sign-in page asks for an email only once email is chosen", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/login");
  const email = page.getByRole("textbox", { name: "Your email" });
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await expect(email).not.toBeVisible();

  await page.getByRole("button", { name: "Continue with email" }).click();
  await expect(email).toBeFocused();
  await expect(page.getByRole("button", { name: "Continue with Google" })).not.toBeVisible();

  await page.getByRole("button", { name: "Other ways to sign in" }).click();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await context.close();
});
