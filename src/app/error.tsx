"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { directionOf } from "@/i18n/locales";
import { APP_NAME } from "@/lib/brand";

/** A page that failed to load, inside the root layout: its language and title stay. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("error");
  const dir = directionOf(useLocale());
  return (
    <main dir={dir} className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <title>{`${t("title")} · ${APP_NAME}`}</title>
      <h1 className="font-hand text-3xl">{t("title")}</h1>
      <p>{t("body")}</p>
      <button type="button" onClick={() => retry()} className="min-h-11 rounded-lg bg-foreground px-4 font-medium text-background hover:opacity-90">
        {t("retry")}
      </button>
      <Link href="/" className="flex min-h-11 items-center underline">{t("home")}</Link>
    </main>
  );
}
