"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { boxField } from "@/components/ui/form-field-styles";
import { GoogleButton } from "./google-button";
import { requestSignInEmail, verifySignInCode, type SignInError } from "./email-sign-in";
import { isCancel, isRefusal } from "@/lib/passkeys";

// Loaded when used, as in the Google button, so the Supabase client stays out of the page's first load.
const auth = async () => (await import("@/lib/supabase/client")).createClient().auth;

const primary = "w-full rounded-lg bg-foreground px-4 py-2.5 font-medium text-background hover:opacity-90 disabled:opacity-60";
const secondary = "w-full rounded-lg border border-current/40 px-4 py-2.5 font-medium hover:bg-current/5 disabled:opacity-60";
const quiet = "min-h-11 text-sm underline disabled:opacity-60";

/** Google, a passkey, or an email with a link and a code. `returnTo` is where to land after any of them. */
export function SignInOptions({ returnTo }: { returnTo?: string }) {
  const t = useTranslations("login");
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<SignInError | null>(null);
  const [resent, setResent] = useState(false);
  const [pending, start] = useTransition();
  const [passkeyFailed, setPasskeyFailed] = useState(false);

  // A full load, as for every change of account: the page's saves belong to the account it was loaded for.
  const signedIn = () => window.location.assign(returnTo ?? "/");

  async function passkey(conditional = false) {
    setPasskeyFailed(false);
    const { error } = await (await auth()).signInWithPasskey(conditional ? { options: { mediation: "conditional" } } : undefined);
    if (!error) return signedIn();
    // The autofill request waits quietly in the background: only a passkey the person picked and the server refused is worth saying.
    if (conditional ? isRefusal(error) : !isCancel(error)) setPasskeyFailed(true);
  }

  // Offers saved passkeys in the email field's autofill, where the browser can.
  useEffect(() => {
    if (typeof PublicKeyCredential === "undefined") return;
    PublicKeyCredential.isConditionalMediationAvailable?.().then((ok) => { if (ok) void passkey(true); });
    // Once, on arrival: a later call replaces the pending one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      <button type="button" onClick={() => void passkey()} className={secondary}>{t("passkey")}</button>
      {passkeyFailed && <p role="alert" className="text-sm text-danger">{t("passkeyFailed")}</p>}
      <p className="text-xs uppercase tracking-wide opacity-70">{t("or")}</p>
      <form onSubmit={(event) => { event.preventDefault(); send(email); }} className="flex flex-col gap-2">
        <label className="flex flex-col gap-1 text-start text-sm">
          {t("emailLabel")}
          <input
            type="email"
            dir="ltr"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email webauthn"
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
