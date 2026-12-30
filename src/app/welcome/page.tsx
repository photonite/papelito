import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { directionOf } from "@/i18n/locales";
import { requireUser } from "@/lib/auth";
import { safeReturnPath } from "@/lib/sharing/return-path";
import { googleName, hasName } from "@/lib/user-name";
import { googlePhoto, ownOrigami } from "@/lib/avatars";
import { Wordmark } from "@/components/ui/wordmark";
import { NameForm } from "./name-form";

type Params = Promise<{ next?: string }>;

/** Asked once, of a person who hasn't saved a name yet: Google's is filled in, and their avatar can be changed. */
export default async function WelcomePage({ searchParams }: { searchParams: Params }) {
  const { supabase, user } = await requireUser();
  const { next } = await searchParams;
  const path = safeReturnPath(typeof next === "string" ? next : undefined);
  const { data } = await supabase.auth.getClaims();
  const meta = data?.claims?.user_metadata;
  if (hasName(meta)) redirect(path);
  const t = await getTranslations("welcome");
  const { data: profile } = await supabase.from("profiles").select("avatar_url").eq("id", user.id).maybeSingle();
  return (
    <main dir={directionOf(await getLocale())} className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col items-center gap-8 px-4 pt-16 text-center">
      <Wordmark size="lg" />
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <NameForm next={path === "/" ? undefined : path} initial={googleName(meta)} url={profile?.avatar_url ?? null} photo={googlePhoto(meta)} start={ownOrigami(user.id)} />
    </main>
  );
}
