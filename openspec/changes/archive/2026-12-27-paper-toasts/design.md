# Design

## Context

See proposal.md for why. Today each of the six toasts owns its message state, its `setTimeout` that clears it, and its markup, written out again in each file. Two of them also guard something that has not been carried out yet:

- `board-deletion.tsx` keeps a timer per deleted note (`UNDO_MS`, 6s) that deletes it for good, separate from the toast; leaving the page flushes them all.
- `completion.tsx` sends "done" after a 400ms debounce; Undo after that asks the server, which refuses it 30 seconds after the completion.

The selection bar closes when an action finishes, so it never shares the screen with the batch toast; positions do not need to change.

## Goals / Non-Goals

**Goals:**
- One shell that owns the look, the motion, the countdown and every way of closing a toast.
- The delete undo window is the toast's countdown.

**Non-Goals:**
- A single toast stack or queue for the whole app; each owner still shows at most one toast of its own, where it does today.
- Changing which events show a toast or what it says.

## Decisions

### A `Toast` component in `src/components/ui/toast.tsx`

It takes the message to show (or none), an icon, the text, an optional Undo, an `onClose(reason)` callback, a `testid`, and position classes. Owners keep their own state and decide what to show; the shell does the rest. The visible markup, `role="status"`, `dir`, the close button and its strings come from the shell.

- *Alternative: a context-based toast service (`useToast().show(...)`).* It would also solve stacking, but every owner would change how it shows a toast, and two toasts would still need a place to go. That is option C, left for later.

### The shell owns the countdown and reports why it closed

`onClose` is called once with `"timeout"`, `"dismiss"` (close button, Escape, swipe) or `"undo"`. Owners clear their state in it. The shell resets the countdown when the message's key changes, so a replacement gets a fresh 6 seconds. Pausing tracks `pointerenter`/`pointerleave` and `focusin`/`focusout` on the card and keeps the remaining time.

A toast closes no later than 20 seconds after it appeared, whatever the pauses. That one cap keeps a completion's Undo inside the server's 30 seconds with room for a slow request, and it is simpler than a cap per kind.

### Deleting for good moves to the toast's end

`board-deletion.tsx` drops its per-note timers. When the delete toast closes by `"timeout"` or `"dismiss"`, the notes it covered are deleted for good; when a new delete replaces the toast, the notes of the old one are deleted for good first. The `pagehide`/`visibilitychange` flush stays as it is. The batch delete from the selection bar already shares one entry through `batch`, so it follows the same path. `UNDO_MS` stays the countdown's length and is used by the shell.

- *Alternative: pause the owner's timers from the shell.* Two clocks would have to agree; moving the decision to the toast's end leaves one.

Completion keeps its debounce and its server Undo; only the 20 second cap touches it. The pin, batch, notification and joined toasts have nothing pending and only clear their state.

### Leaving keeps the last message

When the owner passes no message, the shell keeps rendering the last one with a `leaving` class until its fade ends (or at once with reduced motion), then renders nothing. A message whose key changes while one is showing swaps in place, with no leave.

### Motion and swipe in CSS and pointer events

Enter: rise about 1rem and fade, about 250ms, with a little overshoot; leave: fade and drop back, about 180ms. Both live in `src/app/styles/status.css` beside the joined toast's keyframes, under `prefers-reduced-motion: no-preference`, with a plain fade otherwise. Swipe: on a touch pointer the card follows a horizontal drag; past about a third of its width, or a quick flick, it closes with `"dismiss"`, otherwise it springs back. A vertical drag is left to the page. No new dependency.

### The paper look

The joined toast's classes become the base: `bg-surface`, a soft `border-foreground/20` border, `rounded-2xl`, and a shadow stronger than `shadow-xl` so the card stands out over notes. The text drops from the background colour to the normal text colour. The Undo button keeps the `quiet` style, now in the text colour. Icons come from `Icon`: ✅ completion, 🗑️ delete, 📌 pin, ☑️ batch, 💬 notification, 🎉 joined. The joined toast passes its confetti as an extra child and keeps its title in `font-hand`.

## Risks / Trade-offs

- [A paper toast is less loud than a dark one over a busy board] → the stronger shadow and border; check it on a full board in light and dark mode before finishing.
- [Deletes now happen at the toast's end, so a bug in `onClose` could leave a note hidden but never deleted] → `pagehide` still flushes, and a test covers timeout, dismiss, replace and undo.
- [Swipe could fight with a board drag that starts under the toast] → the toast stops the pointer events it handles from reaching the board.
- [Tests that wait for a toast to vanish now wait for the fade] → they wait for the element to be gone, which already happens after the fade.
