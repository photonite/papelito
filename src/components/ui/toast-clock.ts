/** How long a toast shows, and so how long what it offers to undo can still be taken back. */
export const TOAST_MS = 6000;
/** However long it is paused, a toast leaves this long after it appeared: a completion's Undo must reach the server inside its 30 seconds. */
export const TOAST_CAP_MS = 20000;

/** A toast's countdown: it runs from `start`, stands still while paused, and never runs past the cap. */
export function toastClock(start: number) {
  let remaining = TOAST_MS;
  let since: number | null = start;
  return {
    /** Milliseconds from `now` until the toast ends. */
    left(now: number) {
      const capLeft = TOAST_CAP_MS - (now - start);
      return since === null ? capLeft : Math.min(remaining - (now - since), capLeft);
    },
    pause(now: number) {
      if (since === null) return;
      remaining -= now - since;
      since = null;
    },
    resume(now: number) {
      if (since === null) since = now;
    },
  };
}
