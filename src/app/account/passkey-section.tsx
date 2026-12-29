"use client";

import { useState, useTransition } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { confirmWithCode, confirmWithPasskey, deviceName, isCancel, sendConfirmCode } from "@/lib/passkeys";
import { primary, quiet, secondary, smallIconButton } from "@/components/ui/buttons";
import { boxField } from "@/components/ui/form-field-styles";
import { Icon } from "@/components/ui/icon";
import { SyncGlitter } from "@/components/card/pending-notes";
import { useTrackPending, useTrackedRouter, useTrackedTransition } from "@/components/saving/fetch-activity";

// The most passkeys Supabase lets one account hold.
const MAX_PASSKEYS = 10;

type Passkey = { id: string; name: string; createdAt: string };
// What needs a recent sign-in, and whether one of the person's passkeys may prove it.
type Pending = { then: "add" | { remove: string }; passkey: boolean };

const address = (chunks: React.ReactNode) => <bdi dir="ltr" className="font-semibold break-all">{chunks}</bdi>;

export function PasskeySection({ passkeys, email }: { passkeys: Passkey[]; email: string }) {
  const t = useTranslations("accountPage");
  const format = useFormatter();
  const locale = useLocale();
  const ops = useTranslations("formOperations");
  const router = useTrackedRouter();
  const [error, setError] = useState<string | null>(null);
  // Browser passkey dialogs run in an untracked transition, so the loading note never shows behind them; code checks are tracked.
  const [inDialog, start] = useTransition();
  const [checking, check] = useTrackedTransition();
  const pending = inDialog || checking;
  // Shown before the reload catches up: a passkey just added, and one just removed.
  const [added, setAdded] = useState<Passkey | null>(null);
  const [removed, setRemoved] = useState<string | null>(null);
  const [seen, setSeen] = useState(passkeys);
  if (seen !== passkeys) {
    setSeen(passkeys);
    setAdded(null);
    setRemoved(null);
  }
  useTrackPending(!!added || !!removed);
  const shown = [...passkeys.filter((p) => p.id !== removed), ...(added && !passkeys.some((p) => p.id === added.id) ? [added] : [])];
  const [confirm, setConfirm] = useState<Pending | null>(null);
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  function close() {
    setConfirm(null);
    setCodeSent(false);
    setCode("");
    setError(null);
  }

  async function removeNow(id: string) {
    const { data } = await createClient().rpc("remove_passkey", { p_passkey: id });
    if (data !== true) return setError("removeFailed");
    setRemoved(id);
    router.refresh();
  }

  // Confirmed just now: removing goes on by itself; adding waits for a tap, since browsers only create a passkey right after one.
  async function done(then: Pending["then"]) {
    close();
    if (then === "add") setConfirmed(true);
    else await removeNow(then.remove);
  }

  function add() {
    setError(null);
    setConfirmed(false);
    if (!window.PublicKeyCredential) return setError("unsupported");
    start(async () => {
      const supabase = createClient();
      // The database only lets a passkey in after a recent sign-in, and only through this grant.
      const { data: allowed } = await supabase.rpc("allow_passkey_enrollment");
      if (!allowed) return setConfirm({ then: "add", passkey: passkeys.length > 0 });
      const { data, error } = await supabase.auth.registerPasskey();
      if (error) return isCancel(error) ? undefined : setError("addFailed");
      const name = deviceName(navigator.userAgent);
      setAdded({ id: data.id, name, createdAt: new Date().toISOString() });
      await supabase.auth.passkey.update({ passkeyId: data.id, friendlyName: name });
      router.refresh();
    });
  }

  function remove(id: string) {
    setError(null);
    start(async () => {
      const supabase = createClient();
      if ((await supabase.rpc("remove_passkey", { p_passkey: id })).data === true) {
        setRemoved(id);
        return router.refresh();
      }
      // An only passkey may be lost, so a fresh sign-in of any kind is enough for it: an email code.
      if (passkeys.length === 1) return setConfirm({ then: { remove: id }, passkey: false });
      const proof = await confirmWithPasskey(supabase.auth);
      if (proof === "otherAccount") return router.replace("/login");
      if (proof !== "ok") return proof === "cancelled" ? undefined : setError("confirmFailed");
      await removeNow(id);
    });
  }

  function viaPasskey(then: Pending["then"]) {
    setError(null);
    start(async () => {
      const proof = await confirmWithPasskey(createClient().auth);
      if (proof === "otherAccount") return router.replace("/login");
      if (proof === "ok") return done(then);
      if (proof === "failed") setError("confirmFailed");
    });
  }

  function sendCode() {
    setError(null);
    check(async () => {
      const sent = await sendConfirmCode(createClient().auth, email, { origin: window.location.origin, locale });
      if (sent === "sent") return setCodeSent(true);
      setError(sent === "tooSoon" ? "codeTooSoon" : "codeSendFailed");
    });
  }

  function verify(event: React.FormEvent, then: Pending["then"]) {
    event.preventDefault();
    setError(null);
    check(async () => {
      const proof = await confirmWithCode(createClient().auth, email, code);
      if (proof === "otherAccount") return router.replace("/login");
      if (proof === "wrong") return setError("codeWrong");
      await done(then);
    });
  }

  const alert = error && <p role="alert" className="text-danger">{t(error)}</p>;

  return (
    <>
      <p className="note-muted">{t("passkeysIntro")}</p>
      {shown.length ? (
        <ul className="flex flex-col divide-y divide-dashed divide-current/20">
          {shown.map((p) => (
            <li key={p.id} aria-busy={p === added || undefined} className="relative flex items-center justify-between gap-3 py-1.5">
              {p === added && <><SyncGlitter /><span className="sr-only">{ops("pending")}</span></>}
              <div className="min-w-0">
                <p className="font-medium break-words">{p.name}</p>
                <p className="text-xs note-muted">{t("addedOn", { date: format.dateTime(new Date(p.createdAt), { dateStyle: "medium" }) })}</p>
              </div>
              <button type="button" disabled={pending || !!confirm || !!added || !!removed} onClick={() => remove(p.id)} aria-label={`${t("remove")}: ${p.name}`} data-tooltip={t("remove")} className={smallIconButton}>
                <Icon e="🗑️" className="size-5" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="italic note-muted">{t("passkeysNone")}</p>
      )}
      {shown.length === 1 && <p role="note" className="rounded-lg bg-foreground/[0.06] px-3 py-2">{t("backup")}</p>}
      {confirm ? (
        <div data-testid="passkey-confirm" className="flex flex-col gap-2 border-t border-dashed border-current/20 pt-3">
          <p>{t("confirmIntro")}</p>
          {codeSent ? (
            <form onSubmit={(e) => verify(e, confirm.then)} className="flex flex-col gap-2">
              <p role="status">{t.rich("codeSentTo", { email, b: address })}</p>
              <label className="flex flex-col gap-1">
                {t("codeLabel")}
                <input dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={7} required autoFocus
                  className={`${boxField} text-center text-2xl tracking-[0.4em]`} />
              </label>
              {alert}
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={pending} className={primary}>{t("codeSubmit")}</button>
                <button type="button" disabled={pending} onClick={sendCode} className={quiet}>{t("sendNewCode")}</button>
                <button type="button" disabled={pending} onClick={close} className={quiet}>{t("cancel")}</button>
              </div>
            </form>
          ) : (
            <>
              {alert}
              <div className="flex flex-wrap gap-2">
                {confirm.passkey && <button type="button" disabled={pending} onClick={() => viaPasskey(confirm.then)} className={primary}>{t("confirmPasskey")}</button>}
                <button type="button" disabled={pending} onClick={sendCode} className={confirm.passkey ? quiet : primary}>{t("sendCode")}</button>
                <button type="button" disabled={pending} onClick={close} className={quiet}>{t("cancel")}</button>
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          {confirmed && <p role="status">{t("confirmedAdd")}</p>}
          {passkeys.length >= MAX_PASSKEYS ? (
            <p className="note-muted">{t("limit")}</p>
          ) : (
            <button type="button" disabled={pending || !!added} onClick={add} className={`${confirmed ? primary : secondary} self-start`}>{t("add")}</button>
          )}
          {alert}
        </>
      )}
    </>
  );
}
