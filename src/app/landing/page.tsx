import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { useLocale, useTranslations } from "next-intl";
import { directionOf } from "@/i18n/locales";
import { APP_NAME } from "@/lib/brand";
import { Footer } from "@/components/ui/footer";
import { Wordmark } from "@/components/ui/wordmark";
import { InstallGlyph } from "@/components/ui/glyphs";
import { ThemeSwitch } from "@/components/account/theme-switch";
import { DemoBoard } from "@/app/login/demo-board";
import { LanguageLinks } from "@/app/login/language-links";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("login");
  return { title: `${APP_NAME} · ${t("tagline")}` };
}

const points = [
  { color: "yellow", tilt: "-rotate-2", n: 1 },
  { color: "pink", tilt: "rotate-2", n: 2 },
  { color: "blue", tilt: "-rotate-1", n: 3 },
] as const;

/** What Papelito is, for someone signed out: served at `/` by the proxy. It fits one screen, the sample board taking the height that is left, so the footer is always in view. Signing in itself is on /login. */
export default function LandingPage() {
  const t = useTranslations("login");
  const l = useTranslations("landing");
  const install = useTranslations("install");
  const dir = directionOf(useLocale());
  return (
    <main dir={dir} data-scales-up className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col items-center gap-4 px-4 pt-2 text-center sm:gap-5 short:gap-2">
      <nav className="flex w-full items-center justify-center gap-x-4 sm:justify-start">
        <LanguageLinks />
        <div className="w-28">
          <ThemeSwitch />
        </div>
      </nav>
      <Wordmark size="lg" tagline={t("tagline")} />
      <div className="flex w-full max-w-xs flex-col items-center gap-1">
        {/* As solid as Continue with Google on the sign-in page: the one thing to do here. */}
        <Link href="/login" data-testid="landing-sign-in" className="flex min-h-11 w-full items-center justify-center rounded-lg bg-foreground px-4 py-2.5 font-medium text-background hover:opacity-90">{l("getStarted")}</Link>
        {/* Nothing to install inside the installed app. */}
        <Link href="/install" data-testid="landing-install" className="flex min-h-11 items-center justify-center gap-2 text-sm underline [@media(display-mode:standalone)]:hidden">
          <InstallGlyph />
          {install("title")}
        </Link>
      </div>
      {/* Only the titles show, so the page fits one screen; their text stays for screen readers. */}
      <ul className="flex flex-wrap justify-center gap-x-6 gap-y-1">
        {points.map((p) => (
          <li key={p.n}>
            <h2 className="flex items-center gap-2 font-hand text-lg sm:text-xl">
              <span aria-hidden data-color={p.color} className={`note ${p.tilt} size-3.5 shrink-0 !p-0 shadow-sm`} />
              {t(`note${p.n}Title`)}
            </h2>
            <p className="sr-only">{t(`note${p.n}Text`)}</p>
          </li>
        ))}
      </ul>
      <DemoBoard fit />
      <p className="text-sm">{t("extraFree")}</p>
      <Footer />
    </main>
  );
}
