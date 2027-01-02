"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { directionOf } from "@/i18n/locales";
import { pickFiles, pickerConfig, preparePicker } from "@/lib/google-drive/picker";
import { isSafeIconDataUri } from "@/lib/attachments/icon";
import { attachmentLabel } from "@/lib/form-operations/attachment-client";
import { googleFile } from "@/lib/todos/timeline";
import type { Todo } from "@/lib/todos/view";
import { iconButton, smallIconButton } from "@/components/ui/buttons";
import { Icon, type IconName } from "@/components/ui/icon";
import { Rich } from "@/components/ui/rich";
import { SyncGlitter } from "./pending-notes";
import { useUnsaved } from "@/components/saving/unsaved";
import { RESET_TODO } from "./close-todo";
import { useAttachmentSave } from "./use-attachment-save";
import { useTrackedAction } from "@/components/saving/use-tracked-action";
import { usePendingDetails } from "@/components/saving/pending-details";
import { fieldError } from "@/components/ui/form-field-styles";

// Google's own mark, so it is not redrawn like the app's icons.
// eslint-disable-next-line @next/next/no-img-element
const driveLogo = <img src="/drive.svg" alt="" aria-hidden className="h-[18px] w-5 shrink-0" />;

const kindIcons: Record<NonNullable<ReturnType<typeof googleFile>>, IconName> = {
  "Google Doc": "📝", "Google Sheet": "📊", "Google Slides": "📽️", "Google Drive": "📁",
};

/** The icon an attachment wears, by where its link goes or the site's fetched icon. */
export function AttachmentMark({ url, icon }: { url: string; icon?: string | null }) {
  const [brokenIcon, setBrokenIcon] = useState<string | null>(null);
  let kind: ReturnType<typeof googleFile> = null;
  try {
    kind = googleFile(new URL(url));
  } catch {
    kind = null;
  }
  if (kind === "Google Drive") return driveLogo;
  if (kind) return <Icon e={kindIcons[kind]} />;
  if (isSafeIconDataUri(icon) && brokenIcon !== icon) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={icon}
        alt=""
        aria-hidden
        width={18}
        height={18}
        className="size-[18px] shrink-0 rounded-sm object-contain"
        onError={() => setBrokenIcon(icon)}
      />
    );
  }
  return <Icon e="🔗" />;
}

function Item({ attachment, removable }: { attachment: Todo["attachments"][number]; removable: boolean }) {
  const t = useTranslations("attach");
  const locale = useLocale();
  const c = useTranslations("common");
  const [asking, setAsking] = useState(false);
  const action = useTrackedAction("attachment");
  const key = `delete:${attachment.id}`;
  const pending = action.pending(key);
  // Hidden while its delete saves; if it comes back, the failure is read from the save.
  const error = action.error ?? action.failure(key);
  function remove() {
    action.run({
      key,
      label: t("removeTitle", { name: attachment.name }),
      path: `/api/form-saves/attachments/${attachment.id}/delete`,
      rejected: t("tryAgain"),
      onSuccess: () => setAsking(false),
    });
  }
  return (
    <li data-testid="attachment" dir={directionOf(locale)} className="flex items-center gap-1 text-sm">
      <a href={attachment.url} target="_blank" rel="noopener noreferrer" className="slip flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg px-3 py-1">
        <AttachmentMark url={attachment.url} icon={attachment.icon} />
        <span dir="auto" className="min-w-0 break-words"><Rich text={attachment.name} /></span>
      </a>
      {asking ? (
        <>
          <button type="button" className={smallIconButton} disabled={pending} aria-label={c("confirm")} data-tooltip={t("confirmRemove")} onClick={remove}><Icon e="✅" /></button>
          <button type="button" className={smallIconButton} disabled={pending} aria-label={c("cancel")} data-tooltip={c("cancel")} onClick={() => setAsking(false)}><Icon e="✖️" /></button>
        </>
      ) : (
        removable && <button type="button" className={smallIconButton} aria-label={t("removeTitle", { name: attachment.name })} data-tooltip={t("remove")} onClick={() => setAsking(true)}><Icon e="🗑️" /></button>
      )}
      {error && <span role="alert" className="text-xs text-danger">{error}</span>}
    </li>
  );
}

