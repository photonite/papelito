"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Toast } from "@/components/ui/toast";
import { Rich } from "@/components/ui/rich";
import { postTrackedSave } from "@/lib/form-operations/client-request";
import type { MentionInvite } from "@/lib/todos/mention-invites";

const EVENT = "mention-invites";
type Batch = { todoId: string; invites: MentionInvite[]; token: string };

/** Tells the toast about the invites in a save's answer, if its mentions made any. Their emails wait for it. */
export function announceMentionInvites(result: unknown) {
  const invites = result && typeof result === "object" && "invites" in result && Array.isArray(result.invites) ? (result.invites as MentionInvite[]) : [];
  if (invites.length && typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EVENT, { detail: { todoId: invites[0].todoId, invites } }));
}

/**
 * Names whom a save shared the card with, and offers Undo while it is shown. The invite emails go out only when it ends,
 * is closed or replaced, or the page is put away, so Undo withdraws the invites with nothing sent.
 */
export function MentionInviteToast() {
  const t = useTranslations("mentions");
  const locale = useLocale();
  const [shown, setShown] = useState<Batch | null>(null);
  const waiting = useRef<Batch | null>(null);

  const post = useCallback((path: string, token: string, body: FormData, keepalive: boolean) =>
    postTrackedSave(path, token, locale, body, { keepalive }).catch(() => {}), [locale]);

  const send = useCallback((batch: Batch, keepalive = false) => {
    if (waiting.current !== batch) return;
    waiting.current = null;
    const body = new FormData();
    for (const invite of batch.invites) body.append("invite", `${invite.inviteId} ${invite.token}`);
    void post(`/api/form-saves/todos/${batch.todoId}/mention-invites`, batch.token, body, keepalive);
  }, [post]);

  const undo = (batch: Batch) => {
    waiting.current = null;
    for (const invite of batch.invites) void post(`/api/form-saves/invitations/todo/${invite.inviteId}/withdraw`, batch.token, new FormData(), false);
  };

  useEffect(() => {
    const onInvites = (e: Event) => {
      const { todoId, invites } = (e as CustomEvent<{ todoId: string; invites: MentionInvite[] }>).detail;
      // The session is read now: a page being put away has no time to wait for it.
      void import("@/lib/supabase/client").then(({ createClient }) => createClient().auth.getSession()).then(({ data }) => {
        const token = data.session?.access_token;
        if (!token) return;
        // A new toast replaces the one showing, whose emails go out then.
        if (waiting.current) send(waiting.current);
        const batch = { todoId, invites, token };
        waiting.current = batch;
        setShown(batch);
      });
    };
    const flush = () => { if (waiting.current) send(waiting.current, true); };
    const onVisibility = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener(EVENT, onInvites);
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener(EVENT, onInvites);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [send]);
  // Leaving the card takes the toast with it, and sends what it held.
  const flushAll = useEffectEvent(() => { if (waiting.current) send(waiting.current, true); });
  useEffect(() => () => flushAll(), []);

  return (
    <Toast
      message={shown}
      icon="✉️"
      testid="mention-invite-toast"
      undoTestid="mention-invite-undo"
      className="bottom-5 start-4 z-40 max-w-[calc(100vw-6.5rem)]"
      undo={() => shown && undo(shown)}
      onClose={(reason) => {
        if (shown && reason !== "undo") send(shown);
        setShown(null);
      }}
    >
      {shown && <Rich text={t("sharedWith", { names: shown.invites.map((i) => i.email).join(", ") })} />}
    </Toast>
  );
}
