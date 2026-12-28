"use client";

import * as PaperArt from "@/components/art/paper";
import { Children, useEffect, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import { IntlMessageFormat } from "intl-messageformat";
import { useLocale, useTranslations } from "next-intl";
import { dayTag } from "@/lib/todos/activity";
import { intlTag } from "@/i18n/translate";
import { describeRepeat } from "@/lib/todos/repeat";
import { directionOf } from "@/i18n/locales";
import type { Kind } from "@/lib/todos/kinds";
import { postTrackedSave } from "@/lib/form-operations/client-request";
import { EmojiPicker } from "./emoji-picker";
import { AttachBox } from "./attachments";
import { useUnsaved } from "@/components/saving/unsaved";
import { activityMessage, activityName, changedText, type ActivityInvitee, type ActivityRow } from "@/lib/todos/activity";
import { isBlank, timeline, tokenize, unconfirmedPosts, withPendingChanges, type CommentRow, type TimelineItem } from "@/lib/todos/timeline";
import type { Profiles } from "@/lib/todos/view";
import { Avatar } from "@/components/ui/avatar";
import { iconButton, smallIconButton } from "@/components/ui/buttons";
import { SendGlyph } from "@/components/ui/glyphs";
import { Rich } from "@/components/ui/rich";
import { MentionPicker, useMentionText } from "./mention-picker";
import { cardSection } from "@/components/ui/class-names";
import { Icon, type IconName } from "@/components/ui/icon";
import { RESET_TODO } from "./close-todo";
import { useTodoComposerSave } from "./use-todo-composer-save";
import { useTrackedAction } from "@/components/saving/use-tracked-action";
import { useOperations } from "@/components/saving/operation-provider";
import { usePendingDetails, type PendingDetail } from "@/components/saving/pending-details";
import { SyncGlitter } from "./pending-notes";

const FIRST = 5;
const PAGE = 10;

// The same dashed line to write on as editing a description.
const field = "field-sizing-content max-h-48 min-h-11 w-full resize-none rounded-none border-0 border-b border-dashed border-current/35 bg-transparent px-0 py-2 text-base leading-6 outline-none placeholder:text-current/50 focus:border-solid focus:border-current/70";

/** Only as much of the date as is needed: the time today, the day this year, the year before that. */
function when(iso: string, tag: string) {
  const date = new Date(iso);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString(tag, { hour: "numeric", minute: "2-digit" });
  return date.toLocaleDateString(tag, { day: "numeric", month: "short", year: date.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}

function Body({ text }: { text: string }) {
  return (
    <p dir="auto" data-testid="comment-body" className="break-words whitespace-pre-wrap [overflow-wrap:anywhere]">
      {tokenize(text).map((t, i) =>
        t.type === "text" ? (
          <Rich key={i} text={t.text} />
        ) : t.type === "link" ? (
          <a key={i} href={t.href} target="_blank" rel="noopener noreferrer" className="underline"><Rich text={t.text} /></a>
        ) : (
          <a key={i} href={t.href} target="_blank" rel="noopener noreferrer" data-testid="file-chip" className="inline-flex items-center gap-1 rounded-md border border-foreground/25 px-1.5 align-baseline text-sm hover:bg-foreground/10">
            <Icon e={({ "Google Doc": "📝", "Google Sheet": "📊", "Google Slides": "📽️", "Google Drive": "📁" } as const)[t.label]} />
            {t.label}
          </a>
        ),
      )}
    </p>
  );
}

const eventIcons: Record<ActivityRow["kind"], IconName> = {
  created: "✨", renamed: "✏️", due_date: "📅", description: "📝",
  started: "✍️", done: "✅", reopened: "🔄", undone: "🔄",
  accepted: "🤝", joined: "🤝", left: "👋", removed: "🚫",
  invited: "✉️", withdrew: "✖️", declined: "🚫",
  link_on: "🔗", link_replaced: "🔗", link_off: "🔗",
  comment_edited: "💬", comment_deleted: "💬",
  subtask_added: "➕", subtask_done: "✅", subtask_reopened: "🔄", subtask_deleted: "🗑️",
  assigned: "🎯", unassigned: "🎯",
  attached: "📎", detached: "📎",
  kind_changed: "📝",
  due_time: "🕘", repeat: "🔁", occurrence_done: "✅", occurrence_skipped: "⏭️", occurrence_cleared: "🔄", occurrence_written: "✏️",
  pinned: "📌",
  unpinned: "📌",
};

export function Event({ row, userId, avatar, subjectAvatar, invitee }: { row: ActivityRow; userId: string; avatar: string | null; subjectAvatar: string | null; invitee?: ActivityInvitee }) {
  const t = useTranslations("activity");
  const locale = useLocale();
  const repeatT = useTranslations("repeat");
  const text = changedText(row, t, (json) => describeRepeat(JSON.parse(json), repeatT, intlTag(locale)));
  const message = activityMessage(row, userId, t, dayTag(locale), locale !== "en", invitee?.display_name);
  const person = (value: string | number, name: string | undefined, url: string | null, key: string) =>
    typeof value === "string" && name ? (
      <span key={key} className="inline-flex items-center gap-1 align-middle">
        <Avatar name={name} url={url} size={16} /><bdi><Rich text={value} /></bdi>
      </span>
    ) : value;
  const actor = row.actor_id ? activityName(row.actor_name) : undefined;
  const subject = row.subject_id ? activityName(row.subject_name) : undefined;
  const inviteeName = activityName(invitee?.display_name);
  const pattern: unknown = t.raw(message.key);
  if (typeof pattern !== "string") throw new Error(`Invalid activity message: ${message.key}`);
  const parts = new IntlMessageFormat(pattern, locale).format<ReactElement>({
    ...message.values,
    ...(message.values.who !== undefined && { who: person(message.values.who, actor, avatar, "actor") }),
    ...(message.values.target !== undefined && { target: person(message.values.target, subject, subjectAvatar, "target") }),
    ...(message.values.name !== undefined && { name: person(message.values.name, subject, subjectAvatar, "name") }),
    ...(message.values.email !== undefined && { email: person(message.values.email, inviteeName, invitee?.avatar_url ?? null, "invitee") }),
  });
  const line = (
    <>
      <span>{Children.map(parts, (part) => typeof part === "string" ? <Rich text={part} /> : part)}</span>{" "}
      <time className="ms-1 inline-block opacity-75" dateTime={row.created_at} suppressHydrationWarning>{when(row.created_at, intlTag(locale))}</time>
    </>
  );
  return (
    <li data-testid="activity-entry" data-kind={row.kind} dir={directionOf(locale)} className="note-muted flex gap-2 text-xs">
      <span className="flex w-7 shrink-0 justify-center text-sm leading-4"><Icon e={eventIcons[row.kind]} /></span>
      <div className="min-w-0 flex-1">
        {text ? (
          <details className="group">
            <summary className="cursor-pointer list-none rounded break-words [&::-webkit-details-marker]:hidden">
              {line}
              <span aria-hidden className="ms-1 inline-block motion-safe:transition-transform group-open:rotate-90">›</span>
            </summary>
            <div className="mt-1 rounded-md bg-foreground/5 p-2 break-words">
              <p className="whitespace-pre-wrap line-through"><Rich text={text.previous} /></p>
              <p className="mt-1 whitespace-pre-wrap"><Rich text={text.next} /></p>
            </div>
          </details>
        ) : (
          <p className="break-words">{line}</p>
        )}
      </div>
    </li>
  );
}

function Comment({ comment, userId, owner, avatar, editing, saving, onEditing }: { comment: CommentRow & { body: string }; userId: string; owner: boolean; avatar: string | null; editing: boolean; saving: boolean; onEditing: (editing: boolean) => void }) {
  const t = useTranslations("timeline");
  const c = useTranslations("common");
  const tag = intlTag(useLocale());
  const [deleting, setDeleting] = useState(false);
  const mode = editing ? "edit" : deleting ? "delete" : "view";
  const input = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");
  const action = useTrackedAction("comment");
  const editPending = action.pending(`edit:${comment.id}`);
  const deletePending = action.pending(`delete:${comment.id}`);
  const pending = editPending || deletePending;
  const mine = comment.author_id === userId;
  const mention = useMentionText();
  useUnsaved(() => editing && !editPending && mention.store(draft) !== comment.body);

  // The new text shows at once; if it is refused, editing opens again with what was written.
  const save = () => {
    const body = mention.store(draft);
    if (pending || isBlank(body)) return;
    const started = action.run({
      key: `edit:${comment.id}`,
      label: t("editComment"),
      path: `/api/form-saves/comments/${comment.id}/edit`,
      fields: { body },
      snapshot: { kind: "comment-edit", comment: String(comment.id), body },
      rejected: c("tryAgain"),
      onFailure: () => onEditing(true),
    });
    if (started) onEditing(false);
  };
  const error = action.error ?? action.failure(`delete:${comment.id}`);

  return (
    // Like a chat: what you said is on the right, what others said is on the left.
    <li data-testid="comment" data-mine={mine || undefined} className={`group flex gap-2 ${mine ? "flex-row-reverse ps-6 rtl:flex-row rtl:ps-0 rtl:pe-6" : "pe-6"}`}>
      <Avatar name={comment.author_name} url={avatar} />
      <div className="min-w-0 flex-1">
        {mode === "edit" ? (
          <div className="mt-1">
            <div className="flex items-end gap-1">
            <textarea
              ref={input}
              autoFocus
              dir="auto"
              aria-label={t("editYours")}
              className={field}
              value={draft}
              readOnly={editPending}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") onEditing(false);
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
              }}
            />
            <EmojiPicker input={input} onChange={setDraft} />
            </div>
            <MentionPicker input={input} picks={mention.picks} onChange={setDraft} />
            <div className={`flex -space-x-2 ${mine ? "justify-end rtl:justify-start" : ""}`}>
              <button type="button" className={smallIconButton} disabled={pending || isBlank(draft)} aria-label={t("save")} data-tooltip={t("save")} onClick={save}>
                <Icon e="✅" />
              </button>
              <button type="button" className={smallIconButton} disabled={pending} aria-label={c("cancel")} data-tooltip={c("cancel")} onClick={() => onEditing(false)}>
                <Icon e="✖️" />
              </button>
            </div>
          </div>
        ) : (
          // What can be done to a comment sits beside it, on the side away from its author, so it's at hand on a phone.
          <div className={`flex items-center gap-1 ${mine ? "flex-row-reverse rtl:flex-row" : ""}`}>
            <div data-saving={saving || undefined} className={`slip relative w-fit min-w-0 max-w-full px-3 py-2 text-base leading-6 ${mine ? "slip-mine" : ""}`}>
              <Body text={comment.body} />
              {saving && <SavingMark />}
            </div>
            {mode === "view" && !saving && (mine || owner) && (
              // With a mouse they wait until you reach for the comment. A touch screen has no hover, so there they stay.
              <span data-testid="comment-actions" className="flex shrink-0 -space-x-2 motion-safe:transition-opacity pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100">
                {mine && (
                  <button type="button" className={smallIconButton} aria-label={t("editComment")} data-tooltip={t("edit")} onClick={() => { setDraft(mention.edit(comment.body)); action.clearError(); onEditing(true); }}>
                    <Icon e="✏️" />
                  </button>
                )}
                <button type="button" className={smallIconButton} aria-label={t("deleteComment")} data-tooltip={t("delete")} onClick={() => { action.clearError(); setDeleting(true); }}>
                  <Icon e="🗑️" />
                </button>
              </span>
            )}
          </div>
        )}
        <div className={`flex min-h-6 items-center gap-1 ${mine ? "flex-row-reverse rtl:flex-row" : ""}`}>
          <p className={`min-w-0 text-[11px] leading-4 break-words`}>
            <span className="font-medium"><Rich text={mine ? t("you") : comment.author_name} /></span>
            <time className="note-muted ms-2 inline-block" dateTime={comment.created_at} suppressHydrationWarning>{when(comment.created_at, tag)}</time>
            {comment.edited_at && <span className="note-muted ms-1">{t("edited")}</span>}
          </p>
          {mode === "delete" && (
            <span className="-my-1.5 flex items-center -space-x-2">
              <span className="pe-3 text-xs">{t("deleteAsk")}</span>
              <button type="button" className={smallIconButton} disabled={deletePending} aria-label={c("confirm")} data-tooltip={t("yesDelete")} onClick={() => action.run({
                key: `delete:${comment.id}`,
                label: t("deleteComment"),
                path: `/api/form-saves/comments/${comment.id}/delete`,
                repeatable: true,
                rejected: c("tryAgain"),
                onSuccess: () => setDeleting(false),
              })}>
                <Icon e="✅" />
              </button>
              <button type="button" className={smallIconButton} disabled={pending} aria-label={c("cancel")} data-tooltip={c("cancel")} onClick={() => setDeleting(false)}>
                <Icon e="✖️" />
              </button>
            </span>
          )}
        </div>
        {error && <p role="alert" className="mt-1 text-xs text-danger">{error}</p>}
      </div>
    </li>
  );
}

/** The syncing glitter, and the word for it for screen readers. */
function SavingMark() {
  const operationsText = useTranslations("formOperations");
  return <><SyncGlitter /><span className="sr-only">{operationsText("pending")}</span></>;
}

/** A comment just written here, drawn from what was sent until the server's copy is on screen. */
function PendingComment({ text, avatar, name, saving }: { text: string; avatar: string | null; name: string; saving: boolean }) {
  const t = useTranslations("timeline");
  return (
    <li data-testid="comment" data-mine data-pending className="flex flex-row-reverse gap-2 ps-6 rtl:flex-row rtl:ps-0 rtl:pe-6">
      <Avatar name={name} url={avatar} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-row-reverse items-center gap-1 rtl:flex-row">
          <div data-saving={saving || undefined} className="slip slip-mine relative w-fit min-w-0 max-w-full px-3 py-2 text-base leading-6">
            <Body text={text} />
            {saving && <SavingMark />}
          </div>
        </div>
        <p className="flex min-h-6 flex-row-reverse items-center text-[11px] leading-4 rtl:flex-row">
          <span className="font-medium">{t("you")}</span>
        </p>
      </div>
    </li>
  );
}

/** The id a save on one comment is about: the last part of its scope. */
const commentOf = (detail: PendingDetail) => Number(detail.scope.split(":").at(-1));

function Composer({ todoId, hidden, latestComment, onPosted }: { todoId: string; hidden: boolean; latestComment: number; onPosted: () => void }) {
  const t = useTranslations("timeline");
  const operationsText = useTranslations("formOperations");
  const operations = useOperations();
  const [text, setText] = useState("");
  // What is in the field now, read when a save fails: words typed since are never replaced.
  const written = useRef("");
  // What the composer writes: a comment, or a card inside this one, a todo or a note.
  const [adding, setAdding] = useState<Kind | null>(null);
  const subtask = adding !== null;
  const [attaching, setAttaching] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const lifetime = useRef(0);
  useLayoutEffect(() => {
    lifetime.current++;
    const deactivate = () => { lifetime.current++; };
    window.addEventListener(RESET_TODO, deactivate);
    return () => { deactivate(); window.removeEventListener(RESET_TODO, deactivate); };
  }, []);
  // Mentions are for comments: a sub-card's title is plain text.
  const mention = useMentionText();
  const composer = useTodoComposerSave({
    todoId,
    captureActive: () => {
      const current = lifetime.current;
      return () => lifetime.current === current;
    },
    onFailed: (draft) => {
      if (!isBlank(written.current)) return;
      const back = draft.mode === "comment" ? mention.edit(draft.text) : draft.text;
      written.current = back;
      setText(back);
      setAdding(draft.mode === "comment" ? null : draft.mode);
      input.current?.focus();
    },
  });
  const attachmentPending = operations.some((operation) => operation.scope === `todo:${todoId}:attachment`
    && (operation.status === "pending" || operation.status === "unknown"));
  useUnsaved(() => !isBlank(text));
  // The card shows what was sent at once, so the field is cleared for the next one.
  const send = () => {
    if (isBlank(text)) return;
    composer.send(adding ? text : mention.store(text), adding ?? "comment", latestComment);
    written.current = "";
    setText("");
    if (!adding) onPosted();
  };

  const change = (value: string) => {
    written.current = value;
    setText(value);
    composer.clearError();
  };

  const toggles = (
    <>
        <button type="button" disabled={attachmentPending} className={`${iconButton} ${adding === "todo" ? "before:bg-foreground/10" : "opacity-80"}`} aria-label={t("subtask")} aria-pressed={adding === "todo"} data-tooltip={adding === "todo" ? t("writeInstead") : t("addSubtaskTip")} onClick={() => { setAdding(adding === "todo" ? null : "todo"); setAttaching(false); composer.clearError(); input.current?.focus(); }}>
          <Icon e="☑️" />
        </button>
        <button type="button" disabled={attachmentPending} className={`${iconButton} -ms-4 ${adding === "note" ? "before:bg-foreground/10" : "opacity-80"}`} aria-label={t("subnote")} aria-pressed={adding === "note"} data-tooltip={adding === "note" ? t("writeInstead") : t("addSubnoteTip")} data-testid="add-subnote" onClick={() => { setAdding(adding === "note" ? null : "note"); setAttaching(false); composer.clearError(); input.current?.focus(); }}>
          <Icon e="📝" className="text-[15px]" />
        </button>
        <button type="button" disabled={attachmentPending} className={`${iconButton} -ms-4 ${attaching ? "before:bg-foreground/10" : "opacity-80"}`} aria-label={t("attach")} aria-expanded={attaching} data-tooltip={t("attachTip")} onClick={() => { setAttaching(!attaching); setAdding(null); composer.clearError(); }}>
          <Icon e="📎" className="text-[15px]" />
        </button>
    </>
  );
  const sendIcon = <SendGlyph className="size-6" />;

  // Hidden rather than unmounted, so a half-written comment is still here after editing another.
  return (
    <div className="mt-4" hidden={hidden}>
      {attaching ? (
        <AttachBox todoId={todoId} onDone={() => setAttaching(false)} toggles={toggles} field={field.replace("field-sizing-content", "min-w-0")} sendIcon={sendIcon} />
      ) : (
      <div className="flex flex-wrap items-end gap-1 sm:flex-nowrap">
        {toggles}
        <textarea
          ref={input}
          rows={1}
          data-composer
          dir="auto"
          aria-label={adding === "note" ? t("newSubnote") : subtask ? t("newSubtask") : t("writeComment")}
          placeholder={adding === "note" ? t("nameNotePlaceholder") : subtask ? t("namePlaceholder") : t("writePlaceholder")}
          className={`${field} max-sm:order-first`}
          value={text}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            // A title is one line, so Enter adds it.
            if (e.key === "Enter" && (subtask || e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
        />
        <EmojiPicker input={input} onChange={change} />
        <button type="button" className={`${iconButton} -ms-4`} aria-label={adding === "note" ? t("addSubnote") : subtask ? t("addSubtask") : t("send")} data-tooltip={adding === "note" ? t("addSubnote") : subtask ? t("addSubtask") : t("send")} disabled={isBlank(text)} onClick={send}>
          {sendIcon}
        </button>
      </div>
      )}
      {!attaching && !subtask && <MentionPicker input={input} picks={mention.picks} onChange={change} />}
      {composer.uncertain && <p role="status" className="mt-1 text-xs">{operationsText("unknown")}</p>}
      {composer.error && <p role="alert" className="mt-1 text-xs text-danger">{composer.error}</p>}
    </div>
  );
}

/** While the todo is on screen in a visible tab, its comment notification counts as read. */
function useMarkRead(todoId: string, latestComment: number) {
  const locale = useLocale();
  useEffect(() => {
    let cancelled = false;
    const read = () => {
      if (document.visibilityState !== "visible") return;
      void import("@/lib/supabase/client").then(({ createClient }) => createClient().auth.getSession()).then(({ data }) => {
        const token = data.session?.access_token;
        if (!cancelled && token) void postTrackedSave(`/api/form-saves/todos/${todoId}/comments/read`, token, locale, new FormData()).catch(() => {});
      });
    };
    read();
    document.addEventListener("visibilitychange", read);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", read);
    };
  }, [todoId, latestComment, locale]);
}

/** What has happened on the todo and what people said about it, oldest first. */
export function Timeline({
  todoId,
  activity,
  invitees,
  comments,
  userId,
  owner,
  avatars,
  children,
}: {
  todoId: string;
  activity: ActivityRow[];
  invitees: ActivityInvitee[];
  comments: CommentRow[];
  userId: string;
  owner: boolean;
  avatars: Profiles;
  children: React.ReactNode;
}) {
  const t = useTranslations("timeline");
  const [shown, setShown] = useState(FIRST);
  const [editing, setEditing] = useState<number | null>(null);
  const list = useRef<HTMLOListElement>(null);
  // The conversation first; the rest of the history is one tab away.
  const [only, setOnly] = useState(true);
  // What is being saved shows at once: new comments below, edits in place, deletes gone.
  const composing = usePendingDetails(`todo:${todoId}:composer`);
  const changing = usePendingDetails("comment:edit");
  const deleting = usePendingDetails("comment:delete");
  const posts = unconfirmedPosts(
    composing.filter((d) => d.snapshot.mode === "comment").map((d) => ({ id: d.id, text: String(d.snapshot.text), after: Number(d.snapshot.after ?? 0), saving: d.status === "pending" })),
    comments, userId,
  );
  const edits = new Map(changing.map((d) => [commentOf(d), String(d.snapshot.body)]));
  const savingEdits = new Set(changing.filter((d) => d.status === "pending").map(commentOf));
  const all = timeline(activity, withPendingChanges(comments, edits, new Set(deleting.map(commentOf))));
  const said = all.filter((i) => i.type === "comment");
  // Worth offering only when there is both talk and other activity to hide.
  const mixed = said.length > 0 && said.length < all.length;
  const items = only && mixed ? said : all;
  const older = Math.min(PAGE, items.length - shown);
  const latestComment = comments.reduce((max, c) => Math.max(max, c.id), 0);
  useMarkRead(todoId, latestComment);

  // A comment just sent is brought into view.
  const scrollToPost = useRef(false);
  useEffect(() => {
    if (!scrollToPost.current || posts.length === 0) return;
    scrollToPost.current = false;
    list.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [posts.length]);

  const entry = (item: TimelineItem) =>
    item.type === "event" ? (
      <Event key={item.key} row={item.event} userId={userId} avatar={(item.event.actor_id && avatars.get(item.event.actor_id)?.avatar) || null} subjectAvatar={(item.event.subject_id && avatars.get(item.event.subject_id)?.avatar) || null} invitee={["invited", "withdrew", "declined"].includes(item.event.kind) ? invitees.find((person) => person.invite_id === item.event.invite_id) : undefined} />
    ) : (
      <Comment key={item.key} comment={item.comment} userId={userId} owner={owner} avatar={(item.comment.author_id && avatars.get(item.comment.author_id)?.avatar) || null} editing={editing === item.comment.id} saving={savingEdits.has(item.comment.id)} onEditing={(on) => setEditing(on ? item.comment.id : null)} />
    );

  return (
    <section data-testid="activity" aria-label={t("activity")} className={`${cardSection} p-4 text-sm`}>
      {children}
      {mixed && (
        <div role="tablist" aria-label={t("show")} className="-mt-1 mb-3 flex gap-1 border-b border-foreground/15">
          {([[true, t("comments")], [false, t("allActivity")]] as const).map(([value, label]) => (
            <button key={label} type="button" role="tab" aria-selected={only === value} tabIndex={only === value ? 0 : -1}
              className={`-mb-px flex min-h-10 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm whitespace-nowrap max-sm:min-h-11 max-sm:px-2 ${only === value ? "border-foreground font-medium" : "border-transparent opacity-60 hover:opacity-100"}`}
              onClick={() => setOnly(value)}
              onKeyDown={(e) => {
                if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                setOnly(!value);
                (e.currentTarget.parentElement?.querySelector(`[aria-selected="false"]`) as HTMLElement | null)?.focus();
              }}>
              {value ? <Icon e="💬" className="text-base" /> : <PaperArt.History className="size-[18px]" />}
              {label}
            </button>
          ))}
        </div>
      )}
      {items.length > FIRST && (
        <div className="mb-1 flex justify-center gap-4">
          {older > 0 && (
            <button type="button" className="note-muted min-h-8 px-1 text-xs underline-offset-2 hover:underline" onClick={() => setShown(shown + older)}>
              {t("showOlder", { count: older })}
            </button>
          )}
          {shown > FIRST && (
            <button type="button" className="note-muted min-h-8 px-1 text-xs underline-offset-2 hover:underline" onClick={() => setShown(FIRST)}>
              {t("showLess")}
            </button>
          )}
        </div>
      )}
      {items.length === 0 && posts.length === 0 ? (
        <p className="note-muted">{t("none")}</p>
      ) : (
        <ol ref={list} className="flex flex-col gap-3">
          {items.slice(-shown).map(entry)}
          {posts.map((post) => (
            <PendingComment key={`p${post.id}`} text={post.text} saving={post.saving} name={avatars.get(userId)?.name ?? ""} avatar={avatars.get(userId)?.avatar ?? null} />
          ))}
        </ol>
      )}
      <Composer todoId={todoId} hidden={items.slice(-shown).some((i) => i.type === "comment" && i.comment.id === editing)} latestComment={latestComment} onPosted={() => (scrollToPost.current = true)} />
    </section>
  );
}
