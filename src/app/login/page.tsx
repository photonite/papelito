import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { useLocale, useTranslations } from "next-intl";
import { directionOf } from "@/i18n/locales";
import { safeReturnPath } from "@/lib/sharing/return-path";
import { Footer } from "@/components/ui/footer";
import { SignInOptions } from "./sign-in-options";
import { Intro } from "./intro";
import { Wordmark } from "@/components/ui/wordmark";
import Link from "next/link";
import { InstallGlyph } from "@/components/ui/glyphs";

type Params = Promise<{ error?: string; next?: string; reauth?: string }>;

async function SignIn({ searchParams }: { searchParams: Params }) {
  const t = await getTranslations("login");
  const { error, next, reauth } = await searchParams;
  const path = safeReturnPath(typeof next === "string" ? next : undefined);
  return (
    <>
      {reauth === "1" && <p role="status" className="text-sm">{t("reauth")}</p>}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {t(error === "link" ? "linkFailed" : "cancelled")}
        </p>
      )}
      <SignInOptions returnTo={path === "/" ? undefined : path} />
    </>
  );
}

export default function LoginPage({ searchParams }: { searchParams: Params }) {
  const t = useTranslations("login");
  const install = useTranslations("install");
  const dir = directionOf(useLocale());
  return (
    <main dir={dir} className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col items-center gap-10 px-4 pt-16 text-center">
      <Wordmark size="lg" tagline={t("tagline")} />
      <div className="flex w-full max-w-xs flex-col gap-3">
        <Suspense>
          <SignIn searchParams={searchParams} />
        </Suspense>
        {/* Nothing to install inside the installed app. */}
        <Link href="/install" data-testid="landing-install" className="flex min-h-11 items-center justify-center gap-2 text-sm underline [@media(display-mode:standalone)]:hidden">
          <InstallGlyph />
          {install("title")}
        </Link>
      </div>
      <Intro />
      <p className="max-w-md text-xs">
        {t("privacyNote")}
      </p>
      <Footer />
    </main>
  );
}
