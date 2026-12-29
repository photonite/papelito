"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { secondary, smallIconButton } from "@/components/ui/buttons";
import { LinkOffGlyph, RefreshGlyph } from "@/components/ui/glyphs";
import { RETURN_COOKIE } from "@/lib/sharing/return-path";

type Google = { id: string; email: string };

// The Google account to let go of once the new one is connected: linking leaves the page, so it is kept across the trip.
const SWITCH_KEY = "papelito-google-switch";

async function unlink(id: string) {
  const auth = createClient().auth;
  const identity = (await auth.getUserIdentities()).data?.identities.find((i) => i.identity_id === id);
  if (!identity) return false;
  return !(await auth.unlinkIdentity(identity)).error;
}

export function GoogleSection({ accounts, error: returned }: { accounts: Google[]; error?: string }) {
  const t = useTranslations("accountPage");
  const router = useRouter();
  const [error, setError] = useState<string | null>(returned === "taken" ? "googleTaken" : returned ? "googleFailed" : null);
  const [pending, start] = useTransition();

  // Back from a switch: the new Google account is connected, so the old one goes.
  useEffect(() => {
    const old = sessionStorage.getItem(SWITCH_KEY);
    if (!old) return;
    sessionStorage.removeItem(SWITCH_KEY);
    if (returned || !accounts.some((a) => a.id !== old)) return;
    start(async () => {
      if (!(await unlink(old))) return setError("googleDisconnectFailed");
      router.refresh();
    });
  }, [accounts, returned, router]);

  function connect(replacing?: string) {
    setError(null);
    start(async () => {
      if (replacing) sessionStorage.setItem(SWITCH_KEY, replacing);
      document.cookie = `${RETURN_COOKIE}=/account; Max-Age=600; Path=/; SameSite=Lax`;
      const { error } = await createClient().auth.linkIdentity({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback`, queryParams: { prompt: "select_account" } },
      });
      if (error) {
        sessionStorage.removeItem(SWITCH_KEY);
        setError("googleFailed");
      }
    });
  }

  function disconnect(id: string) {
    setError(null);
    start(async () => {
      if (!(await unlink(id))) return setError("googleDisconnectFailed");
      router.refresh();
    });
  }

  return (
    <>
      {accounts.length ? (
        <ul className="flex flex-col divide-y divide-dashed divide-current/20">
          {accounts.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2 py-1">
              <bdi dir="ltr" className="min-w-0 font-medium break-all">{a.email}</bdi>
              <span className="flex shrink-0">
                <button type="button" disabled={pending} onClick={() => connect(a.id)} aria-label={t("googleSwitch")} data-tooltip={t("googleSwitch")} className={smallIconButton}>
                  <RefreshGlyph className="size-4" />
                </button>
                <button type="button" disabled={pending} onClick={() => disconnect(a.id)} aria-label={t("googleDisconnect")} data-tooltip={t("googleDisconnect")} className={smallIconButton}>
                  <LinkOffGlyph className="size-4" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="note-muted">{t("googleIntro")}</p>
          <button type="button" disabled={pending} onClick={() => connect()} className={secondary}>{t("googleConnect")}</button>
        </div>
      )}
      {error && <p role="alert" className="text-danger">{t(error)}</p>}
    </>
  );
}
