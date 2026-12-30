import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { appBase } from "./local-session";

test.skip(process.env.RUN_LOCAL_BOARD_E2E !== "1", "Requires the local Supabase stack.");

// Supabase's Send Email hook (supabase/config.jsonc) calls the app on port 3000, whichever port this run serves.
const HOOK = "http://localhost:3000/api/auth/send-email";
const MAILPIT = "http://127.0.0.1:54324/api/v1";

const sql = (query: string) =>
  execFileSync("docker", ["exec", "supabase_db_papelito", "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt", "-c", query], { encoding: "utf8" }).trim();

/** The text of the newest email to this address, once it has arrived. */
async function mailTo(email: string) {
  let id = "";
  await expect.poll(async () => {
    const found = await (await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json();
    id = found.messages?.[0]?.ID ?? "";
    return id;
  }, { timeout: 15_000 }).not.toBe("");
  return (await (await fetch(`${MAILPIT}/message/${id}`)).json()).Text as string;
}

async function askForEmail(page: Page, email: string) {
  await page.getByRole("button", { name: "Continue with email" }).click();
  await page.getByRole("textbox", { name: "Your email" }).fill(email);
  await page.getByRole("button", { name: "Email me a sign-in code" }).click();
  await expect(page.getByText(`We sent a code to ${email}`)).toBeVisible();
}

async function giveName(page: Page, name: string) {
  await expect(page.getByRole("heading", { name: "What should we call you?" })).toBeVisible();
  await page.getByRole("textbox", { name: "Your name" }).fill(name);
  await page.getByRole("button", { name: "Continue" }).click();
}

test.describe("signing in by email from an invitation", () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { autoRefreshToken: false, persistSession: false } });
  const owner = randomUUID();
  const invited: string[] = [];

  test.beforeAll(async () => {
    const hook = await fetch(HOOK, { method: "POST" }).catch(() => null);
    test.skip(hook?.status !== 401, "Needs the app on port 3000, where Supabase's Send Email hook points: keep `npm run dev` running and use `npm run test:e2e:full`.");
    sql(`insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values ('${owner}', 'owner-${owner}@example.test', now(), '{"papelito_name":"Olga Owner"}')`);
  });

  test.afterAll(async () => {
    for (const email of invited) {
      const id = sql(`select id from auth.users where email = '${email}'`);
      if (id) await admin.auth.admin.deleteUser(id);
    }
    await admin.auth.admin.deleteUser(owner).catch(() => {});
  });

  test("a todo invite, by code", async ({ page }) => {
    const email = `mia-${randomUUID()}@example.test`;
    invited.push(email);
    const todo = randomUUID();
    const token = randomBytes(32).toString("base64url");
    sql(`insert into public.todos (id, owner_id, title) values ('${todo}', '${owner}', 'Buy the tickets');
      select set_config('request.jwt.claims', '{"sub":"${owner}","role":"authenticated"}', false);
      insert into public.todo_invites (todo_id, invited_email, token_hash) values ('${todo}', '${email}', encode(sha256(convert_to('${token}', 'UTF8')), 'hex'))`);

    await page.goto(`/s/${token}`);
    await askForEmail(page, email);
    const code = (await mailTo(email)).match(/^\d{6}$/m)?.[0];
    expect(code).toBeTruthy();
    await page.getByRole("textbox", { name: "6-digit code" }).fill(code!);
    await page.getByRole("button", { name: "Sign in" }).click();

    await giveName(page, "Mia Email");
    await expect(page).toHaveURL(`${appBase}/s/${token}`);
    await page.getByRole("button", { name: "Accept" }).click();
    await expect.poll(() => sql(`select count(*) from public.todo_members m join public.profiles p on p.id = m.user_id where m.todo_id = '${todo}' and p.display_name = 'Mia Email'`)).toBe("1");
  });

  test("a board invite, by the email's link", async ({ page }) => {
    const email = `sam-${randomUUID()}@example.test`;
    invited.push(email);
    const board = randomUUID();
    const token = randomBytes(32).toString("base64url");
    sql(`insert into public.boards (id, user_id, name, color, position, is_shared) values ('${board}', '${owner}', 'Trip', 'blue', 1, true);
      insert into public.board_invites (board_id, invited_email, token_hash) values ('${board}', '${email}', encode(sha256(convert_to('${token}', 'UTF8')), 'hex'))`);

    await page.goto(`/board-invite/${token}`);
    await askForEmail(page, email);
    // The link is built for the app's address; open it on the server under test.
    const link = new URL((await mailTo(email)).match(/https?:\/\/\S+\/auth\/confirm\S+/)![0]);
    await page.goto(`${link.pathname}${link.search}`);

    await giveName(page, "Sam Link");
    await expect(page).toHaveURL(`${appBase}/board-invite/${token}`);
    await page.getByRole("button", { name: "Join board" }).click();
    await expect.poll(() => sql(`select count(*) from public.board_members m join public.profiles p on p.id = m.user_id where m.board_id = '${board}' and p.display_name = 'Sam Link' and m.ended_at is null`)).toBe("1");
  });

  test("a used link sends you back to ask again", async ({ page }) => {
    await page.goto("/auth/confirm?token_hash=used&type=email");
    await expect(page.getByText("That sign-in link has expired or was already used. Ask for a new one below.")).toBeVisible();
  });
});
