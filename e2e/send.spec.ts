import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { localSessionCookies } from "./local-session";

// Runs against a local Supabase with throwaway users, never a hosted one. The app must be pointed at the same project.
test.skip(process.env.RUN_LOCAL_BOARD_E2E !== "1", "Requires explicitly enabled local Supabase test users.");

test.use({ actionTimeout: 20_000 });

// The device's share sheet, stubbed: what it was handed is kept on the page to be read back.
const withShareSheet = () => {
  Object.defineProperty(navigator, "share", { configurable: true, value: async (data: ShareData) => { (window as unknown as { shared: ShareData[] }).shared = [...((window as unknown as { shared?: ShareData[] }).shared ?? []), data]; } });
};
// A browser with no share sheet, such as Firefox on a computer.
const withoutShareSheet = () => {
  Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
};

test("a card is sent as text: to the share sheet where there is one, copied where not, and sending changes nothing", async ({ browser, baseURL }, testInfo) => {
  testInfo.setTimeout(180_000);
  const { admin, person, ok, run, cleanup } = await setup(browser, baseURL);
  try {
    const sam = await person("Sam");
    const made = async (title: string, extra: Record<string, unknown> = {}) => ok(await admin.from("todos").insert({ owner_id: sam.id, title, ...extra }).select("id").single()).id;
    const list = await made(`Groceries ${run}`, { kind: "note" });
    const milk = await made(`milk ${run}`, { parent_id: list, status: "done" });
    await made(`eggs ${run}`, { parent_id: list });
    await made(`brands ${run}`, { parent_id: list, kind: "note" });
    ok(await admin.from("todos").update({ description: `for Saturday, see #[c:${milk}]` }).eq("id", list));
    ok(await admin.from("todo_entries").insert({ todo_id: list, author_id: sam.id, author_name: "Sam", body: `Secret comment ${run}` }));
    const counts = async () => {
      const ids = (ok(await admin.from("todos").select("id").eq("owner_id", sam.id)) as { id: string }[]).map((r) => r.id);
      return [(await admin.from("todo_activity").select("*", { count: "exact", head: true }).in("todo_id", ids)).count, (await admin.from("notifications").select("*", { count: "exact", head: true }).eq("user_id", sam.id)).count].join(",");
    };
    const before = await counts();
    const expected = `Groceries ${run}\n\nfor Saturday, see #milk ${run}\n\n☑ milk ${run}\n☐ eggs ${run}\nbrands ${run}`;

    // With a share sheet: the text goes to it, the menu closes, and nothing is said.
    await sam.page.addInitScript(withShareSheet);
    await sam.page.goto(`/t/${list}`);
    await sam.page.waitForLoadState("networkidle");
    const detail = sam.page.getByTestId("detail");
    // The toolbar holds the style control and the more-actions menu, which holds the rest.
    for (const moved of ["board-button", "send-button", "export-card-button", "kind-button", "delete-card"]) await expect(detail.getByTestId(moved)).toBeHidden();
    await detail.getByTestId("card-more").click();
    const more = sam.page.getByTestId("card-more-menu");
    for (const row of ["board-button", "send-button", "export-card-button", "kind-button", "delete-card"]) await expect(more.getByTestId(row)).toBeVisible();
    await expect(more.getByTestId("send-button")).toHaveAccessibleName("Send card");
    // A note offers to become a todo, by name, not a switch.
    await expect(more.getByTestId("kind-button")).toContainText("Convert to todo");
    await testInfo.attach("more-menu", { body: await sam.page.screenshot(), contentType: "image/png" });
    await more.getByTestId("send-button").click();
    await expect(more).toBeHidden();
    const menu = sam.page.locator(`#send-${list}`);
    await expect(menu).toBeVisible();
    await testInfo.attach("send-menu", { body: await sam.page.screenshot(), contentType: "image/png" });
    await menu.getByTestId("send-text").click();
    await expect(menu).toBeHidden();
    const shared = await sam.page.evaluate(() => (window as unknown as { shared: ShareData[] }).shared);
    expect(shared).toEqual([{ text: expected }]);
    expect(shared[0].text).not.toContain("Secret comment");
    await expect(sam.page.getByTestId("send-toast")).toHaveCount(0);

    // Closing the menu without choosing sends nothing.
    await detail.getByTestId("card-more").click();
    await more.getByTestId("send-button").click();
    await expect(menu).toBeVisible();
    await sam.page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    expect(await sam.page.evaluate(() => (window as unknown as { shared: ShareData[] }).shared.length)).toBe(1);

    // Without a share sheet: the text is copied and the app says so.
    const other = await sam.page.context().browser()!.newContext({ viewport: { width: 1280, height: 800 }, permissions: ["clipboard-read", "clipboard-write"] });
    await other.addCookies(await sam.page.context().cookies());
    const desk = await other.newPage();
    await desk.addInitScript(withoutShareSheet);
    await desk.goto(`/t/${list}`);
    // The instant placeholder gives way to the card once the page has loaded.
    await desk.waitForLoadState("networkidle");
    await desk.getByTestId("detail").getByTestId("card-more").click();
    await desk.getByTestId("card-more-menu").getByTestId("send-button").click();
    await desk.locator(`#send-${list}`).getByTestId("send-text").click();
    await expect(desk.getByTestId("send-toast")).toContainText("Copied");
    await expect(desk.locator(`#send-${list}`)).toBeHidden();
    expect(await desk.evaluate(() => navigator.clipboard.readText())).toBe(expected);
    await other.close();
    expect(await counts()).toBe(before);

    // A member who is not the owner can send, export and leave, but not change the kind or delete.
    const lena = await person("Lena");
    ok(await admin.from("todo_members").insert({ todo_id: list, user_id: lena.id }));
    await lena.page.goto(`/t/${list}`);
    await lena.page.waitForLoadState("networkidle");
    await lena.page.getByTestId("detail").getByTestId("card-more").click();
    // The menu on screen: a card screen visited before can still be in the document, hidden.
    const hers = lena.page.getByTestId("card-more-menu").filter({ visible: true });
    for (const row of ["send-button", "export-card-button", "leave-card"]) await expect(hers.getByTestId(row)).toBeVisible();
    for (const row of ["kind-button", "delete-card"]) await expect(hers.getByTestId(row)).toHaveCount(0);

    // While a change of kind or a delete is being confirmed, the menu, and Send with it, is not offered.
    const chore = await made(`Chore ${run}`);
    await sam.page.goto(`/t/${chore}`);
    await sam.page.waitForLoadState("networkidle");
    await detail.getByTestId("card-more").click();
    await more.getByTestId("kind-button").click();
    await expect(detail.getByTestId("card-more")).toHaveCount(0);
    await detail.getByRole("button", { name: "Cancel" }).click();
    await detail.getByTestId("card-more").click();
    await more.getByTestId("delete-card").click();
    await expect(more).toBeHidden();
    await expect(detail.getByText(/delete/i)).toBeVisible();
    await expect(detail.getByTestId("card-more")).toHaveCount(0);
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
    const email = `send-${run}-${name.toLowerCase()}@example.test`;
    const created = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { papelito_name: name } });
    if (created.error || !created.data.user) throw new Error("Could not create a local test user.");
    ids.push(created.data.user.id);
    const cookies = await localSessionCookies(url!, publicKey!, created.data.user.id, email);
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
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
