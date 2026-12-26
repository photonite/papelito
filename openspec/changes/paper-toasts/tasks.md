# Tasks

## 1. The toast shell

- [x] 1.1 Add `src/components/ui/toast.tsx`: the paper card (surface colour, soft border, strong shadow, `rounded-2xl`), the icon, the text, an optional Undo in the `quiet` style, the close button (glyph with `aria-label` and tooltip), `role="status"`, `dir` from the locale and a `testid` prop; verify the type check passes and a unit test renders it with and without Undo
- [x] 1.2 Add the countdown: 6 seconds (`UNDO_MS`), reset when the message key changes, paused on pointer over and focus inside and resumed with the time left, capped at 20 seconds after it appeared, and `onClose("timeout" | "dismiss" | "undo")` called once; verify with fake timers in a unit test covering timeout, pause and resume, the 20 second cap, a replacement resetting the time, and one call per toast
- [x] 1.3 Add closing by Escape while focus is inside and by a sideways swipe on a touch pointer (follows the finger, closes past a third of the width or on a flick, springs back otherwise, leaves vertical drags to the page, keeps its pointer events from the board); verify with a unit test for Escape and a browser test with touch for swipe and spring-back
- [x] 1.4 Add the enter and leave motion in `src/app/styles/status.css` (rise and fade in about 250ms, fade and drop back about 180ms, fade only under reduced motion), with the shell keeping the last message while it leaves and swapping a replacement in place; verify that a unit test sees the last message still rendered while leaving and gone after, and check the motion by eye in the running app with reduced motion on and off

## 2. Move the toasts onto the shell

- [x] 2.1 `board-deletion.tsx`: render the shell with 🗑️, drop the per-note timers, delete for good on `"timeout"` and `"dismiss"` and for the old notes when a new delete replaces the toast, and keep the `pagehide`/`visibilitychange` flush; verify `e2e/delete-from-board.spec.ts` passes and add browser checks that a note survives a 15 second hover followed by Undo and that the first of two quick deletes is deleted for good
- [x] 2.2 `completion.tsx`: render the shell with ✅ for the undo and occurrence toasts (with `dir`, and the close button they lack today) and keep the plain message toasts on it without Undo; verify `src/components/card/completion.test.tsx` and `e2e/card-series.spec.ts` pass
- [x] 2.3 `bricks.tsx`: render the shell with 📌, drop the 8 second timer for the shell's 6, and keep closing the toast when another drag begins; verify `e2e/notes.spec.ts` passes and its pin toast leaves after 6 seconds
- [x] 2.4 `board-selection.tsx`: render the shell with ☑️ and drop its own timer; verify `e2e/batch-card-actions.spec.ts` passes
- [x] 2.5 `notifications-bell.tsx`: render the shell with 💬 at its current place and drop its own timer; no test covers this toast today, so verify in the running app that a new notification shows it, then closes on its own and by its button
- [x] 2.6 `joined-toast.tsx`: render the shell with 🎉, the `font-hand` title and the confetti as an extra child, keep the wiggle and drop its own timers and pop-in for the shell's; verify the joined toast still shows once after joining and its confetti plays

## 3. Check the whole

- [x] 3.1 On a full board, in light and dark mode, in English and Arabic, at phone and desktop width, trigger each of the six toasts and verify that each is readable over the notes, sits where it did, enters and leaves smoothly and closes by button, Escape and swipe; adjust the shadow or border if any toast is hard to see
- [x] 3.2 Verify no toast markup is left outside the shell (`grep -rn 'role="status"' src/components` shows only the shell and non-toast uses) and run the full test suite before committing
