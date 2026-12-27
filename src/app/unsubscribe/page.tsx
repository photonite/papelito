import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { directionOf } from "@/i18n/locales";
import { Footer } from "@/components/ui/footer";
import { APP_NAME } from "@/lib/brand";
import { readUnsubscribe } from "@/lib/notifications/unsubscribe";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("unsubscribe");
  return { title: t("metaTitle"), robots: { index: false } };
}

/** Opening this page changes nothing, so a link scanner can't unsubscribe anyone: the button does. */
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const t = await getTranslations("unsubscribe");
  const categories = await getTranslations("notificationSettings");
  const dir = directionOf(await getLocale());
  const query = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => typeof e[1] === "string" && e[0] !== "done"));
  const link = readUnsubscribe(process.env.NOTIFICATIONS_SECRET, query);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-6 px-4 pt-10 pb-2">
      <Link href="/" className="flex min-h-11 items-center self-start font-hand text-3xl font-bold">
        {APP_NAME}
      </Link>
      <article dir={dir} data-testid="unsubscribe" className="flex flex-col gap-4 rounded-2xl bg-surface p-6 text-sm leading-6 sm:p-8">
        {!link ? (
          <>
            <h1 className="font-hand text-3xl">{t("badTitle")}</h1>
            <p>{t("badHint")}</p>
          </>
        ) : params.done ? (
          <>
            <h1 className="font-hand text-3xl">{t("doneTitle")}</h1>
            <p>{t("doneHint")}</p>
          </>
        ) : (
          <>
            <h1 className="font-hand text-3xl">{t("title")}</h1>
            <ul className="list-disc ps-5">
              {link.categories.map((c) => <li key={c}>{categories(c)}</li>)}
            </ul>
            <p>{t("hint")}</p>
            <form method="post" action={`/api/unsubscribe?${query}`}>
              <button type="submit" className="min-h-11 rounded-full bg-foreground px-6 font-semibold text-background">{t("confirm")}</button>
            </form>
          </>
        )}
        <Link href="/?notifications=settings" className="flex min-h-11 items-center underline">{t("settings")}</Link>
      </article>
      <Footer />
    </main>
  );
}
