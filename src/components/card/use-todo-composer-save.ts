"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { saveTodoComposer, type TodoComposerDraft } from "@/lib/form-operations/todo-composer-client";
import { useOperationOwner, useOperations } from "@/components/saving/operation-provider";
import { refreshSoon } from "@/components/saving/live-refresh";
import { markLanded } from "@/components/saving/pending-details";

/**
 * Sends what the comment field wrote: a comment, a subtask or a subnote. Each is shown at once by the card while it saves, so
 * the field is free for the next one; they are saved one after another, in the order they were written.
 */
export function useTodoComposerSave({ todoId, captureActive, onSaved, onFailed, onOperationSaved }: {
  todoId: string; captureActive: () => () => boolean;
  onSaved?: (mode: TodoComposerDraft["mode"]) => void;
  /** The save did not go through and the field is still on screen: give the person back what they wrote. */
  onFailed?: (draft: TodoComposerDraft) => void;
  onOperationSaved?: () => void;
}) {
  const t = useTranslations("timeline");
  const operationsText = useTranslations("formOperations");
  const locale = useLocale();
  const owner = useOperationOwner();
  const operations = useOperations();
  const router = useRouter();
  const previousFailure = useRef<number | null>(null);
  const [error, setError] = useState<string>();
  const scope = `todo:${todoId}:composer`;
  const pending = operations.some((operation) => operation.scope === scope && operation.status === "pending");
  const uncertain = operations.some((operation) => operation.scope === scope && operation.status === "unknown");

  /** `after` is the newest comment on the card as it is sent, so its own comment can be told apart when it arrives. */
  function send(text: string, mode: TodoComposerDraft["mode"], after = 0) {
    setError(undefined);
    const active = captureActive();
    const snapshot: TodoComposerDraft & { after: string } = { kind: "todo-composer", todo: todoId, mode, text, after: String(after) };
    const label = t(mode === "comment" ? "send" : mode === "note" ? "addSubnote" : "addSubtask");
    let id = 0;
    const operation = owner.start({
      scope,
      label: `${label}: ${text.trim().slice(0, 60)}`,
      snapshot,
      order: scope,
      authenticationError: operationsText("authenticationError"),
      send: async (token) => {
        const outcome = await saveTodoComposer(snapshot, token, locale, {
          authentication: operationsText("authenticationError"),
          rejected: t(mode === "comment" ? "commentFail" : mode === "note" ? "subnoteFail" : "subtaskFail"),
        });
        if (outcome.status === "succeeded") markLanded(id, scope, snapshot);
        return outcome;
      },
    });
    id = operation.id;
    void operation.settled.then((result) => {
      if (result.status === "account-changed") return;
      if (result.status === "succeeded") {
        if (previousFailure.current !== null) owner.discard(previousFailure.current);
        onOperationSaved?.();
        if (active()) onSaved?.(mode);
        refreshSoon(router);
        return;
      }
      if (result.status === "unknown") router.refresh();
      if (!active()) return;
      setError(result.status === "failed" ? result.error : operationsText("unknown"));
      if (result.status === "failed") {
        previousFailure.current = operation.id;
        onFailed?.(snapshot);
      }
    });
  }
  return { send, pending, uncertain, error, clearError: () => setError(undefined) };
}
