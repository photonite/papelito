"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { attachmentLabel, saveAttachment, type AttachmentDraft } from "@/lib/form-operations/attachment-client";
import { useOperationOwner, useOperations } from "@/components/saving/operation-provider";
import { refreshSoon } from "@/components/saving/live-refresh";
import { markLanded } from "@/components/saving/pending-details";

export function useAttachmentSave({ todoId, captureActive, onSaved, onFailed, onOperationSaved }: {
  todoId: string;
  captureActive: () => () => boolean;
  onSaved?: () => void;
  onFailed?: (draft: AttachmentDraft) => void;
  onOperationSaved?: () => void;
}) {
  const t = useTranslations("attach");
  const operationsText = useTranslations("formOperations");
  const locale = useLocale();
  const owner = useOperationOwner();
  const operations = useOperations();
  const router = useRouter();
  const previousFailure = useRef<number | null>(null);
  const [error, setError] = useState<string>();
  const scope = `todo:${todoId}:attachment`;
  const pending = operations.some((operation) => operation.scope === scope
    && (operation.status === "pending" || operation.status === "unknown"));
  const uncertain = operations.some((operation) => operation.scope === scope && operation.status === "unknown");

  function save(files: { name: string; url: string; fromDrive?: boolean }[]) {
    if (!files.length) return;
    setError(undefined);
    const active = captureActive();
    const started = files.map((file) => {
      const displayName = attachmentLabel(file.url, file.name, file.fromDrive);
      const snapshot: AttachmentDraft = {
        kind: "attachment",
        todo: todoId,
        name: file.fromDrive ? file.name : "",
        url: file.url,
        source: file.fromDrive ? "drive" : "link",
      };
      let id = 0;
      const operation = owner.start({
        scope,
        label: displayName ? `${t("attachLink")}: ${displayName}` : t("attachLink"),
        snapshot,
        order: scope,
        authenticationError: operationsText("authenticationError"),
        send: async (token) => {
          const outcome = await saveAttachment(snapshot, token, locale, {
            authentication: operationsText("authenticationError"),
            rejected: t("couldnt"),
          });
          if (outcome.status === "succeeded") markLanded(id, scope, snapshot);
          return outcome;
        },
      });
      id = operation.id;
      return { operation, snapshot };
    });

    void Promise.all(started.map(({ operation }) => operation.settled)).then((results) => {
      if (results.some((result) => result.status === "account-changed")) return;
      const failedIndex = results.findIndex((result) => result.status === "failed");
      if (results.every((result) => result.status === "succeeded")) {
        if (previousFailure.current !== null) owner.discard(previousFailure.current);
        onOperationSaved?.();
        if (active()) onSaved?.();
        refreshSoon(router);
        return;
      }
      if (results.some((result) => result.status === "succeeded" || result.status === "unknown")) {
        router.refresh();
      }
      if (!active()) return;
      const failed = failedIndex >= 0 ? results[failedIndex] : undefined;
      setError(failed?.status === "failed" ? failed.error : operationsText("unknown"));
      if (failedIndex >= 0) {
        previousFailure.current = started[failedIndex].operation.id;
        onFailed?.(started[failedIndex].snapshot);
      }
    });
  }

  return { save, pending, uncertain, error, clearError: () => setError(undefined) };
}
