"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Toast, type CloseReason } from "@/components/ui/toast";
import { install, useInstall, type InstallState } from "@/lib/install";
import { afterClose, canShow, readPromos, retire, writePromo, type Promo, type PromoTrigger } from "@/lib/promos";
import { currentSubscription, pushSupport, turnOnPush } from "@/lib/push-client";

/** Lets the board and its own toasts arrive first. */
const DELAY_MS = 2000;

/** The install promo on page load: on a phone, where Papelito is not installed and the browser has been asked. */
export function hintFor(state: InstallState | null, phone: boolean, snoozed: boolean) {
  return phone && !snoozed && (state === "prompt" || state === "manual");
}

/** Which words the install promo uses: on an iPhone or iPad, installing is also how notifications start working. */
export function hintMessage(prompt: boolean, iosNeedsInstall: boolean, trigger?: PromoTrigger) {
  if (prompt) return "hint";
  if (!iosNeedsInstall) return "hintHow";
  return trigger === "reminder" ? "hintIosReminder" : trigger === "invite" ? "hintIosInvite" : "hintIos";
}

/** Runs `show` once no toast is on screen, so a promo never covers another. Returns a cancel. */
export function whenNoToast(show: () => void, doc: Document = document) {
  const clear = () => doc.querySelector(".toast") == null;
  if (clear()) { show(); return () => {}; }
  const watch = new MutationObserver(() => { if (clear()) { watch.disconnect(); show(); } });
  watch.observe(doc.body, { childList: true, subtree: true });
  return () => watch.disconnect();
}

const isPhone = () => matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 600;

type Shown = { promo: Promo; trigger?: PromoTrigger };

/** Offers what this device can do but isn't doing yet: one promo per page load, never over another toast. */
export function PromoHost() {
  const t = useTranslations("install");
  const n = useTranslations("notificationSettings");
  const locale = useLocale();
  const state = useInstall();
  const [shown, setShown] = useState<Shown | null>(null);
  const [failed, setFailed] = useState(false);
  // Set when a promo is due, so a later moment on the same page load offers nothing.
  const once = useRef(false);
  const cancel = useRef<() => void>(() => {});
  useEffect(() => () => cancel.current(), []);

  function offer(next: Shown) {
    if (once.current) return;
    once.current = true;
    cancel.current = whenNoToast(() => setShown(next));
  }

  useEffect(() => {
    if (once.current) return;
    const promos = readPromos();
    if (!promos || !hintFor(state, isPhone(), !canShow(promos.install, Date.now()))) return;
    const timer = setTimeout(() => offer({ promo: "install" }), DELAY_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const onTrigger = useEffectEvent(async (trigger: PromoTrigger) => {
    if (once.current) return;
    const promos = readPromos();
    if (!promos) return;
    const support = pushSupport();
    if (support === "ios-install") {
      if (canShow(promos.install, Date.now())) offer({ promo: "install", trigger });
      return;
    }
    if (support !== "ok") return;
    // Blocked can't be asked again from the page.
    if (Notification.permission === "denied") return writePromo("push", retire(promos.push));
    if (!canShow(promos.push, Date.now())) return;
    // shortcut: a subscription here that isn't saved for this person counts as on; check saved devices if that shows up.
    if (await currentSubscription().catch(() => null)) return;
    offer({ promo: "push", trigger });
  });
  useEffect(() => {
    const listen = (event: Event) => void onTrigger((event as CustomEvent<PromoTrigger>).detail);
    window.addEventListener("promo", listen);
    return () => window.removeEventListener("promo", listen);
  }, []);

  function close(reason: CloseReason) {
    if (shown) writePromo(shown.promo, afterClose(readPromos()?.[shown.promo], reason, Date.now()));
    setShown(null);
  }
  // Following the install page link is using the promo: it leaves the page before the toast could close.
  const used = () => { if (shown) writePromo(shown.promo, retire(readPromos()?.[shown.promo])); };

  const prompt = state === "prompt";
  const push = shown?.promo === "push";
  const link = (chunks: React.ReactNode) => <Link href="/install" className="underline" onClick={used}>{chunks}</Link>;
  return (
    <>
      <Toast
        message={shown}
        icon={push ? "📲" : "✨"}
        testid={push ? "push-promo" : "install-hint"}
        undoTestid={push ? "push-promo-on" : "install-hint-install"}
        className="bottom-5 start-4 z-40 max-w-[calc(100vw-6.5rem)]"
        wrap
        undo={push ? () => void turnOnPush(locale).then((r) => setFailed(r === "failed")) : prompt ? install : undefined}
        action={push ? n("turnOn") : t("hintInstall")}
        onClose={close}
      >
        {push
          ? n(shown.trigger === "reminder" ? "promoReminder" : "promoInvite")
          : prompt ? t("hint") : t.rich(hintMessage(false, !!shown && pushSupport() === "ios-install", shown?.trigger), { link })}
      </Toast>
      <Toast message={failed || null} icon="⚠️" testid="push-promo-failed" className="bottom-5 start-4 z-40 max-w-[calc(100vw-6.5rem)]" wrap onClose={() => setFailed(false)}>
        {n("promoFailed")}
      </Toast>
    </>
  );
}
