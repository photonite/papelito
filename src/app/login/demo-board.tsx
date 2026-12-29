"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { BoardPeople } from "@/components/board/board-name";
import { TodoNote } from "@/components/card/todo-row";
import type { Todo } from "@/lib/todos/view";
import { SURFACES, TINTS, type Surface, type Tint } from "@/lib/todos/boards";

const lena = { id: "demo-lena", name: "Lena", avatar: "origami:35" };
const sam = { id: "demo-sam", name: "Sam", avatar: "origami:155" };
const ana = { id: "demo-ana", name: "Ana", avatar: "origami:203" };

const people = [
  { ...lena, owner: true },
  { ...sam, owner: false, admin: true },
  { ...ana, owner: false },
];

/** A sample card, with everything a real one carries. */
function sample(todo: Partial<Todo> & Pick<Todo, "id" | "title" | "color" | "paper">): Todo {
  return {
    kind: "todo",
    description: null,
    descriptionVersion: 1,
    due_date: null,
    due_time: null,
    time_zone: null,
    repeat: null,
    occurrences: [],
    occurrenceDate: null,
    status: "open",
    created_at: "2026-01-01T00:00:00Z",
    pinned: false,
    frame: null,
    size: null,
    role: "recipient",
    owner: lena,
    members: [],
    invites: [],
    linkOn: false,
    parentId: null,
    people: [lena, sam, ana],
    boardPeople: [],
    manages: false,
    assignees: [],
    attachments: [],
    invitees: [],
    subtasks: { done: 0, total: 0 },
    ...todo,
  };
}

// The width a fitted board is drawn at before it is scaled to its space, so its three notes always sit side by side. In rem, so it grows with the text on a big screen.
const FIT_WIDTH = "51.25rem";
// How far a fitted board may grow past that.
const FIT_MAX_ZOOM = 1.4;

/** A board as it looks once someone is signed in. The cards are the app's own, drawn from sample text and made inert: a picture of the app, not its data. Its surface and color can be tried. `fit` draws it at a desktop width and scales it, like a picture, to the width and height its parent leaves it. */
export function DemoBoard({ fit = false }: { fit?: boolean }) {
  const frame = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<number>();
  // The tallest the board can be at the width it has, so no space is left above and below it.
  const [tallest, setTallest] = useState<number>();
  useEffect(() => {
    const el = frame.current;
    if (!fit || !el) return;
    // offsetWidth and offsetHeight are the board's own size, before the zoom.
    const observer = new ResizeObserver(([entry]) => {
      const height = board.current?.offsetHeight || 1;
      const byWidth = Math.min(FIT_MAX_ZOOM, entry.contentRect.width / (board.current?.offsetWidth || 1));
      setTallest(height * byWidth);
      setZoom(Math.min(byWidth, entry.contentRect.height / height));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [fit]);
  const t = useTranslations("login");
  const boards = useTranslations("boards");
  const [surface, setSurface] = useState<Surface>("cork");
  const [tint, setTint] = useState<Tint>("natural");
  const notes = [
    sample({ id: "demo-a", title: t("demoATitle"), description: t("demoAText"), color: "yellow", paper: "hstripes", status: "done", frame: "washi" }),
    sample({ id: "demo-b", title: t("demoBTitle"), description: t("demoBText"), color: "pink", paper: "plain", assignees: [sam], subtasks: { done: 1, total: 3 }, frame: "stars" }),
    sample({ id: "demo-c", title: t("demoCTitle"), description: t("demoCText"), color: "blue", paper: "checks", kind: "note", status: null, pinned: true }),
  ];
  return (
    <div className={`flex w-full flex-col gap-4 ${fit ? "min-h-0 flex-1 justify-center" : ""}`}>
      {/* Fitted, the board is taken out of the flow, so the space it is given doesn't depend on its own size. */}
      <div ref={frame} style={fit ? { maxHeight: tallest } : undefined} className={fit ? "relative min-h-24 flex-1" : "w-full"}>
      <div className={fit ? "absolute inset-0 flex items-center justify-center" : undefined}>
      <div ref={board} inert aria-hidden dir="ltr" data-surface={surface} data-tint={tint} style={fit ? { width: FIT_WIDTH, zoom, visibility: zoom ? undefined : "hidden" } : undefined} className={`landing-board relative shrink-0 overflow-hidden rounded-3xl p-8 text-start shadow-lg ring-1 ring-black/10 ${fit ? "" : "w-full max-sm:p-5"}`}>
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <span dir="auto" className="font-hand text-3xl font-bold">{t("demoBoard")}</span>
          <BoardPeople boardId="demo" people={people} inert />
        </div>
        <ul className={`grid items-start gap-x-6 gap-y-8 pt-8 ${fit ? "grid-cols-3 gap-x-10" : "grid-cols-1 sm:grid-cols-3 sm:gap-x-10"}`}>
          {notes.map((todo) => (
            <TodoNote key={todo.id} todo={todo} subtasks={[]} comments={todo.id === "demo-b" ? 2 : 0} userId="demo-viewer" sharedBoard="demo" />
          ))}
        </ul>
      </div>
      </div>
      </div>
      {/* A visitor can try the surfaces and colors before signing in: one small row, named by tooltips. */}
      {/* Fitted, its swatches are a little smaller on a phone, so the surfaces fill one row and the colors the next. */}
      <div role="group" aria-label={boards("surface")} className={`flex flex-wrap items-center justify-center ${fit ? "shrink-0" : ""}`}>
        {SURFACES.map((sf) => (
          <button key={sf} type="button" aria-label={boards(`surfaces.${sf}`)} aria-pressed={sf === surface} data-tooltip={boards(`surfaces.${sf}`)} data-testid={`surface-${sf}`} onClick={() => setSurface(sf)} className={`flex size-8 shrink-0 items-center justify-center rounded-md motion-safe:transition hover:scale-110 ${fit ? "max-sm:size-[26px]" : ""}`}>
            <span aria-hidden data-surface={sf} data-tint="natural" className={`surface-swatch block size-5 rounded-md border border-current/35 ${sf === surface ? "ring-2 ring-current" : ""}`} />
          </button>
        ))}
        <span aria-hidden className={`mx-2 h-4 w-px bg-foreground/25 ${fit ? "max-sm:hidden" : ""}`} />
        {TINTS.map((ti) => (
          <button key={ti} type="button" aria-label={boards(`tints.${ti}`)} aria-pressed={ti === tint} data-tooltip={boards(`tints.${ti}`)} data-testid={`tint-${ti}`} onClick={() => setTint(ti)} className={`flex size-8 shrink-0 items-center justify-center rounded-full motion-safe:transition hover:scale-110 ${fit ? "max-sm:size-[26px]" : ""}`}>
            <span aria-hidden data-surface={surface} data-tint={ti} className={`surface-swatch block size-4 rounded-full border border-current/35 ${ti === tint ? "ring-2 ring-current" : ""}`} />
          </button>
        ))}
      </div>
    </div>
  );
}
