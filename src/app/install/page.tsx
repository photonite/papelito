import type { Metadata } from "next";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { directionOf } from "@/i18n/locales";
import { Footer } from "@/components/ui/footer";
import { APP_NAME } from "@/lib/brand";
import { InstallButton } from "./install-button";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("install");
  return { title: t("metaTitle"), description: t("metaDescription") };
}

/** Each device and how many steps it has. */
const DEVICES = [["android", 3], ["ios", 3], ["desktop", 2]] as const;

export default async function InstallPage() {
  const t = await getTranslations("install");
  const dir = directionOf(await getLocale());
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-6 px-4 pt-10 pb-2">
      <Link href="/" className="flex min-h-11 items-center self-start font-hand text-3xl font-bold">
        {APP_NAME}
      </Link>
      <article dir={dir} className="flex flex-col gap-6 rounded-2xl bg-surface p-6 text-sm leading-6 sm:p-8">
        <h1 className="font-hand text-3xl">{t("title")}</h1>
        <p>{t("intro")}</p>
        <InstallButton />
        {DEVICES.map(([device, steps]) => (
          <section key={device} data-testid={`install-${device}`}>
            <h2 className="mb-2 text-base font-semibold">{t(device)}</h2>
            <ol className="flex list-decimal flex-col gap-1.5 ps-5">
              {Array.from({ length: steps }, (_, i) => (
                <li key={i}>{t(`${device}${i + 1}`)}</li>
              ))}
            </ol>
          </section>
        ))}
      </article>
      <Footer />
    </main>
  );
}
