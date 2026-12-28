# Tasks

## 1. Promo lifecycle

- [x] 1.1 Add the pure lifecycle (`canShow`, `afterClose`) and the `promos` storage read and write, including migration from the old `install-hint` key. Verify with a unit test covering: snooze for 14 days, shown again after it, retired on the 3rd dismissal, retired on use, old key read as 1 dismissal, and blocked storage meaning nothing shows.

## 2. Promo host and install promo

- [x] 2.1 Replace `InstallHint` with `PromoHost` in `src/app/(app)/layout.tsx`, moving the install promo's eligibility, text and 2s delay into it. Closing records through `afterClose`, and following the install page link retires the promo. Verify by moving `install-hint.test.ts` to the host and keeping it passing.
- [x] 2.2 Add the one-per-page-load flag and the wait for other `.toast` elements (MutationObserver). Verify with a unit or component test showing a due promo appears only after another toast is removed, and that a second promo on the same page is not shown.
- [x] 2.3 Update `e2e/install.spec.ts` for the snoozed and retired hint (closed means not shown on reload, and shown again once the stored snooze has passed). Verify the targeted e2e suite passes.

## 3. Push promo

- [x] 3.1 Move subscribe-and-save out of `notification-settings.tsx` into `turnOnPush(locale)` in `src/lib/push-client.ts`, and have settings call it. Verify that `e2e/notification-settings.spec.ts` still passes.
- [x] 3.2 Add `offerPromo(trigger)` and the host's push eligibility: `ok` and no subscription shows the push promo, `denied` retires it, and `ios-install` offers install with trigger-specific text. The action calls `turnOnPush`, and `failed` shows a short toast. Verify with unit tests for each eligibility branch.
- [x] 3.3 Fire `offerPromo("reminder")` after a successful reminder save in `reminders.tsx`, and `offerPromo("invite")` after a successful invite in `people-panel.tsx` and in the board invite's `onSaved` in `board-sharing-panel.tsx`. Verify with an e2e test in `reminders.spec.ts`: saving a reminder with push off shows the push promo, closing it opens no permission dialog, and saving another reminder after a reload shows nothing.

## 4. Text

- [x] 4.1 Add the push promo, action, failure and iPhone install strings to `messages/en.json`, `es.json` and `ar.json`, using "papelito" in Spanish where a card is meant. Verify that the locale key-parity check (or the build) passes and that no string is missing in any locale.

## 5. Integration

- [x] 5.1 Run the full test suite once before committing. Verify that it passes, then check by hand on a phone-sized viewport that the install promo and a reminder's push promo never show together on one page load.

## Workflow follow-up

- Archive the change after review, syncing the `device-promos` and `installable-app` specs.
