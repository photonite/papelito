"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { directionOf } from "@/i18n/locales";
import { quiet, smallIconButton } from "@/components/ui/buttons";
import { Icon, type IconName } from "@/components/ui/icon";
import { toastClock } from "@/components/ui/toast-clock";

/** The fade out, kept in step with `.toast-leave` in status.css. */
export const LEAVE_MS = 180;

export type CloseReason = "timeout" | "dismiss" | "undo";

type Props = {
  /** What is being said: nothing hides the toast, and a new value is a new toast with a fresh countdown. Owners pass their toast state. */
  message: unknown;
  icon: IconName;
  children: React.ReactNode;
  /** Undo for what the toast says; pressing it calls this, then `onClose("undo")`. */
  undo?: () => void;
  /** The undo button's label when it does something else, such as Install. Defaults to Undo. */
  action?: string;
  /** Called once per message, when its time is up, it is closed, or Undo is pressed. The owner clears its state here. */
  onClose: (reason: CloseReason) => void;
  testid: string;
  undoTestid?: string;
  /** Where it sits: position, layer and width. */
  className: string;
  /** Long text wraps instead of being cut short. */
  wrap?: boolean;
  /** Drawn behind the icon, such as the joined toast's confetti. */
  extra?: React.ReactNode;
};

type Shown = Pick<Props, "message" | "icon" | "children" | "undo" | "action" | "extra">;

/** The app's short message: a paper card that rises in, pauses while in use, and closes by its button, Escape or a swipe. */
export function Toast(props: Props) {
  const { message, onClose, testid, undoTestid, className, wrap } = props;
  const t = useTranslations("board");
  const locale = useLocale();
  // The last message stays on screen while it fades out, after the owner has let it go.
  const [last, setLast] = useState<Shown | null>(null);
  const open = message != null && message !== false;
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  if (open && last?.message !== message) {
    setLast(props);
    setDx(0);
  }
  const drag = useRef<{ x: number; y: number; at: number; sideways: boolean } | null>(null);
  const clock = useRef<ReturnType<typeof toastClock> | null>(null);
  const closed = useRef<unknown>(null);

  const close = (reason: CloseReason) => {
    if (closed.current === message) return;
    closed.current = message;
    onClose(reason);
  };
  const expire = useEffectEvent(() => close("timeout"));

  // A new message gets the whole time again. Declared before the countdown, so it resets before the countdown reads it.
  useEffect(() => {
    if (!open) return;
    clock.current = toastClock(Date.now());
    closed.current = null;
  }, [open, message]);

  const paused = hover || focus;
  useEffect(() => {
    const running = clock.current;
    if (!open || !running) return;
    if (paused) running.pause(Date.now());
    else running.resume(Date.now());
    const timer = setTimeout(expire, running.left(Date.now()));
    return () => clearTimeout(timer);
  }, [open, message, paused]);

  // Once it has faded out, it is gone.
  useEffect(() => {
    if (open || !last) return;
    const timer = setTimeout(() => { setLast(null); setHover(false); setFocus(false); }, LEAVE_MS);
    return () => clearTimeout(timer);
  }, [open, last]);

  const shown = open ? props : last;
  if (!shown) return null;
  const leaving = !open;

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    if (event.pointerType !== "touch" || leaving) return;
    drag.current = { x: event.clientX, y: event.clientY, at: Date.now(), sideways: false };
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start) return;
    const x = event.clientX - start.x;
    const y = event.clientY - start.y;
    if (!start.sideways) {
      // A vertical drag is the page's.
      if (Math.abs(y) > 10 && Math.abs(y) > Math.abs(x)) { drag.current = null; return; }
      if (Math.abs(x) < 10) return;
      start.sideways = true;
      setDragging(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setDx(x);
  };
  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    drag.current = null;
    setDragging(false);
    if (!start?.sideways) return;
    const x = event.clientX - start.x;
    const flick = Math.abs(x) / Math.max(1, Date.now() - start.at) > 0.5;
    if (Math.abs(x) > event.currentTarget.offsetWidth / 3 || flick) {
      setDx(Math.sign(x) * event.currentTarget.offsetWidth);
      close("dismiss");
    } else setDx(0);
  };

  return (
    <div
      role="status"
      dir={directionOf(locale)}
      data-testid={testid}
      data-leaving={leaving || undefined}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocus(false); }}
      onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); close("dismiss"); } }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { drag.current = null; setDragging(false); setDx(0); }}
      style={dx ? { translate: `${dx}px 0`, opacity: 1 - Math.min(0.6, Math.abs(dx) / 400) } : undefined}
      className={`toast fixed flex min-h-12 touch-pan-y items-center gap-2 rounded-2xl border-2 border-foreground/20 bg-surface py-1 pe-1 ps-3 text-sm shadow-[2px_6px_18px_rgb(0_0_0/0.22),0_1px_3px_rgb(0_0_0/0.12)] ${dragging ? "" : "motion-safe:transition-[translate,opacity]"} ${leaving ? "toast-leave pointer-events-none" : "toast-enter"} ${className}`}
    >
      {shown.extra}
      <Icon e={shown.icon} className="toast-icon size-7 shrink-0" />
      <span className={`min-w-0 flex-1 ${wrap ? "break-words py-2" : "truncate"}`}>{shown.children}</span>
      {shown.undo && (
        <button type="button" data-testid={undoTestid} onClick={() => { shown.undo!(); close("undo"); }} className={`${quiet} !min-h-11 shrink-0 underline`}>{shown.action ?? t("undo")}</button>
      )}
      <button type="button" onClick={() => close("dismiss")} aria-label={t("dismiss")} data-tooltip={t("dismiss")} className={`${smallIconButton} shrink-0`}>✕</button>
    </div>
  );
}
