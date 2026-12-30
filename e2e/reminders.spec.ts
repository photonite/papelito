import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { localSessionCookies } from "./local-session";

// Runs against a local Supabase with throwaway users, never a hosted one. The app must be pointed at the same project.
test.skip(process.env.RUN_LOCAL_BOARD_E2E !== "1", "Requires explicitly enabled local Supabase test users.");

test.use({ actionTimeout: 20_000 });

test("a person sets reminders on a shared card, is reminded, and nobody else sees or gets them", async ({ browser, baseURL }, testInfo) => {
  testInfo.setTimeout(150_000);
  const secret = process.env.NOTIFICATIONS_SECRET;
  test.skip(!secret, "Needs NOTIFICATIONS_SECRET in .env.local");
  const { admin, person, ok, run, cleanup } = await setup(browser, baseURL);
  try {
    const lena = await person("Lena");
    const sam = await person("Sam");
    // A weekday standup at 10:00 Madrid time, that Sam is on too.
    const id = ok(await admin.from("todos").insert({
      owner_id: lena.id, title: `Standup ${run}`, kind: "note", due_date: "2027-01-04", due_time: "10:00", time_zone: "Europe/Madrid",
      repeat: { freq: "week", every: 1, weekdays: [1, 2, 3, 4, 5] },
    }).select("id").single()).id;
    ok(await admin.from("todo_members").insert({ todo_id: id, user_id: sam.id }).select());

    await lena.page.goto(`/t/${id}`);
    const screen = lena.page.getByTestId("todo-screen");
    // With the keyboard only: the bell opens the reminders, a quick choice adds one.
    await screen.getByTestId("reminders-button").focus();
    await lena.page.keyboard.press("Enter");
    const panel = screen.getByTestId("reminders");
    await expect(panel).toContainText("Only you see yours");
    await panel.getByRole("button", { name: "1 hour before" }).focus();
    await lena.page.keyboard.press("Enter");
    await expect(panel.getByTestId("reminder")).toHaveText(/1 hour before each time/);
    // One panel at a time: sharing closes the reminders, and the bell closes sharing.
    await screen.getByRole("button", { name: "Share" }).click();
    await expect(panel).toHaveCount(0);
    await screen.getByTestId("reminders-button").click();
    await expect(screen.getByRole("region", { name: "People" })).toHaveCount(0);
    await expect(panel).toBeVisible();
    // Each panel closes from its own button too.
    await panel.getByRole("button", { name: "Close" }).click();
    await expect(panel).toHaveCount(0);
    await screen.getByRole("button", { name: "Share" }).click();
    await screen.getByRole("region", { name: "People" }).getByRole("button", { name: "Close" }).click();
    await expect(screen.getByRole("region", { name: "People" })).toHaveCount(0);
    await screen.getByTestId("reminders-button").click();

    // A moment of her own, tomorrow at 9:00.
    await panel.getByRole("button", { name: "Pick a time" }).click();
    await panel.getByRole("button", { name: "When to remind you" }).click();
    const calendar = panel.getByTestId("calendar");
    await calendar.getByRole("button", { name: "Tomorrow" }).click();
    // A moment always has a time: 9:00 unless another is set, and no past day can be picked.
    await expect(calendar.getByRole("button", { name: "Add a time" })).toHaveCount(0);
    await calendar.getByRole("button", { name: "Done" }).click();
    // Closing the picker with a moment saves it: there is nothing else to press.
    await expect(panel.getByRole("button", { name: "Save reminder: At a moment" })).toHaveCount(0);
    await expect(panel.getByTestId("reminder")).toHaveCount(2);
    await expect(panel.getByTestId("reminder").filter({ hasNotText: "each time" })).toContainText("09:00");
    // Shown at once, saved a moment later.
    await expect.poll(async () => ok(await admin.from("reminders").select("mode").eq("card_id", id).order("created_at"))).toEqual([{ mode: "each_time" }, { mode: "once" }]);

    // On her board the card shows a bell; on Sam's it does not, and his card screen has none of hers.
    await lena.page.goto("/b/unsorted");
    await expect(lena.page.getByTestId("todo").filter({ hasText: `Standup ${run}` }).getByTestId("note-reminder").first()).toBeAttached();
    await sam.page.goto("/b/unsorted");
    // The board on screen: a page visited before can still be in the document, hidden.
    const samsCard = sam.page.getByTestId("todo").filter({ hasText: `Standup ${run}`, visible: true });
    await expect(samsCard).toBeVisible();
    await expect(samsCard.getByTestId("note-reminder")).toHaveCount(0);
    await sam.page.goto(`/t/${id}`);
    await sam.page.getByTestId("todo-screen").getByTestId("reminders-button").click();
    await expect(sam.page.getByTestId("reminders")).toContainText("No reminders yet");

    // A reminder due in a few seconds: the sender works out its moment, then fires it.
    const soon = ok(await admin.from("reminders").insert({ user_id: lena.id, card_id: id, mode: "once", zone: "Europe/Madrid", at: new Date(Date.now() + 3000).toISOString() }).select("id").single()).id;
    const send = () => fetch(`${baseURL}/api/notifications/send`, { method: "POST", headers: { authorization: `Bearer ${secret}` } });
    expect((await send()).status).toBe(200);
    await expect.poll(async () => {
      await send();
      return ok(await admin.from("notifications").select("kind, todo_id, actor_name").eq("user_id", lena.id).eq("kind", "reminder"));
    }, { timeout: 30_000, intervals: [2000] }).toEqual([{ kind: "reminder", todo_id: id, actor_name: "" }]);
    // Once fired, it is let go of on the sender's next tick.
    await expect.poll(async () => { await send(); return ok(await admin.from("reminders").select("id").eq("id", soon)); }, { timeout: 30_000, intervals: [2000] }).toEqual([]);
    expect(ok(await admin.from("notifications").select("id").eq("user_id", sam.id).eq("kind", "reminder"))).toEqual([]);
  } finally {
    await cleanup();
  }
});

