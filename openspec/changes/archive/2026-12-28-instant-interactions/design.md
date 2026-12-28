# Design

## Context

Saves on a card's details go through two paths today:

- **`useTrackedAction`** (comment edit and delete, subtask and attachment delete) and **`useTodoComposerSave`** (new comments, subtasks and subnotes). Both start an operation on the app-wide operation owner, show `pending(key)` while it runs, and call `router.refresh()` once it succeeds. Nothing changes on screen until that refresh brings the server's rows. The composer is read-only while its save runs, so a second comment can't be written.
- **`RemindersPanel`** posts with its own `fetch`, sets `busy` (which disables every button in the panel), and refreshes after success. It doesn't go through the operation owner at all, so a failed reminder save isn't in the Save activity panel.

The operation owner already keeps what each save is about (`label`, `snapshot` holding the draft text), its status, and runs saves that share an `order` key one after another.

The panel can already put a reminder into words from its fields (`describeReminder`, `nextMoment`). The comment list can draw a comment from its body, author and time. So the browser can draw every pending item without asking the server.

Comment ids are database identities (`bigint generated always`), so the browser can't know a new comment's id before the server answers. Reminder ids are UUIDs with a database default.

## Goals / Non-Goals

**Goals:**
- Every detail save in the spec shows at once and puts back what failed, as the spec requires.
- Pending items survive leaving and reopening the card, because they are drawn from the operation owner, which outlives the card screen.
- One small, reusable way of doing this, not one per component.

**Non-Goals:**
- No server, route or database changes, so no client-chosen ids.
- The board list, which already shows its saves at once through `useBackgroundSave` and `useOptimisticCard`.
- Live updates from other people; Realtime stays as it is.

## Decisions

### 1. Pending items are drawn from the operation owner, not kept in component state

A component lists the operations in its scope that are `pending` and draws each from its snapshot. An unsure one is not drawn, because the reload after it shows what is true: a comment from `{ text }`, a reminder from its fields, a delete as "hide this id". Nothing extra is stored, a pending comment is still shown after the card is closed and reopened, and the Save activity panel and the card agree because they read the same thing.

*Alternative:* `useOptimistic` in each component. Its state is lost when the card unmounts, and it only lives for one transition, which doesn't fit saves that outlive the screen.

### 2. A confirmed item stays shown until the refresh brings the real row

The owner marks a save as succeeded before `router.refresh()` has landed. Dropping the pending row at that moment would make it vanish and reappear. So the hook keeps a succeeded operation's item, with no saving mark, until a reload that started after its success has finished (the refresh generation from decision 7). This is the same "landed, then refreshed" idea `useOptimisticCard` already uses (`landedMeta` plus `metaRefreshing`).

Matching the real row isn't needed: once the refresh has landed, the server's list already holds it.

### 3. One small hook: `usePendingDetails(scopePrefix)`

It returns the pending and confirming operations for a scope, with their snapshots and status, and tracks the confirming refresh from decision 2. `useTrackedAction` gains an option to run without blocking a second run of the same key: each run gets its own scope suffix and a shared `order`, so two quick comments save in sequence. Comments, subtasks, attachments and reminders use the hook. No other new abstraction.

### 4. The composer clears at once and puts failed text back

On send, the composer starts the save (now ordered, with a unique scope per post), clears the field and stays writable. If the save fails, its snapshot text is put back in the field when the field is empty. If someone has started typing again, the failure stays in the Save activity panel, whose Recover already restores the draft. Words are never overwritten.

### 5. Reminders move onto the operation owner

The panel's `post` becomes an operation through `useTrackedAction`, with the reminder's fields as its snapshot, a label ("Reminder on <card>"), and `order` per card. The panel-wide `busy` goes away; only the reminder being changed is marked. A pending new reminder is drawn with a temporary key and the same `describeReminder` words. The bell counts pending adds and leaves out pending removals. The limit is checked in the browser before sending, as it is shown today, and the server still enforces it. A refusal takes the row away and shows the existing message.

### 6. Deletes hide at once, and a failure shows them again

Comment, subtask and attachment rows are filtered out while a delete for their id is pending or confirming. On failure the filter stops and the row is back in place with `action.error` on it, as today.

### 7. One shared reload for saves that land close together

Today each save calls `router.refresh()` once its scope has nothing pending. Realtime then sees the same row change and calls `refreshSoon` (`live-refresh.tsx`, a 150 ms trailing debounce), so one save reloads the page twice. With one operation per post (decision 3), quick posts would each reload as well.

All save-driven reloads go through `refreshSoon` instead, which is extended:

- It stays a trailing debounce, so reloads asked for within the window are merged into one.
- It has a maximum wait of about 1 s, so a long run of saves still shows progress.
- At most one reload runs at a time. A request that arrives during a reload queues exactly one follow-up instead of starting a second one alongside it.
- Each reload that finishes advances a refresh generation. Decision 2 holds a confirmed item until a reload that *started after* its success has finished, not until its own `router.refresh()`.

Realtime's echo of our own save lands in the same merged reload.

*Alternative:* throttle (leading edge). It reloads at once on the first save and then refuses further ones, so the last save of a run may wait a full window, or be missed without a trailing call. A trailing debounce with a maximum wait gives both: one reload per run, and none put off for long.

The failure paths (`router.refresh()` after a failed or unknown save) stay immediate, since they put the screen right.

### 8. Sharing keeps the tracked action as it is

Invitations, links and answering invitations keep the blocking `pending` path. The spec names them so a later change doesn't make them instant by accident.

## Risks / Trade-offs

- [Refresh races: a refresh started by another save brings the server's list while a pending comment is still unconfirmed] → Pending items are drawn from the operation owner, not from the server list, so both show without a duplicate until the confirming refresh. A comment's server row can't be confused with the pending one, because the pending one is dropped only after its own refresh.
- [A pending comment shows a moment before mentions are turned into invites] → The invite toast already comes from the save's answer (`announceMentionInvites`), and that stays as it is.
- [Two pending reminders could together pass the per-card limit] → The browser counts pending adds toward the limit before allowing another. The server refusal remains the backstop and puts the row back.
- [Signing out with pending detail saves] → This is already covered by "Confirm account changes during pending work", because they are operations on the owner.

## Migration Plan

This is client code only, and it ships in one deploy. Reverting the commit restores the waiting behaviour. No data changes.
