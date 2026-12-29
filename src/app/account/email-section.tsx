"use client";

import { useState, type FormEvent } from "react";
import { useTrackedRouter, useTrackedTransition } from "@/components/saving/fetch-activity";
import { useLocale, useTranslations } from "next-intl";
import { primary, quiet, secondary } from "@/components/ui/buttons";
import { boxField } from "@/components/ui/form-field-styles";
import { createClient } from "@/lib/supabase/client";
import { confirmWithPasskey } from "@/lib/passkeys";

const address = (chunks: React.ReactNode) => <bdi dir="ltr" className="font-semibold break-all">{chunks}</bdi>;

export function EmailSection({ email, hasPasskey, justChanged }: { email: string; hasPasskey: boolean; justChanged: boolean }) {
  const t = useTranslations("accountPage");
  const locale = useLocale();
  const router = useTrackedRouter();
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTrackedTransition();

  function send(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const wanted = next.trim();
    if (wanted.toLowerCase() === email.toLowerCase()) return setError("sameEmail");
    if (!hasPasskey) return setError("needsPasskey");
    start(async () => {
      const supabase = createClient();
      // The database stores a change only with this grant, which needs a passkey sign-in in the last 10 minutes.
      const grant = async () => (await supabase.rpc("allow_email_change", { p_email: wanted })).data === true;
      if (!(await grant())) {
        const proof = await confirmWithPasskey(supabase.auth);
        if (proof === "otherAccount") return router.replace("/login");
        if (proof !== "ok") return proof === "cancelled" ? undefined : setError("confirmFailed");
        if (!(await grant())) return setError("changeFailed");
      }
      const { error } = await supabase.auth.updateUser(
        { email: wanted },
        // The email hook reads only the language from this.
        { emailRedirectTo: `${window.location.origin}/auth/confirm?lang=${locale}` },
      );
      if (error) return setError(error.code === "email_exists" ? "taken" : "changeFailed");
      setSentTo(wanted);
    });
  }

  function verify(event: FormEvent) {
    event.preventDefault();
    setError(null);
    start(async () => {
      const { error } = await createClient().auth.verifyOtp({ email: sentTo!, token: code.trim(), type: "email_change" });
      if (error) return setError("codeWrong");
      router.replace("/account?changed=email");
      router.refresh();
    });
  }

  const alert = error && <p role="alert" className="text-danger">{t(error)}</p>;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <bdi dir="ltr" className="font-medium break-all">{email}</bdi>
        {!open && !sentTo && <button type="button" onClick={() => setOpen(true)} className={secondary}>{t("change")}</button>}
      </div>
      <p className="note-muted">{t("invitesHere")}</p>
      {justChanged && <p role="status">{t.rich("changed", { email, b: address })}</p>}
      {sentTo ? (
        <form onSubmit={verify} className="flex flex-col gap-2 border-t border-dashed border-current/20 pt-3">
          <p role="status">{t.rich("sent", { email: sentTo, b: address })}</p>
          <label className="flex flex-col gap-1">
            {t("codeLabel")}
            <input dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={7} required autoFocus
              className={`${boxField} text-center text-2xl tracking-[0.4em]`} />
          </label>
          {alert}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending} className={primary}>{t("codeSubmit")}</button>
            <button type="button" disabled={pending} onClick={() => { setSentTo(null); setCode(""); setError(null); }} className={quiet}>{t("cancel")}</button>
          </div>
        </form>
      ) : open ? (
        <form onSubmit={send} className="flex flex-col gap-2 border-t border-dashed border-current/20 pt-3">
          <label className="flex flex-col gap-1">
            {t("newEmail")}
            <input type="email" dir="ltr" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="email" required autoFocus className={`${boxField} w-full`} />
          </label>
          {alert}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending} className={primary}>{t("send")}</button>
            <button type="button" disabled={pending} onClick={() => { setOpen(false); setError(null); }} className={quiet}>{t("cancel")}</button>
          </div>
        </form>
      ) : null}
    </>
  );
}
