"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { menuRow } from "@/components/ui/class-names";
import { InstallGlyph } from "@/components/ui/glyphs";
import { install, useInstall } from "@/lib/install";

/** "Install app" in the account menu: the browser's dialog where it can open, the install page elsewhere, nothing once installed. */
export function InstallRow() {
  const t = useTranslations("install");
  const state = useInstall();
  if (!state || state === "installed") return null;
  const content = (<><InstallGlyph />{t("menu")}</>);
  if (state === "manual") return <Link href="/install" className={menuRow} data-testid="install-row">{content}</Link>;
  return (
    <button type="button" className={menuRow} data-testid="install-row" onClick={() => { document.getElementById("account-menu")?.hidePopover(); install(); }}>
      {content}
    </button>
  );
}
