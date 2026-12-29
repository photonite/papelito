import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { directionOf } from "@/i18n/locales";
import { requireUser } from "@/lib/auth";
import { NameForm } from "@/app/welcome/name-form";
import { APP_NAME } from "@/lib/brand";
import { EmailSection } from "./email-section";
import { GoogleSection } from "./google-section";
import { PasskeySection } from "./passkey-section";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("accountPage");
  return { title: t("metaTitle") };
}

const section = "flex flex-col gap-3 rounded-2xl bg-surface p-6 text-sm leading-6";
const heading = "text-base font-semibold";

type Params = Promise<{ changed?: string; google?: string }>;

/** Who the person is and how they sign in: their name, their account email, Google and passkeys. */
export default async function AccountPage({ searchParams }: { searchParams: Params }) {
  const { supabase } = await requireUser();
  const t = await getTranslations("accountPage");
  const dir = directionOf(await getLocale());
  const { changed, google } = await searchParams;
  const [{ data: userData }, { data: passkeys }] = await Promise.all([supabase.auth.getUser(), supabase.auth.passkey.list()]);
  const user = userData.user;
  if (!user) return null;
  const meta = user.user_metadata ?? {};
  const name = [meta.papelito_name, meta.full_name, meta.name].find((v) => typeof v === "string" && v.trim()) ?? "";
  const googles = (user.identities ?? [])
    .filter((i) => i.provider === "google")
    .map((i) => ({ id: i.identity_id, email: typeof i.identity_data?.email === "string" ? i.identity_data.email : "", createdAt: i.created_at ?? "" }));

  return (
    <main dir={dir} className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-6 px-4 pt-10 pb-10">
      <Link href="/" className="flex min-h-11 items-center self-start font-hand text-3xl font-bold" aria-label={t("back")}>
        {APP_NAME}
      </Link>
      <h1 className="font-hand text-3xl">{t("title")}</h1>

      <section className={section} aria-labelledby="account-name">
        <h2 id="account-name" className={heading}>{t("nameHeading")}</h2>
        <NameForm initial={name} next="/account" />
      </section>

      <section className={section} aria-labelledby="account-email">
        <h2 id="account-email" className={heading}>{t("emailHeading")}</h2>
        <EmailSection email={user.email ?? ""} hasPasskey={(passkeys?.length ?? 0) > 0} justChanged={changed === "email"} />
      </section>

      <section className={section} aria-labelledby="account-google">
        <h2 id="account-google" className={heading}>{t("googleHeading")}</h2>
        <GoogleSection accounts={googles} error={google} />
      </section>

      <section className={section} aria-labelledby="account-passkeys">
        <h2 id="account-passkeys" className={heading}>{t("passkeysHeading")}</h2>
        <PasskeySection passkeys={(passkeys ?? []).map((p) => ({ id: p.id, name: p.friendly_name || "Passkey", createdAt: p.created_at }))} />
      </section>
    </main>
  );
}