/** The files and pages a todo holds. */
export function Attachments({ todo, userId }: { todo: Todo; userId: string }) {
  const t = useTranslations("attach");
  const operationsText = useTranslations("formOperations");
  const locale = useLocale();
  // Shown at once while saving, and removed at once while deleting.
  const adding = usePendingDetails(`todo:${todo.id}:attachment`);
  const removing = new Set(usePendingDetails("attachment:delete").map((d) => d.scope.split(":").at(-1)));
  const shown = todo.attachments.filter((a) => !removing.has(a.id));
  if (!shown.length && !adding.length) return null;
  return (
    <ul data-testid="attachments" aria-label={t("list")} className="flex flex-col gap-1.5">
      {shown.map((a) => <Item key={a.id} attachment={a} removable={todo.manages || a.addedBy === userId} />)}
      {adding.map((d) => {
        const rawUrl = String(d.snapshot.url ?? "");
        const fromDrive = d.snapshot.source === "drive";
        const label = attachmentLabel(rawUrl, String(d.snapshot.name ?? ""), fromDrive);
        return (
          <li key={`p${d.id}`} data-testid="attachment" data-pending dir={directionOf(locale)} className="relative flex items-center gap-1 text-sm">
            <span className="slip flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg px-3 py-1">
              <AttachmentMark url={rawUrl} />
              <span dir="auto" className="min-w-0 break-words"><Rich text={label} /></span>
            </span>
            {d.status === "pending" && <><SyncGlitter /><span className="sr-only">{operationsText("pending")}</span></>}
          </li>
        );
      })}
    </ul>
  );
}

/** Where an attachment is added: a pasted link, or files picked from Drive. */
export function AttachBox({ todoId, onDone, toggles, field, sendIcon }: { todoId: string; onDone: () => void; toggles: React.ReactNode; field: string; sendIcon: React.ReactNode }) {
  const t = useTranslations("attach");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string>();
  const [selecting, setSelecting] = useState(false);
  const choosing = useRef(false);
  const lifetime = useRef(0);
  useLayoutEffect(() => {
    lifetime.current++;
    const deactivate = () => { lifetime.current++; };
    window.addEventListener(RESET_TODO, deactivate);
    return () => { deactivate(); window.removeEventListener(RESET_TODO, deactivate); };
  }, []);
  const attachment = useAttachmentSave({
    todoId,
    captureActive: () => {
      const current = lifetime.current;
      return () => lifetime.current === current;
    },
    onFailed: (draft) => {
      if (draft.source !== "drive") setUrl((current) => (current.trim() ? current : draft.url));
    },
  });
  const pending = selecting;
  useUnsaved(() => url.trim() !== "");
  const picker = pickerConfig();
  const configured = picker !== null;
  useEffect(() => { if (configured) preparePicker().catch(() => {}); }, [configured]);

  async function chooseFiles() {
    if (pending || choosing.current || !picker) return;
    choosing.current = true;
    setSelecting(true);
    setError(undefined);
    const current = lifetime.current;
    try {
      const files = await pickFiles(picker);
      if (lifetime.current === current && files.length) {
        attachment.save(files.map((file) => ({ ...file, fromDrive: true })));
        onDone();
      }
    } catch {
      if (lifetime.current === current) setError(t("couldnt"));
    } finally {
      choosing.current = false;
      if (lifetime.current === current) {
        setSelecting(false);
      }
    }
  }

  return (
    <form
      data-testid="attach-box"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const trimmed = url.trim();
        if (!trimmed) return;
        setUrl("");
        attachment.save([{ name: "", url: trimmed, fromDrive: false }]);
      }}
    >
      <div className="flex items-end gap-1">
        <fieldset disabled={pending} className="contents">{toggles}</fieldset>
        <input className={field} value={url} onChange={(e) => { setUrl(e.target.value); setError(undefined); attachment.clearError(); }} readOnly={pending} aria-label={t("link")} placeholder={t("paste")} autoFocus inputMode="url" />
        {picker && (
          <button type="button" className={iconButton} disabled={pending} aria-label={t("fromDrive")} data-tooltip={t("chooseDrive")} onClick={chooseFiles}>
            {driveLogo}
          </button>
        )}
        <button className={`${iconButton} ${picker ? "-ms-4" : ""}`} disabled={pending || !url.trim()} aria-label={t("attachLink")} data-tooltip={t("attachLink")}>{sendIcon}</button>
      </div>
      <p className="note-muted mt-1.5 px-1 text-[11px] leading-snug">{t("note")}</p>
      {error && <p role="alert" className={fieldError}>{error}</p>}
      {attachment.error && <p role="alert" className={fieldError}>{attachment.error}</p>}
    </form>
  );
}
