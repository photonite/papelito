import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { localSessionCookies } from "./local-session";

// Runs against a local Supabase with throwaway users, never a hosted one. The app must be pointed at the same project.
test.skip(process.env.RUN_LOCAL_BOARD_E2E !== "1", "Requires explicitly enabled local Supabase test users.");

test.use({ actionTimeout: 20_000 });

test("people and cards are mentioned by picking them, and the owner's mention of an address invites it", async ({ browser, baseURL }, testInfo) => {
  testInfo.setTimeout(180_000);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !publicKey || !secret || !["127.0.0.1", "localhost"].includes(new URL(url).hostname) || new URL(url).port !== "54321") {
    throw new Error("Local Supabase URL and keys are required.");
  }
  if (!baseURL) throw new Error("Playwright's baseURL is required.");
  const admin = createClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });
  const ids: string[] = [];
  const contexts: BrowserContext[] = [];
  const run = randomUUID().slice(0, 8);

  async function person(name: string): Promise<{ id: string; email: string; page: Page }> {
    const email = `mentions-${run}-${name.toLowerCase()}@example.test`;
    const created = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { papelito_name: name } });
    if (created.error || !created.data.user) throw new Error("Could not create a local test user.");
    ids.push(created.data.user.id);
    const cookies = await localSessionCookies(url!, publicKey!, created.data.user.id, email);
    const context = await browser.newContext();
    contexts.push(context);
    await context.addCookies(cookies.map(({ name: n, value }) => ({ name: n, value, url: baseURL! })));
    return { id: created.data.user.id, email, page: await context.newPage() };
  }
  const ok = <T,>(result: { data: T; error: { message: string } | null }): NonNullable<T> => {
    if (result.error) throw new Error(result.error.message);
    return result.data as NonNullable<T>;
  };
  const unread = async (userId: string, card: string) =>
    ok(await admin.from("notifications").select("kind").eq("user_id", userId).eq("todo_id", card).is("read_at", null)).map((n) => n.kind).sort();

  try {
    const lena = await person("Lena");
    const sam = await person("Sam");
    const ravi = await person("Ravi");
    const dana = `mentions-${run}-dana@example.test`;
    const card = ok(await admin.from("todos").insert({ owner_id: lena.id, title: `Trip ${run}` }).select("id").single()).id;
    const groceries = ok(await admin.from("todos").insert({ owner_id: sam.id, title: `Groceries ${run}`, color: "green" }).select("id").single()).id;
    ok(await admin.from("todo_members").insert({ todo_id: card, user_id: sam.id }));
    const board = ok(await admin.from("boards").insert({ user_id: lena.id, name: `Travel ${run}`, color: "blue", position: 1, is_shared: true }).select("id").single()).id;
    ok(await admin.from("board_members").insert({ board_id: board, user_id: ravi.id }));
    ok(await admin.from("board_cards").insert({ board_id: board, todo_id: card }));
    ok(await admin.from("invite_contacts").insert({ owner_id: lena.id, canonical: dana, email: dana, last_invited_at: new Date().toISOString() }));

    // A member's list: the people on the card, the board person included, never themself and no addresses.
    await sam.page.goto(`/t/${card}`);
    const screen = sam.page.locator('[data-testid="todo-screen"]:visible');
    const composer = screen.getByRole("textbox", { name: /write a comment/i });
    await composer.click();
    await composer.pressSequentially("@");
    const options = screen.getByTestId("mention-option");
    await expect(options).toHaveText([/Lena$/, /Ravi$/]);
    await expect(composer).toHaveAttribute("aria-expanded", "true");
    await composer.pressSequentially("ra");
    await expect(options).toHaveText([/Ravi$/]);
    // Picked with the keyboard alone.
    await composer.press("Enter");
    await composer.pressSequentially("can you check?");
    await composer.press("ControlOrMeta+Enter");
    const posted = screen.getByTestId("comment").last();
    await expect(posted.getByTestId("mention")).toHaveText("@Ravi");
    await expect.poll(() => unread(ravi.id, card)).toEqual(["mentioned"]);
    await expect.poll(() => unread(lena.id, card)).toEqual(["commented"]);

    // Typed without picking: text, and nobody new is told.
    await composer.pressSequentially("@Lena thanks");
    await composer.press("Escape");
    await composer.press("ControlOrMeta+Enter");
    await expect(screen.getByTestId("comment").last()).toContainText("@Lena thanks");
    await expect(screen.getByTestId("comment").last().getByTestId("mention")).toHaveCount(0);
    expect(await unread(lena.id, card)).toEqual(["commented"]);

    // A card in the description, picked with the pointer: it opens that card.
    await screen.getByRole("button", { name: "Description (optional)" }).click();
    const description = screen.getByRole("textbox", { name: "Description" });
    await description.pressSequentially("bring #groc");
    await screen.getByTestId("mention-option").filter({ hasText: "Groceries" }).click();
    await description.blur();
    const link = screen.getByTestId("description").getByTestId("mention");
    await expect(link).toHaveText(`#Groceries ${run}`);
    await expect(link).toHaveAttribute("href", `/t/${groceries}`);

    // Lena can't open Groceries: she sees only that it is a private card.
    await lena.page.goto(`/t/${card}`);
    const lenaScreen = lena.page.locator('[data-testid="todo-screen"]:visible');
    await expect(lenaScreen.getByTestId("description").getByTestId("mention")).toHaveText("#private card");

    // The owner mentions a remembered address: it is invited, and Undo takes it back with no email.
    const lenaComposer = lenaScreen.getByRole("textbox", { name: /write a comment/i });
    await lenaComposer.click();
    await lenaComposer.pressSequentially("@mentions-");
    await lenaScreen.getByTestId("mention-option").filter({ hasText: dana }).click();
    await lenaComposer.press("ControlOrMeta+Enter");
    const toast = lena.page.getByTestId("mention-invite-toast");
    await expect(toast).toContainText(dana);
    await lena.page.getByTestId("mention-invite-undo").click();
    const invite = async () => ok(await admin.from("todo_invites").select("id, revoked_at").eq("todo_id", card).eq("invited_email", dana).order("created_at"));
    await expect.poll(async () => (await invite()).map((i) => !!i.revoked_at)).toEqual([true]);
    const attempts = async (inviteId: string) => ok(await admin.from("invite_email_attempts").select("invite_id").eq("invite_id", inviteId)).length;
    expect(await attempts((await invite())[0].id)).toBe(0);
    await expect(lenaScreen.getByTestId("comment").last().getByTestId("mention")).toHaveText("@someone");

    // Again, and this time the toast runs out: the email goes.
    await lenaComposer.pressSequentially("@mentions-");
    await lenaScreen.getByTestId("mention-option").filter({ hasText: dana }).click();
    await lenaComposer.press("ControlOrMeta+Enter");
    await expect(toast).toBeVisible();
    await expect(toast).toBeHidden({ timeout: 15_000 });
    const second = (await invite()).at(-1)!;
    await expect.poll(() => attempts(second.id)).toBe(1);
    await expect(lenaScreen.getByTestId("comment").last().getByTestId("mention")).toHaveText(`@${dana}`);

    // Sam sees the pending invite only as "invited person", and its person's name once they join, without a reload.
    const samLast = screen.getByTestId("comment").last().getByTestId("mention");
    await expect(samLast).toHaveText("@invited person");
    const joined = await admin.auth.admin.createUser({ email: dana, email_confirm: true, user_metadata: { papelito_name: "Dana" } });
    if (joined.error || !joined.data.user) throw new Error("Could not create Dana.");
    ids.push(joined.data.user.id);
    ok(await admin.from("todo_invites").update({ accepted_by: joined.data.user.id, accepted_at: new Date().toISOString() }).eq("id", second.id));
    ok(await admin.from("todo_members").insert({ todo_id: card, user_id: joined.data.user.id }));
    await expect(samLast).toHaveText("@Dana", { timeout: 15_000 });
  } finally {
    for (const context of contexts) await context.close();
    for (const id of ids) await admin.auth.admin.deleteUser(id);
  }
});
