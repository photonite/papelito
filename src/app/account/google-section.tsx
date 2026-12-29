"use client";

import { Fragment, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { quiet, secondary, smallIconButton } from "@/components/ui/buttons";
import { LinkOffGlyph, RefreshGlyph } from "@/components/ui/glyphs";
import { RETURN_COOKIE } from "@/lib/sharing/return-path";
import { useTrackedRouter, useTrackedTransition } from "@/components/saving/fetch-activity";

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
  const router = useTrackedRouter();
  const [error, setError] = useState<string | null>(returned === "taken" ? "googleTaken" : returned ? "googleFailed" : null);
  const [pending, start] = useTrackedTransition();
  // A Google account being disconnected leaves the list at once and comes back if that fails.
  const [gone, setGone] = useState<string | null>(null);
  const [seen, setSeen] = useState(accounts);
  if (seen !== accounts) {
    setSeen(accounts);
    setGone(null);
  }
  const shown = accounts.filter((a) => a.id !== gone);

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
  }, [accounts, returned, router, start]);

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
    setGone(id);
    start(async () => {
      if (await unlink(id)) return router.refresh();
      setGone(null);
      setError("googleDisconnectFailed");
    });
  }

  return (
    <>
      {shown.length ? (
        <ul className="flex flex-col divide-y divide-dashed divide-current/20">
          {shown.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-2 py-1">
              <bdi dir="ltr" className="min-w-0 font-medium break-all">{a.email}</bdi>
              <span className="flex shrink-0 max-sm:-ms-3 max-sm:w-full max-sm:flex-wrap">
                {([["googleSwitch", RefreshGlyph, connect], ["googleDisconnect", LinkOffGlyph, disconnect]] as const).map(([label, Glyph, run]) => (
                  // Tooltips need a pointer, so on a phone the words are written out.
                  <Fragment key={label}>
                    <button type="button" disabled={pending} onClick={() => run(a.id)} aria-label={t(label)} data-tooltip={t(label)} className={`${smallIconButton} max-sm:hidden`}>
                      <Glyph className="size-4" />
                    </button>
                    <button type="button" disabled={pending} onClick={() => run(a.id)} className={`${quiet} sm:hidden`}>
                      <Glyph className="size-4" />
                      {t(label)}
                    </button>
                  </Fragment>
                ))}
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
