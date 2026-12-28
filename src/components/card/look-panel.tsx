"use client";

import { useTranslations } from "next-intl";
import { FramePicker } from "./frame";
import { COLORS, PAPERS, SIZES, type Color, type Frame, type Paper, type Size } from "@/lib/todos/notes";

/**
 * The look choices of a note on a white panel: color and size on one row, then paper, then frames.
 * One panel for a new note's form and for an existing note; `onColor` and `onPaper` are left out where only the owner may change them.
 */
export function LookPanel({
  color,
  paper,
  size,
  frame,
  disabled,
  onColor,
  onPaper,
  onSize,
  onFrame,
}: {
  color: Color;
  paper: Paper;
  size: Size | null;
  frame: Frame | null;
  disabled?: boolean;
  onColor?: (color: Color) => void;
  onPaper?: (paper: Paper) => void;
  onSize: (size: Size | null) => void;
  onFrame: (frame: Frame | null) => void;
}) {
  const look = useTranslations("look");
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-2">
        {onColor && (
          <>
          <div role="group" aria-label={look("color")} className="flex">
            {COLORS.map((col) => (
              <button key={col} type="button" aria-label={look(`colors.${col}`)} aria-pressed={col === color} data-tooltip={look(`colors.${col}`)} onClick={() => onColor?.(col)} disabled={disabled} className="group grid size-8 place-items-center rounded-full sm:size-9">
                <span aria-hidden data-color={col} className={`block size-6 rounded-full border border-black/25 bg-[var(--note)] motion-safe:transition-transform group-hover:scale-110 ${col === color ? "ring-2 ring-[#262420] ring-offset-1" : ""}`} />
              </button>
            ))}
          </div>
          </>
        )}
      </div>
      {/* A card's size only shows on the board, so each size is named and the choice is said back: changing it is never silent. */}
      <div className="flex flex-col gap-1 border-t border-black/10 pt-1.5">
        <div role="group" aria-label={look("size")} className="flex rounded-full bg-black/[0.06] p-0.5">
          {([SIZES[0], null, SIZES[1]] as const).map((z) => {
            const on = z === size;
            return (
              <button key={z ?? "normal"} type="button" aria-label={look(z ?? "normal")} aria-pressed={on} onClick={() => onSize(z)} disabled={disabled}
                className={`flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full px-2 text-sm capitalize ${on ? "bg-[#262420] font-medium text-white" : "hover:bg-black/[0.06]"}`}>
                <span aria-hidden data-color={color} className={`block shrink-0 bg-[var(--note)] shadow-[0_0_0_1px_rgb(0_0_0/0.3)] ${z === "small" ? "h-2 w-3" : z === "large" ? "h-3.5 w-5" : "h-2.5 w-4"}`} />
                <span aria-hidden>{look(z ?? "normal")}</span>
              </button>
            );
          })}
        </div>
        <p aria-live="polite" data-testid="size-said" className="px-1 text-xs opacity-70">{look("sizeShown", { size: look(size ?? "normal") })}</p>
      </div>
      {onPaper && (
      <div role="group" aria-label={look("paper")} className="grid grid-cols-8 border-t border-black/10 pt-1.5">
        {PAPERS.map((p) => (
          <button key={p} type="button" aria-label={look(`papers.${p}`)} aria-pressed={p === paper} data-tooltip={look(`papers.${p}`)} onClick={() => onPaper?.(p)} disabled={disabled} className="group grid h-9 place-items-center rounded-md">
            <span aria-hidden data-color={color} data-paper={p} className={`block size-7 rounded-[4px] border border-black/25 bg-[var(--note)] motion-safe:transition-transform group-hover:scale-110 ${p === paper ? "ring-2 ring-[#262420] ring-offset-1" : ""}`} />
          </button>
        ))}
      </div>
      )}
      <FramePicker compact value={frame} color={color} disabled={disabled} onPick={onFrame} className="border-t border-black/10 pt-1.5" />
    </>
  );
}
