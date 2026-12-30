import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { localSessionCookies } from "./local-session";

// Runs against a local Supabase with throwaway users, never a hosted one. The app must be pointed at the same project.
test.skip(process.env.RUN_LOCAL_BOARD_E2E !== "1", "Requires explicitly enabled local Supabase test users.");

test.use({ actionTimeout: 20_000 });

/** A day in the test machine's own calendar, as the browser sees it. */
/** Unsorted, once it has finished streaming in: until then a hidden copy of each card is on the page too. */
async function unsorted(page: Page) {
  await page.goto("/b/unsorted");
  await expect(page.locator('div[hidden][id^="S:"]')).toHaveCount(0);
}

const day = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

test("a note gets a weekly time and keeps it after a reload", async ({ browser, baseURL }, testInfo) => {
  testInfo.setTimeout(120_000);
  const { admin, person, ok, run, cleanup } = await setup(browser, baseURL);
  try {
    const sam = await person("Sam");
    const id = ok(await admin.from("todos").insert({ owner_id: sam.id, title: `Standing agenda ${run}`, kind: "note" }).select("id").single()).id;
    await sam.page.goto(`/t/${id}`);
    const screen = sam.page.getByTestId("todo-screen");
    await screen.getByRole("button", { name: "Date" }).click();
    const calendar = screen.getByTestId("calendar");
    // A picked day keeps the calendar open for a time and a rule.
    await calendar.getByRole("button", { name: "Today" }).click();
    await calendar.getByRole("button", { name: "Add a time" }).click();
    await calendar.getByLabel("Time", { exact: true }).fill("10:00");
    await calendar.getByRole("button", { name: "Make it repeat" }).click();
    await calendar.getByRole("combobox", { name: "Days, weeks, months or years" }).selectOption("week");
    await calendar.getByRole("button", { name: "Done" }).click();
    await expect(calendar).toBeHidden();
    await expect.poll(async () => ok(await admin.from("todos").select("due_date, due_time, repeat").eq("id", id).single())).toMatchObject({ due_date: day(), due_time: "10:00:00", repeat: { freq: "week", every: 1, weekdays: [((new Date().getDay() + 6) % 7) + 1] } });

    await sam.page.reload();
    await expect(screen.getByTestId("repeats").first()).toBeVisible();
    await expect(screen.getByTestId("series")).toBeVisible();
    await expect(screen.getByTestId("occurrence-date")).toBeVisible();
    // A note is never overdue, even once its time has passed.
    await expect(screen.getByTestId("overdue")).toHaveCount(0);
  } finally {
    await cleanup();
  }
});

test("a time is shown in the viewer's zone with the card's own alongside", async ({ browser, baseURL }, testInfo) => {
  testInfo.setTimeout(120_000);
  const { admin, person, ok, run, cleanup } = await setup(browser, baseURL);
  try {
    const mia = await person("Mia", "America/Argentina/Buenos_Aires");
    // Madrid is an hour ahead of UTC in winter and Buenos Aires three behind: 10:00 there is 06:00 here.
    ok(await admin.from("todos").insert({ owner_id: mia.id, title: `Call ${run}`, kind: "note", due_date: "2027-01-12", due_time: "10:00", time_zone: "Europe/Madrid" }).select("id").single());
    await unsorted(mia.page);
    const card = mia.page.getByTestId("todo").filter({ hasText: `Call ${run}` });
    await expect(card).toContainText("06:00 (10:00 Madrid)");
    await card.getByTestId("note-link").click();
    await expect(mia.page.getByTestId("todo-screen").getByRole("button", { name: "Date" })).toContainText("06:00 (10:00 Madrid)");
  } finally {
    await cleanup();
  }
});