test("setting a reminder offers push once, closing it asks nothing, and a blocked browser is never offered it", async ({ browser, baseURL }, testInfo) => {
  testInfo.setTimeout(90_000);
  const { admin, person, ok, run, cleanup } = await setup(browser, baseURL);
  try {
    const lena = await person("Lena");
    const sam = await person("Sam");
    const card = async (owner: string) => ok(await admin.from("todos").insert({
      owner_id: owner, title: `Call ${run}`, due_date: "2027-01-04", due_time: "10:00", time_zone: "Europe/Madrid",
    }).select("id").single()).id;
    const addReminder = async (page: Page, id: string) => {
      await page.goto(`/t/${id}`);
      await page.getByTestId("todo-screen").getByTestId("reminders-button").click();
      await page.getByTestId("reminders").getByRole("button", { name: "1 hour before" }).click();
      await expect(page.getByTestId("reminder")).toHaveCount(1);
    };
    const promos = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("promos") ?? "{}"));

    // Lena's browser could be asked: the promo offers the reminder as a push. Headless Chromium always says "denied",
    // so her page is told it hasn't been asked yet, and counts any ask.
    await lena.page.context().addInitScript(() => {
      Object.defineProperty(Notification, "permission", { get: () => "default" });
      Notification.requestPermission = async () => { (window as unknown as { asked: number }).asked = ((window as unknown as { asked?: number }).asked ?? 0) + 1; return "default"; };
    });
    await addReminder(lena.page, await card(lena.id));
    const promo = lena.page.getByTestId("push-promo");
    await expect(promo).toContainText("Get this reminder as a push on this device?");
    await promo.getByRole("button", { name: "Dismiss" }).click();
    await expect(promo).toHaveCount(0);
    // Closing asked the browser nothing: only a snooze is kept.
    expect(await lena.page.evaluate(() => (window as unknown as { asked?: number }).asked ?? 0)).toBe(0);
    expect((await promos(lena.page)).push.dismissals).toBe(1);
    await addReminder(lena.page, await card(lena.id));
    await lena.page.waitForTimeout(1_000);
    await expect(promo).toHaveCount(0);

    // Sam's browser blocks notifications: no promo, and it is retired there.
    await addReminder(sam.page, await card(sam.id));
    await expect.poll(async () => (await promos(sam.page)).push?.retired).toBe(true);
    await expect(sam.page.getByTestId("push-promo")).toHaveCount(0);
  } finally {
    await cleanup();
  }
});

async function setup(browser: import("@playwright/test").Browser, baseURL: string | undefined) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !publicKey || !secret || !["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new Error("A local Supabase URL and keys are required.");
  if (!baseURL) throw new Error("Playwright's baseURL is required.");
  const admin = createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });
  const ids: string[] = [];
  const contexts: BrowserContext[] = [];
  const run = randomUUID().slice(0, 8);
  async function person(name: string): Promise<{ id: string; page: Page }> {
    const email = `reminders-${run}-${name.toLowerCase()}@example.test`;
    const created = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { papelito_name: name } });
    if (created.error || !created.data.user) throw new Error("Could not create a local test user.");
    ids.push(created.data.user.id);
    const cookies = await localSessionCookies(url!, publicKey!, created.data.user.id, email);
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: "Europe/Madrid" });
    contexts.push(context);
    await context.addCookies(cookies.map(({ name: n, value }) => ({ name: n, value, url: baseURL! })));
    return { id: created.data.user.id, page: await context.newPage() };
  }
  const ok = <T,>(result: { data: T; error: { message: string } | null }): NonNullable<T> => {
    if (result.error) throw new Error(result.error.message);
    return result.data as NonNullable<T>;
  };
  const cleanup = async () => {
    for (const context of contexts) await context.close();
    for (const id of ids) await admin.auth.admin.deleteUser(id);
  };
  return { admin, person, ok, run, cleanup };
}
