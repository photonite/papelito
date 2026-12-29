"use client";

import "./globals.css";
import { useSyncExternalStore } from "react";
import { translatorFor } from "@/i18n/translate";
import { DEFAULT_LOCALE, directionOf, isLocale, LOCALE_COOKIE, type Locale } from "@/i18n/locales";
import { APP_NAME } from "@/lib/brand";

const noChanges = () => () => {};
function cookieLocale(): Locale {
  const chosen = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([a-z]+)`))?.[1];
  return isLocale(chosen) ? chosen : DEFAULT_LOCALE;
}

/** When the root layout itself fails: a document of its own, in the language the cookie remembers once in the browser. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  const locale = useSyncExternalStore(noChanges, cookieLocale, () => DEFAULT_LOCALE);
  const t = translatorFor(locale, "error");
  return (
    <html lang={locale} dir={directionOf(locale)}>
      <body className="antialiased">
        <title>{`${t("title")} · ${APP_NAME}`}</title>
        <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
          <h1 className="text-3xl">{t("title")}</h1>
          <p>{t("body")}</p>
          <button type="button" onClick={() => retry()} className="min-h-11 rounded-lg bg-foreground px-4 font-medium text-background hover:opacity-90">
            {t("retry")}
          </button>
          {/* A full load: the app around this page is what failed. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" className="flex min-h-11 items-center underline">{t("home")}</a>
        </main>
      </body>
    </html>
  );
}
