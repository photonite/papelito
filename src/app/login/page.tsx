import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { useLocale, useTranslations } from "next-intl";
import { directionOf } from "@/i18n/locales";
import { safeReturnPath } from "@/lib/sharing/return-path";
import { Footer } from "@/components/ui/footer";
import { SignInOptions } from "./sign-in-options";
import { LanguageLinks } from "./language-links";
import { ThemeSwitch } from "@/components/account/theme-switch";
import { Wordmark } from "@/components/ui/wordmark";
import Link from "next/link";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("login");
  return { title: t("metaTitle") };
}

type Params = Promise<{ error?: string; next?: string }>;

async function SignIn({ searchParams }: { searchParams: Params }) {
  const t = await getTranslations("login");
  const { error, next } = await searchParams;
  const path = safeReturnPath(typeof next === "string" ? next : undefined);
  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {t(error === "link" ? "linkFailed" : "cancelled")}
        </p>
      )}
      <SignInOptions returnTo={path === "/" ? undefined : path} />
    </>
  );
}

/** Only signing in. What Papelito is lives on the landing page, at the root. */
export default function LoginPage({ searchParams }: { searchParams: Params }) {
  const t = useTranslations("login");
  const dir = directionOf(useLocale());
  return (
    <main dir={dir} data-scales-up className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col items-center gap-10 px-4 pt-16 text-center short:gap-5 short:pt-8">
      <Wordmark size="lg" />
      <div className="flex w-full max-w-xs flex-col gap-3">
        <Suspense>
          <SignIn searchParams={searchParams} />
        </Suspense>
      </div>
      <p className="max-w-md text-xs">{t("privacyNote")}</p>
      <Link href="/" data-testid="login-what-is" className="flex min-h-11 items-center text-sm underline">{t("whatIs")}</Link>
      <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
        <LanguageLinks />
        <div className="w-40">
          <ThemeSwitch />
        </div>
      </div>
      <Footer />
    </main>
  );
}
