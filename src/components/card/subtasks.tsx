"use client";

import { LinkPending } from "@/components/saving/fetch-activity";
import Link from "next/link";
import { useEffect, useState, useId } from "react";
import { PeopleList, type Lookup } from "./assign";
import { useTranslations } from "next-intl";
import { canAssign, hasStatus } from "@/lib/todos/kinds";
import { todoHref } from "@/lib/todos/boards";
import { type Todo } from "@/lib/todos/view";
import { Avatar } from "@/components/ui/avatar";
import { smallIconButton } from "@/components/ui/buttons";
import { Checkbox } from "@/components/ui/checkbox";
import { useCompletion } from "./completion";
import { DueDate } from "./due-date";
import { Rich } from "@/components/ui/rich";
import { seedOf, type Seed } from "@/components/ui/seed";
import { Icon } from "@/components/ui/icon";
import { useTrackedAction } from "@/components/saving/use-tracked-action";
import { usePendingDetails } from "@/components/saving/pending-details";
import { SyncGlitter } from "./pending-notes";
import { smallCount, cardPanel, cardSection } from "@/components/ui/class-names";

/** How many of a todo's direct subtasks are done. Nothing for a todo without any. */
export function Count({ subtasks }: { subtasks: Todo["subtasks"] }) {
  const t = useTranslations("subtasks");
  if (!subtasks.total) return null;
  const label = t("count", { done: subtasks.done, total: subtasks.total });
  return (
    <span data-testid="subtask-count" className={smallCount} data-tooltip={label}>
      <span aria-hidden><Icon e="☑️" /> {subtasks.done}/{subtasks.total}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** Who a todo is for, as their photos. */
export function Assignees({ people, userId }: { people: Todo["assignees"]; userId: string }) {
  const t = useTranslations("subtasks");
  if (!people.length) return null;
  const mine = people.some((p) => p.id === userId);
  const label = t("forPeople", { names: people.map((p) => (p.id === userId ? t("you") : p.name)).join(", ") });
  return (
    <span data-testid="assignees" className="flex min-w-0 items-center gap-1" data-tooltip={label}>
      <span className="flex shrink-0 items-center -space-x-1.5">
        {people.slice(0, 3).map((p) => <Avatar key={p.id} name={p.name} url={p.avatar} size={22} />)}
      </span>
      {people.length > 3 && <span aria-hidden className="text-xs">+{people.length - 3}</span>}
      {mine && <span aria-hidden data-testid="assigned-to-you" className="rounded-full border border-current/40 px-1.5 text-[11px] leading-4 whitespace-nowrap">{t("forYou")}</span>}
      <span className="sr-only">{label}</span>
    </span>
  );
}

function Line({ todo, userId, lookup, parent, viewingBoard, canDelete }: { todo: Todo; userId: string; lookup: Lookup; parent: Seed["parent"]; viewingBoard: string | null; canDelete: boolean }) {
  const t = useTranslations("subtasks");
  const c = useTranslations("common");
  const status = useTranslations("status");
  const { crossing, reopening, toggle } = useCompletion();
  const done = todo.status === "done";
  const struck = (done && !reopening.has(todo.id)) || crossing.has(todo.id);
  const [assigning, setAssigning] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const action = useTrackedAction("subtask");
  const key = `delete:${todo.id}`;
  const pending = action.pending(key);
  // The line is hidden while its delete saves, so if it comes back the failure is read from the save.
  const error = action.error ?? action.failure(key);
  function remove() {
    action.run({
      key,
      label: t("deleteTitle", { title: todo.title }),
      path: `/api/form-saves/subtasks/${todo.id}/delete`,
      rejected: c("tryAgain"),
      onSuccess: () => setDeleting(false),
    });
  }
  useEffect(() => {
    if (!assigning) return;
    // Escape closes the list first, and only then the note.
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      // Unless it is for the list of suggested addresses.
      if (e.target instanceof Element && e.target.matches('[role="combobox"][aria-expanded="true"]')) return;
      e.preventDefault();
      setAssigning(false);
    }
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [assigning]);
  return (
    <li data-testid="subtask" data-id={todo.id} data-seed={JSON.stringify(seedOf(todo, [], userId, parent))}>
      <div className="flex items-start">
      {hasStatus(todo.kind) ? (
        <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
          <Checkbox
            size={24}
            aria-label={struck ? t("reopen", { title: todo.title }) : t("mark", { title: todo.title })}
            checked={struck}
            onChange={() => toggle(todo)}
          />
        </label>
      ) : (
        // A note has nothing to tick.
        <span aria-hidden data-testid="note-mark" className="flex size-11 shrink-0 items-center justify-center text-xl leading-none">•</span>
      )}
      <Link href={todoHref(todo.id, viewingBoard)} scroll={false} className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg px-1 py-1 motion-safe:transition-colors hover:bg-foreground/[0.06]">
        <LinkPending />
        <span dir="auto" className={`min-w-0 flex-1 basis-24 font-hand text-lg leading-6 break-words ${struck ? "line-through decoration-2" : ""}`}><Rich text={todo.title} /></span>
        {todo.status === "in_progress" && (
          <span className="shrink-0 text-base" data-tooltip={status("in_progress")}>
            <Icon e="✍️" />
            <span className="sr-only">{status("in_progress")}</span>
          </span>
        )}
        <Count subtasks={todo.subtasks} />
        {todo.due_date && (
          <span className="note-muted shrink-0 text-xs whitespace-nowrap">
            <DueDate card={todo} compact />
          </span>
        )}
        <Assignees people={todo.assignees} userId={userId} />
      </Link>
      {canAssign(todo.kind) && (
        <button type="button" className={`${smallIconButton} mt-1`} aria-label={t("assignTitle", { title: todo.title })} aria-expanded={assigning} data-tooltip={t("assign")} onClick={() => setAssigning(!assigning)}>
          <Icon e="🎯" className={todo.assignees.length ? "" : "opacity-50 grayscale"} />
        </button>
      )}
      {canDelete && (
        <button type="button" className={`${smallIconButton} mt-1`} aria-label={t("deleteTitle", { title: todo.title })} aria-expanded={deleting} data-tooltip={t("delete")} onClick={() => setDeleting(!deleting)}>
          <Icon e="🗑️" />
        </button>
      )}
      </div>
      {deleting && (
        <div className="mb-2 ms-11 flex items-center gap-1 text-sm">
          <span className="min-w-0">{todo.subtasks.total ? t("deleteWithSubs") : t("deleteIt")}</span>
          <button type="button" className={smallIconButton} disabled={pending} aria-label={c("confirm")} data-tooltip={t("yesDelete")} onClick={remove}><Icon e="✅" /></button>
          <button type="button" className={smallIconButton} disabled={pending} aria-label={c("cancel")} data-tooltip={c("cancel")} onClick={() => setDeleting(false)}><Icon e="✖️" /></button>
          {error && <span role="alert" className="text-danger">{error}</span>}
        </div>
      )}
      {!deleting && error && <p role="alert" className="mb-2 ms-11 text-sm text-danger">{error}</p>}
      {assigning && (
        <div className={`note-drop mb-2 ms-11 ${cardPanel} p-2`}>
          <PeopleList todo={todo} userId={userId} lookup={lookup} assignOnly />
        </div>
      )}
    </li>
  );
}

/** A todo's direct subtasks, one line each. New ones are written in the comment box. */
export function Subtasks({ subtasks, userId, lookup, parent, viewingBoard, deletableIds }: { subtasks: Todo[]; userId: string; lookup: Lookup; parent: Seed["parent"]; viewingBoard: string | null; deletableIds: string[] }) {
  const t = useTranslations("subtasks");
  const operationsText = useTranslations("formOperations");
  const titleId = useId();
  // Written in the comment box and still saving, or being deleted: shown as they will be.
  // shortcut: a new line is not matched to its server copy, so a reload started before it landed can show both for a moment; match by title if that shows up.
  const adding = usePendingDetails(`todo:${parent?.id}:composer`).filter((d) => d.snapshot.mode === "todo" || d.snapshot.mode === "note");
  const deleting = new Set(usePendingDetails("subtask:delete").map((d) => d.scope.split(":").at(-1)));
  const shown = subtasks.filter((s) => !deleting.has(s.id));
  if (!shown.length && !adding.length) return null;
  const todos = shown.filter((s) => hasStatus(s.kind));
  return (
    <section data-testid="subtasks" aria-labelledby={titleId} className={`${cardSection} px-2 pb-1 pt-2`}>
      <h3 className="flex items-center justify-between gap-2 px-1 pb-1 text-sm font-medium">
        <span id={titleId}>{t("section")}</span>
        {/* Counted as on the board: only todos, which can be done. */}
        <Count subtasks={{ total: todos.length, done: todos.filter((s) => s.status === "done").length }} />
      </h3>
      <ul className="flex flex-col">
        {shown.map((sub) => <Line key={sub.id} todo={sub} userId={userId} lookup={lookup} parent={parent} viewingBoard={viewingBoard} canDelete={deletableIds.includes(sub.id)} />)}
        {adding.map((d) => (
          <li key={`p${d.id}`} data-testid="subtask" data-pending className="relative flex min-h-11 items-center">
            <span aria-hidden className="flex size-11 shrink-0 items-center justify-center text-xl leading-none">{d.snapshot.mode === "todo" ? <Checkbox size={24} disabled tabIndex={-1} /> : "•"}</span>
            <span dir="auto" className="min-w-0 flex-1 px-1 font-hand text-lg leading-6 break-words"><Rich text={String(d.snapshot.text)} /></span>
            {d.status === "pending" && <><SyncGlitter /><span className="sr-only">{operationsText("pending")}</span></>}
          </li>
        ))}
      </ul>
    </section>
  );
}
