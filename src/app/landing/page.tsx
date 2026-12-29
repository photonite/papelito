import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { useLocale, useTranslations } from "next-intl";
import { directionOf } from "@/i18n/locales";
import { APP_NAME } from "@/lib/brand";
import { Footer } from "@/components/ui/footer";
import { Wordmark } from "@/components/ui/wordmark";
import { InstallGlyph } from "@/components/ui/glyphs";
import { quiet } from "@/components/ui/buttons";
import { Intro } from "@/app/login/intro";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("login");
  return { title: `${APP_NAME} · ${t("tagline")}` };
}

/** What Papelito is, for someone signed out: served at `/` by the proxy. Signing in itself is on /login. */
export default function LandingPage() {
  const t = useTranslations("login");
  const l = useTranslations("landing");
  const install = useTranslations("install");
  const dir = directionOf(useLocale());
  return (
    <main dir={dir} className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col items-center gap-10 px-4 pt-6 text-center">
      <nav className="flex w-full justify-end">
        <Link href="/login" className={quiet}>{l("signIn")}</Link>
      </nav>
      <Wordmark size="lg" tagline={t("tagline")} />
      <div className="flex w-full max-w-xs flex-col items-center gap-3">
        {/* As solid as Continue with Google on the sign-in page: the one thing to do here. */}
        <Link href="/login" data-testid="landing-sign-in" className="flex min-h-11 w-full items-center justify-center rounded-lg bg-foreground px-4 py-2.5 font-medium text-background hover:opacity-90">{l("getStarted")}</Link>
        {/* Nothing to install inside the installed app. */}
        <Link href="/install" data-testid="landing-install" className="flex min-h-11 items-center justify-center gap-2 text-sm underline [@media(display-mode:standalone)]:hidden">
          <InstallGlyph />
          {install("title")}
        </Link>
      </div>
      <Intro />
      <p className="max-w-md text-xs">{t("privacyNote")}</p>
      <Footer />
    </main>
  );
}
