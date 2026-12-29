"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { confirmWithPasskey, deviceName, isCancel } from "@/lib/passkeys";

// The most passkeys Supabase lets one account hold.
const MAX_PASSKEYS = 10;
export const REAUTH_URL = "/login?reauth=1&next=%2Faccount";

type Passkey = { id: string; name: string; createdAt: string };

const button = "min-h-11 self-start rounded-lg border border-current/40 px-4 font-medium hover:bg-current/5 disabled:opacity-60";

export function PasskeySection({ passkeys }: { passkeys: Passkey[] }) {
  const t = useTranslations("accountPage");
  const format = useFormatter();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function add() {
    setError(null);
    if (!window.PublicKeyCredential) return setError("unsupported");
    start(async () => {
      const supabase = createClient();
      // The database only lets a passkey in after a recent sign-in, and only through this grant.
      const { data: allowed } = await supabase.rpc("allow_passkey_enrollment");
      if (!allowed) return router.push(REAUTH_URL);
      const { data, error } = await supabase.auth.registerPasskey();
      if (error) return isCancel(error) ? undefined : setError("addFailed");
      await supabase.auth.passkey.update({ passkeyId: data.id, friendlyName: deviceName(navigator.userAgent) });
      router.refresh();
    });
  }

  function remove(id: string) {
    setError(null);
    start(async () => {
      const supabase = createClient();
      const attempt = async () => (await supabase.rpc("remove_passkey", { p_passkey: id })).data === true;
      if (!(await attempt())) {
        // An only passkey may be lost, so a fresh sign-in of any kind is enough for it.
        if (passkeys.length === 1) return router.push(REAUTH_URL);
        const proof = await confirmWithPasskey(supabase.auth);
        if (proof === "otherAccount") return router.replace("/login");
        if (proof !== "ok") return proof === "cancelled" ? undefined : setError("confirmFailed");
        if (!(await attempt())) return setError("removeFailed");
      }
      router.refresh();
    });
  }

  return (
    <>
      <p>{t("passkeysIntro")}</p>
      {passkeys.length ? (
        <ul className="flex flex-col divide-y divide-dashed divide-current/20">
          {passkeys.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="font-medium break-words">{p.name}</p>
                <p className="text-xs opacity-70">{t("addedOn", { date: format.dateTime(new Date(p.createdAt), { dateStyle: "medium" }) })}</p>
              </div>
              <button type="button" disabled={pending} onClick={() => remove(p.id)} className="min-h-11 px-2 underline disabled:opacity-60">
                {t("remove")}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="opacity-70">{t("passkeysNone")}</p>
      )}
      {passkeys.length === 1 && <p role="note">{t("backup")}</p>}
      {passkeys.length >= MAX_PASSKEYS ? (
        <p>{t("limit")}</p>
      ) : (
        <button type="button" disabled={pending} onClick={add} className={button}>{t("add")}</button>
      )}
      {error && <p role="alert" className="text-danger">{t(error)}</p>}
    </>
  );
}
