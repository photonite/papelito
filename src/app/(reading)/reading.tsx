import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { iconButton } from "@/components/ui/buttons";
import { BackGlyph } from "@/components/ui/glyphs";

/** A reading page's way back and title, then its text in a box that scrolls when it is long, so the layout's footer stays in view. */
export async function Reading({ title, children }: { title: string; children: React.ReactNode }) {
  const t = await getTranslations("page");
  return (
    <>
      <header className="flex shrink-0 items-center gap-1">
        <Link href="/" aria-label={t("back")} data-tooltip={t("back")} data-testid="page-back" className={iconButton}>
          <BackGlyph className="size-5 rtl:-scale-x-100" />
        </Link>
        <h1 className="font-hand text-3xl">{title}</h1>
      </header>
      <article tabIndex={0} className="flex min-h-0 flex-col gap-5 overflow-y-auto rounded-2xl bg-surface p-6 text-sm leading-6 sm:p-8">
        {children}
      </article>
    </>
  );
}
