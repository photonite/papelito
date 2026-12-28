# Design

## Context

Two pieces exist today:
- `InstallHint` (`src/components/account/install-hint.tsx`) is mounted once in `src/app/(app)/layout.tsx`. It is a `Toast` that remembers in `localStorage` under the key `install-hint` that it was shown, and then never shows again.
- Push is turned on only from `notification-settings.tsx`. Its `turnOn()` calls `subscribe()`, saves the device to `/api/form-saves/account/push` and keeps the resulting states (`blocked`, `failed`) local to that screen.

`Toast` already reports why it closed: `timeout`, `dismiss` or `undo`, where `undo` is how its action button reports a tap. Every toast carries the `.toast` class. The rules are in `specs/device-promos/spec.md` and `specs/installable-app/spec.md`.

## Goals / Non-Goals

**Goals:**
- One host component owns every promo, so the rules for one promo at a time, snoozing and retiring live in one place.
- Adding a promo later means adding a new entry, not new plumbing.

**Non-Goals:**
- Sharing promo state across devices or with the server.
- A general toast queue. Promos wait for other toasts, but other toasts keep working as they do today.

## Decisions

**1. A `PromoHost` replaces `InstallHint` in the app layout.** It renders a single `Toast` and decides which promo, if any, it shows. The install promo's current eligibility (`hintFor`, `hintMessage`, the phone check and the 2s delay) moves into it unchanged.
- Alternative considered: one component per promo, coordinating through shared state. It needs the same coordination with more moving parts.

**2. One `localStorage` key, `promos`, holds `{ [promo]: { dismissals, until, retired } }`.** The lifecycle is a pure function with a unit test:
- `canShow(record, now)`
- `afterClose(record, reason, now)`: `timeout` and `dismiss` add a dismissal and set `until` to now + 14 days, and the third dismissal retires the promo. `undo`, meaning the action was used, retires it.

If storage is blocked, the host shows nothing, as `InstallHint` does today.
- Migration: on first read, if `install-hint` exists and `promos.install` doesn't, write `install: { dismissals: 1, until: 0 }`, then delete the old key.

**3. Triggers are a window event.** The reminder save in `reminders.tsx`, the card invite in `people-panel.tsx` and the board invite's `onSaved` in `board-sharing-panel.tsx` each call `offerPromo("reminder" | "invite")`, which dispatches a `CustomEvent` that the host listens for. Each call is one line at a success point, with no new provider wrapped around the tree.
- Alternative considered: a React context. It needs a provider and threading through the tree for the same single call.
- The mention-invite toast is left out on purpose, because its invitation can still be undone while it shows.

**4. Push eligibility is computed on the device when the trigger fires.**
- If `pushSupport()` is `"ios-install"`, offer the install promo with trigger-specific text.
- If it is `"ok"`: when `Notification.permission` is `"denied"`, retire the push promo; when `currentSubscription()` is not null, show nothing; otherwise show the push promo.
- *shortcut:* a subscription that exists on the device but isn't saved for this person counts as on. Signing in already releases foreign subscriptions, so this only matters if a device save failed. Upgrade to checking the person's saved devices if it shows up.

**5. Turning push on is shared code.** The subscribe-and-save part of `turnOn()` moves to `src/lib/push-client.ts` as `turnOnPush(locale): "on" | "blocked" | "failed"`. Settings and the promo both call it. Settings keeps its own state handling, and the promo shows a short toast on `failed`.

**6. "No other toast on screen" means checking the DOM for `.toast` elements other than the host's own.** If any are present, the host watches with a `MutationObserver` and shows the promo once none remain. A due promo is dropped if the page unloads first. "One per page load" is a flag on the host, set when a promo shows.

**7. Text.** New keys go in the existing `install` and `notifications` namespaces of `messages/{en,es,ar}.json`:
- the push promo for a reminder and for an invite
- its action label
- a failure message
- the iPhone install text for each trigger

The Spanish text calls cards "papelitos".

## Risks / Trade-offs

- [A promo waits on a toast that never leaves, such as a pinned one] → Toasts end after 6 seconds unless hovered or focused, so the wait is bounded in practice. A promo that is still waiting is dropped on unload.
- [Users of the old hint see it up to twice more] → Intended, as the spec states. The 14-day snooze spaces the offers out.
- [The browser blocks the permission dialog because the tap went through an async gap] → `turnOnPush` calls `Notification.requestPermission()` first, straight from the tap, as `subscribe()` already does.

## Migration Plan

This change is client only. Old devices are migrated in place when the `install-hint` key is first read. Rolling back the code leaves an unused `promos` key behind, and the old hint would show again once on devices whose `install-hint` key was already removed. That is acceptable.
