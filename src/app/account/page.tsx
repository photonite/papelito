import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { directionOf } from "@/i18n/locales";
import { requireUser } from "@/lib/auth";
import { Avatar } from "@/components/ui/avatar";
import { LanguageSwitch } from "@/components/account/language-switch";
import { iconButton } from "@/components/ui/buttons";
import { BackGlyph } from "@/components/ui/glyphs";
import { Icon, type IconName } from "@/components/ui/icon";
import { Footer } from "@/components/ui/footer";
import { Mark } from "@/components/ui/wordmark";
import { APP_NAME } from "@/lib/brand";
import { EmailSection } from "./email-section";
import { GoogleSection } from "./google-section";
import { NameSection } from "./name-section";
import { PasskeySection } from "./passkey-section";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("accountPage");
  return { title: t("metaTitle") };
}

type Params = Promise<{ changed?: string; google?: string }>;

/** One part of the page, on its own note: an icon, a handwritten heading, then what it holds. */
function Part({ id, icon, title, children }: { id: string; icon: IconName; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="note paper flex flex-col gap-3 p-5 text-sm leading-6">
      <h2 id={id} className="flex items-center gap-2 font-hand text-xl">
        <Icon e={icon} className="size-6" />
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Who the person is and how they sign in: their name, language, account email, Google and passkeys. */
export default async function AccountPage({ searchParams }: { searchParams: Params }) {
  const { supabase, user: me } = await requireUser();
  const t = await getTranslations("accountPage");
  const tl = await getTranslations("language");
  const dir = directionOf(await getLocale());
  const { changed, google } = await searchParams;
  const [{ data: userData }, { data: passkeys }, { data: profile }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.auth.passkey.list(),
    supabase.from("profiles").select("display_name, avatar_url").eq("id", me.id).maybeSingle(),
  ]);
  const user = userData.user;
  if (!user) return null;
  const meta = user.user_metadata ?? {};
  const name = [meta.papelito_name, meta.full_name, meta.name].find((v) => typeof v === "string" && v.trim()) ?? "";
  const shown = profile?.display_name ?? name;
  const googles = (user.identities ?? [])
    .filter((i) => i.provider === "google")
    .map((i) => ({ id: i.identity_id, email: typeof i.identity_data?.email === "string" ? i.identity_data.email : "" }));

  return (
    <main dir={dir} className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-5 px-4 pt-3">
      {/* The app's name, as on the boards, so this page reads as part of the app. */}
      <Link href="/" className="flex min-h-11 items-center gap-1.5 self-start font-hand text-xl font-bold sm:text-3xl">
        <Mark className="size-6 shrink-0 sm:size-9" />
        {APP_NAME}
      </Link>
      <header className="flex items-center gap-1">
        <Link href="/" aria-label={t("back")} data-tooltip={t("back")} className={iconButton}>
          <BackGlyph className="size-5 rtl:-scale-x-100" />
        </Link>
        <h1 className="font-hand text-3xl">{t("title")}</h1>
      </header>

      <div className="flex items-center gap-4 px-1">
        <Avatar name={shown} url={profile?.avatar_url ?? null} size={64} />
        <div className="min-w-0">
          <p className="font-hand text-2xl leading-7 break-words">{shown}</p>
          <bdi dir="ltr" className="block text-sm break-all opacity-70">{user.email}</bdi>
        </div>
      </div>

      <Part id="account-name" icon="👤" title={t("nameHeading")}>
        <NameSection initial={name} />
      </Part>
      <Part id="account-language" icon="🌐" title={tl("label")}>
        <LanguageSwitch />
      </Part>
      <Part id="account-email" icon="✉️" title={t("emailHeading")}>
        <EmailSection email={user.email ?? ""} hasPasskey={(passkeys?.length ?? 0) > 0} justChanged={changed === "email"} />
      </Part>
      <Part id="account-google" icon="🔗" title={t("googleHeading")}>
        <GoogleSection accounts={googles} error={google} />
      </Part>
      <Part id="account-passkeys" icon="🔑" title={t("passkeysHeading")}>
        <PasskeySection email={user.email ?? ""} passkeys={(passkeys ?? []).map((p) => ({ id: p.id, name: p.friendly_name || "Passkey", createdAt: p.created_at }))} />
      </Part>
      <Footer />
    </main>
  );
}
