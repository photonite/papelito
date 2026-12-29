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
