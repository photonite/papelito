import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { directionOf } from "@/i18n/locales";
import { requireUser } from "@/lib/auth";
import { safeReturnPath } from "@/lib/sharing/return-path";
import { hasName } from "@/lib/user-name";
import { Wordmark } from "@/components/ui/wordmark";
import { NameForm } from "./name-form";

type Params = Promise<{ next?: string }>;

/** Asked once, of a person whose account has no name: someone who signed in by email. */
export default async function WelcomePage({ searchParams }: { searchParams: Params }) {
  const { supabase } = await requireUser();
  const { next } = await searchParams;
  const path = safeReturnPath(typeof next === "string" ? next : undefined);
  const { data } = await supabase.auth.getClaims();
  if (hasName(data?.claims?.user_metadata)) redirect(path);
  const t = await getTranslations("welcome");
  return (
    <main dir={directionOf(await getLocale())} className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col items-center gap-8 px-4 pt-16 text-center">
      <Wordmark size="lg" />
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <NameForm next={path === "/" ? undefined : path} />
    </main>
  );
}
