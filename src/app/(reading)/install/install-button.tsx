"use client";

import { useTranslations } from "next-intl";
import { primary } from "@/components/ui/buttons";
import { InstallGlyph } from "@/components/ui/glyphs";
import { install, useInstall } from "@/lib/install";

/** The install page's one action: the browser's dialog where it can open, a note once installed, nothing where only the steps help. */
export function InstallButton() {
  const t = useTranslations("install");
  const state = useInstall();
  if (!state || state === "manual") return null;
  if (state === "installed") return <p className="font-semibold" data-testid="install-installed">{t("installed")}</p>;
  return (
    <button type="button" onClick={() => install()} className={`${primary} self-start`} data-testid="install-button">
      <InstallGlyph />
      {t("button")}
    </button>
  );
}
