import Link from "next/link";
import { getLocale } from "next-intl/server";
import { directionOf } from "@/i18n/locales";
import { APP_NAME } from "@/lib/brand";
import { Footer } from "@/components/ui/footer";
import { Mark } from "@/components/ui/wordmark";

/** Pages for reading, such as privacy and install: the app's name above and the footer below, always in view. */
export default async function ReadingLayout({ children }: { children: React.ReactNode }) {
  const dir = directionOf(await getLocale());
  return (
    <main dir={dir} className="mx-auto flex h-dvh w-full max-w-2xl flex-col gap-4 px-4 pt-3">
      {/* The app's name, as on the boards. */}
      <Link href="/" className="flex min-h-11 shrink-0 items-center gap-1.5 self-start font-hand text-xl font-bold sm:text-3xl">
        <Mark className="size-6 shrink-0 sm:size-9" />
        {APP_NAME}
      </Link>
      {children}
      <Footer />
    </main>
  );
}
