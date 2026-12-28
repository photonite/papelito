import { createHmac, timingSafeEqual } from "node:crypto";

export const EMAIL_CATEGORIES = ["for_you", "comments", "progress", "people", "reminders"] as const;
export type EmailCategory = (typeof EMAIL_CATEGORIES)[number];

const isCategory = (c: string): c is EmailCategory => (EMAIL_CATEGORIES as readonly string[]).includes(c);
const sign = (secret: string, user: string, categories: string[]) =>
  createHmac("sha256", secret).update(`unsub:${user}:${categories.join(",")}`).digest("base64url");

/** The query of an unsubscribe link for these categories. It never expires, so old emails keep working. */
export function unsubscribeQuery(secret: string, user: string, categories: string[]) {
  const c = [...new Set(categories.filter(isCategory))].sort();
  return new URLSearchParams({ u: user, c: c.join(","), t: sign(secret, user, c) }).toString();
}

/** The person and categories a link stands for, or null when it was not made by us. */
export function readUnsubscribe(secret: string | undefined, params: URLSearchParams): { user: string; categories: EmailCategory[] } | null {
  const user = params.get("u") ?? "";
  const categories = (params.get("c") ?? "").split(",").filter(Boolean);
  const token = params.get("t") ?? "";
  if (!secret || !/^[0-9a-f-]{36}$/i.test(user) || !categories.length || !categories.every(isCategory)) return null;
  const want = Buffer.from(sign(secret, user, [...categories].sort()));
  const got = Buffer.from(token);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  return { user, categories: categories as EmailCategory[] };
}
