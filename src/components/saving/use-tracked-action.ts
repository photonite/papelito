"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { postTrackedSave } from "@/lib/form-operations/client-request";
import type { RecoverySnapshot } from "@/lib/form-operations/operation-owner";
import { useOperationOwner, useOperations } from "./operation-provider";
import { announceMentionInvites } from "@/components/card/mention-invite-toast";
import { refreshSoon } from "./live-refresh";
import { markLanded } from "./pending-details";

export function useTrackedAction(scopePrefix: string, active: () => boolean = () => true) {
  const locale = useLocale();
  const operationsText = useTranslations("formOperations");
  const router = useRouter();
  const owner = useOperationOwner();
  const operations = useOperations();
  const busy = useRef(new Set<string>());
  const [error, setError] = useState<string>();

  function run({
    key,
    label,
    path,
    fields = {},
    snapshot,
    order,
    rejected,
    repeatable,
    refresh = true,
    onSuccess,
    onFailure,
    explain,
  }: {
    key: string;
    label: string;
    path: string;
    fields?: Record<string, string>;
    snapshot?: RecoverySnapshot;
    order?: string;
    /** Safe to run again: the same request ends in the same state. */
    repeatable?: boolean;
    /** Refresh the current route once the last pending save in this scope succeeds. */
    refresh?: boolean;
    rejected: string;
    /** The words for a refusal the server explained, from its answer; `rejected` when it gives none. */
    explain?: (answer: { error?: unknown }) => string | undefined;
    onSuccess?: (value: unknown) => void;
    /** Called while the component is still on screen when the save did not go through, so it can put back what it took away. */
    onFailure?: () => void;
  }) {
    const scope = `${scopePrefix}:${key}`;
    if (!order && (busy.current.has(key) || owner.getSnapshot().some((operation) => operation.scope === scope
      && (operation.status === "pending" || operation.status === "unknown")))) return false;
    busy.current.add(key);
    setError(undefined);
    const body = new FormData();
    for (const [name, value] of Object.entries(fields)) body.set(name, value);
    let id = 0;
    const operation = owner.start({
      scope,
      label,
      snapshot,
      order,
      repeatable,
      authenticationError: operationsText("authenticationError"),
      send: async (token) => {
        const response = await postTrackedSave(path, token, locale, body);
        if (response.status === 401) return { status: "failed", error: operationsText("authenticationError") };
        if (response.status >= 400 && response.status < 500) {
          const answer = explain ? ((await response.json().catch(() => ({}))) as { error?: unknown }) : {};
          return { status: "failed", error: (explain && explain(answer)) || rejected };
        }
        if (!response.ok) return { status: "unknown" };
        const result: unknown = await response.json();
        if (!result || typeof result !== "object" || Array.isArray(result)) return { status: "unknown" };
        announceMentionInvites(result);
        // What the card drew for this save stays until the reload that brings the server's rows.
        markLanded(id, scope, snapshot ?? {});
        return { status: "succeeded", value: result };
      },
    });
    id = operation.id;
    void operation.settled.then((outcome) => {
      busy.current.delete(key);
      if (outcome.status === "account-changed") return;
      if (outcome.status === "succeeded") {
        if (refresh && !owner.getSnapshot().some((o) => o.scope === scope && o.status === "pending")) refreshSoon(router);
        if (active()) onSuccess?.(outcome.value);
      } else {
        // Whatever the card drew is gone now; an unsure save shows what is true instead.
        if (outcome.status === "unknown") router.refresh();
        if (active()) {
          setError(outcome.status === "failed" ? outcome.error : operationsText("unknown"));
          onFailure?.();
        }
      }
    });
    return operation.id;
  }

  const pending = (key: string) => operations.some((operation) => operation.scope === `${scopePrefix}:${key}`
    && (operation.status === "pending" || operation.status === "unknown"));
  const uncertain = (key: string) => operations.some((operation) => operation.scope === `${scopePrefix}:${key}`
    && operation.status === "unknown");

  // A row that was hidden while it saved comes back as a new component, so its failure is read from the save itself.
  const failure = (key: string) => operations.findLast((operation) => operation.scope === `${scopePrefix}:${key}`
    && operation.status === "failed")?.error;

  return { run, pending, uncertain, failure, error, clearError: () => setError(undefined), setError };
}
