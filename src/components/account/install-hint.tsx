"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Toast } from "@/components/ui/toast";
import { install, useInstall, type InstallState } from "@/lib/install";
import { pushSupport } from "@/lib/push-client";

const SEEN = "install-hint";
/** Lets the board and its own toasts arrive first. */
const DELAY_MS = 2000;

/** Shown once per device, on a phone, where Papelito is not installed and the browser has been asked. */
export function hintFor(state: InstallState | null, phone: boolean, seen: boolean) {
  return phone && !seen && (state === "prompt" || state === "manual");
}

/** Which words the hint uses: on an iPhone or iPad, installing is also how notifications start working. */
export function hintMessage(prompt: boolean, iosNeedsInstall: boolean) {
  return prompt ? "hint" : iosNeedsInstall ? "hintIos" : "hintHow";
}

const isPhone = () => matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 600;

function seenBefore() {
  try {
    return localStorage.getItem(SEEN) != null;
  } catch {
    return true; // Storage is blocked: better never than every visit.
  }
}

/** "Put Papelito on your home screen", once, on a phone browser. */
export function InstallHint() {
  const t = useTranslations("install");
  const state = useInstall();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (shown || !hintFor(state, isPhone(), seenBefore())) return;
    const timer = setTimeout(() => {
      // Marked as seen as soon as it shows: following its link leaves the page before it could close.
      try { localStorage.setItem(SEEN, "1"); } catch {}
      setShown(true);
    }, DELAY_MS);
    return () => clearTimeout(timer);
  }, [state, shown]);

  const prompt = state === "prompt";
  return (
    <Toast
      message={shown ? SEEN : null}
      icon="✨"
      testid="install-hint"
      undoTestid="install-hint-install"
      className="bottom-5 start-4 z-40 max-w-[calc(100vw-6.5rem)]"
      wrap
      undo={prompt ? install : undefined}
      action={t("hintInstall")}
      onClose={() => setShown(false)}
    >
      {prompt ? t("hint") : t.rich(hintMessage(false, shown && pushSupport() === "ios-install"), { link: (chunks) => <Link href="/install" className="underline">{chunks}</Link> })}
    </Toast>
  );
}