test("ticking a weekly todo marks only its current date and moves on to the next, and undo clears it", async ({ browser, baseURL }, testInfo) => {
  testInfo.setTimeout(120_000);
  const { admin, person, ok, run, cleanup } = await setup(browser, baseURL);
  try {
    const sam = await person("Sam");
    const title = `Progress ${run}`;
    const id = ok(await admin.from("todos").insert({ owner_id: sam.id, title, kind: "todo", status: "open", due_date: day(-7), repeat: { freq: "week", every: 1, weekdays: [((new Date().getDay() + 6) % 7) + 1] } }).select("id").single()).id;
    // On the board a date is in numbers, with the year only when it is not this one.
    const shown = (d: string) => new Intl.DateTimeFormat("en-US", { day: "numeric", month: "numeric", ...(d.slice(0, 4) !== day().slice(0, 4) && { year: "2-digit" }), timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
    const marks = async () => ok(await admin.from("card_occurrences").select("on_date, state").eq("series_id", id));
    await unsorted(sam.page);
    const card = sam.page.getByTestId("todo").filter({ hasText: title });
    await expect(card.getByTestId("repeats")).toBeVisible();
    await expect(card).toContainText(shown(day()));
    await card.getByTestId("complete").click();
    const toast = sam.page.getByTestId("undo-toast");
    await expect(toast).toBeVisible();
    await expect.poll(marks).toEqual([{ on_date: day(), state: "done" }]);
    // The series stays open and moves on to the next date.
    await expect(card).toContainText(shown(day(7)));
    expect(ok(await admin.from("todos").select("status").eq("id", id).single()).status).toBe("open");
    await toast.getByRole("button", { name: "Undo" }).click();
    await expect.poll(marks).toEqual([]);
  } finally {
    await cleanup();
  }
});

test("the stepper skips and writes in dates, another member sees them, and a rule change keeps them", async ({ browser, baseURL }, testInfo) => {
  testInfo.setTimeout(180_000);
  const { admin, person, ok, run, cleanup } = await setup(browser, baseURL);
  try {
    const lena = await person("Lena");
    const sam = await person("Sam");
    const board = ok(await admin.from("boards").insert({ user_id: lena.id, name: `Team ${run}`, color: "pink", position: 1, is_shared: true }).select("id").single()).id;
    ok(await admin.from("board_members").insert({ board_id: board, user_id: sam.id }));
    const id = ok(await admin.from("todos").insert({ owner_id: lena.id, title: `Standing agenda ${run}`, kind: "note", due_date: day(-7), repeat: { freq: "day", every: 1 } }).select("id").single()).id;
    ok(await admin.from("board_cards").insert({ board_id: board, todo_id: id }));

    await sam.page.goto(`/t/${id}`);
    const series = sam.page.getByTestId("todo-screen").getByTestId("series");
    await expect(series.getByTestId("occurrence-state")).toHaveText("Nothing yet");
    // A note has no done, only skipping.
    await expect(series.getByRole("button", { name: "Mark this date done" })).toHaveCount(0);
    await series.getByRole("button", { name: "Next date" }).click();
    await series.getByRole("button", { name: "Skip this date" }).click();
    await expect(series.getByTestId("occurrence-state")).toHaveText("Skipped");
    await expect.poll(async () => ok(await admin.from("card_occurrences").select("on_date, state").eq("series_id", id))).toEqual([{ on_date: day(1), state: "skipped" }]);

    await series.getByRole("button", { name: "Previous date" }).click();
    await series.getByRole("button", { name: "Write in this date" }).click();
    await expect(sam.page).not.toHaveURL(new RegExp(`/t/${id}$`));
    const occurrence = sam.page.getByTestId("todo-screen");
    await expect(occurrence.getByRole("heading", { level: 2 })).toContainText(`Standing agenda ${run} · ${day()}`);
    await occurrence.getByRole("button", { name: "Description (optional)" }).click();
    await occurrence.getByRole("textbox", { name: "Description" }).fill(`Budget review ${run}`);
    await occurrence.getByRole("textbox", { name: "Description" }).blur();
    await expect(occurrence.getByTestId("description")).toHaveText(`Budget review ${run}`);

    await lena.page.goto(`/t/${id}`);
    const theirs = lena.page.getByTestId("todo-screen").getByTestId("series");
    await expect(theirs.getByTestId("occurrence-state")).toHaveText("Written in");
    await expect(theirs.getByTestId("occurrence-content")).toContainText(`Budget review ${run}`);
    // Only the written-in date has a card, and it is not one of the series' own cards.
    expect(ok(await admin.from("todos").select("occurrence_date").eq("parent_id", id))).toEqual([{ occurrence_date: day() }]);
    await expect(lena.page.getByTestId("subtask")).toHaveCount(0);
    // The series' activity says the date was written in, once, though the card was made and then written in.
    await expect(lena.page.locator('[data-kind="occurrence_written"]')).toHaveCount(1);
    await expect(lena.page.locator('[data-kind="occurrence_written"]')).toContainText("Sam wrote in");

    // Every other day from tomorrow: today is no longer on the rule, but what was kept for it stays.
    ok(await admin.from("todos").update({ due_date: day(1), repeat: { freq: "day", every: 2 } }).eq("id", id));
    await lena.page.reload();
    await theirs.getByRole("button", { name: new RegExp(String(new Date().getDate())) }).first().click();
    await expect(theirs.getByTestId("occurrence-state")).toContainText("no longer on the rule");
    await expect(theirs.getByTestId("occurrence-content")).toContainText(`Budget review ${run}`);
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
  async function person(name: string, timezoneId?: string): Promise<{ id: string; page: Page }> {
    const email = `series-${run}-${name.toLowerCase()}@example.test`;
    const created = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { papelito_name: name } });
    if (created.error || !created.data.user) throw new Error("Could not create a local test user.");
    ids.push(created.data.user.id);
    const cookies = await localSessionCookies(url!, publicKey!, created.data.user.id, email);
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId });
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
