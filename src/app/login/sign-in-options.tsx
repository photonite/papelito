"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { boxField } from "@/components/ui/form-field-styles";
import { GoogleButton } from "./google-button";
import { requestSignInEmail, verifySignInCode, type SignInError } from "./email-sign-in";

// Loaded when used, as in the Google button, so the Supabase client stays out of the page's first load.
const auth = async () => (await import("@/lib/supabase/client")).createClient().auth;

const primary = "w-full rounded-lg bg-foreground px-4 py-2.5 font-medium text-background hover:opacity-90 disabled:opacity-60";
const secondary = "w-full rounded-lg border border-current/40 px-4 py-2.5 font-medium hover:bg-current/5 disabled:opacity-60";
const quiet = "min-h-11 text-sm underline disabled:opacity-60";

/** Google, or an email with a link and a code. `returnTo` is where to land after either. */
export function SignInOptions({ returnTo }: { returnTo?: string }) {
  const t = useTranslations("login");
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<SignInError | null>(null);
  const [resent, setResent] = useState(false);
  const [pending, start] = useTransition();

  function send(address: string, again = false) {
    setError(null);
    setResent(false);
    start(async () => {
      const result = await requestSignInEmail(await auth(), address, { origin: window.location.origin, locale, returnTo });
      if (result.error) return setError(result.error);
      setSentTo(address.trim());
      setResent(again);
    });
  }

  function verify(event: FormEvent) {
    event.preventDefault();
    setError(null);
    start(async () => {
      const result = await verifySignInCode(await auth(), sentTo!, code, returnTo);
      if (result.error) return setError(result.error);
      // A full load, as for every change of account: the page's saves belong to the account it was loaded for.
      window.location.assign(result.next!);
    });
  }

  const alert = error && <p role="alert" className="text-sm text-danger">{t(error)}</p>;

  if (sentTo) {
    return (
      <form onSubmit={verify} className="flex flex-col gap-3">
        <p className="text-sm">
          {t.rich("codeSent", { email: sentTo, b: (chunks) => <bdi dir="ltr" className="font-semibold break-all">{chunks}</bdi> })}
        </p>
        <label className="flex flex-col gap-1 text-start text-sm">
          {t("codeLabel")}
          <input
            dir="ltr"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            required
            autoFocus
            className={`${boxField} text-center text-2xl tracking-[0.4em]`}
          />
        </label>
        {alert}
        {resent && <p role="status" className="text-sm">{t("codeResent")}</p>}
        <button type="submit" disabled={pending} className={primary}>{t("codeSubmit")}</button>
        <div className="flex justify-center gap-4">
          <button type="button" disabled={pending} onClick={() => send(sentTo, true)} className={quiet}>{t("codeAgain")}</button>
          <button type="button" disabled={pending} onClick={() => { setSentTo(null); setCode(""); setError(null); }} className={quiet}>{t("otherEmail")}</button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <GoogleButton returnTo={returnTo} />
      <p className="text-xs uppercase tracking-wide opacity-70">{t("or")}</p>
      <form onSubmit={(event) => { event.preventDefault(); send(email); }} className="flex flex-col gap-2">
        <label className="flex flex-col gap-1 text-start text-sm">
          {t("emailLabel")}
          <input
            type="email"
            dir="ltr"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
            className={boxField}
          />
        </label>
        {alert}
        <button type="submit" disabled={pending} className={secondary}>{t("emailSubmit")}</button>
      </form>
    </div>
  );
}
