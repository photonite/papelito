# Proposal

## Why

Many people never find two of Papelito's most useful features on a device. Installing the app is offered only by a single hint, shown once on a phone. Turning on push is offered only inside notification settings, so no one is asked at the moment push would help, such as right after setting a reminder that would otherwise appear only in the app. Short, well-timed offers that stop after a few dismissals would get more people onto installed, push-enabled devices without nagging anyone.

## What Changes

- Add device promos: short toasts that offer something this device can do but isn't doing yet. They are stored on the device only and never show in the notification list, by email or as a push.
- Give every promo one shared lifecycle:
  - Each dismissal, whether by ✕ or by letting the toast time out, snoozes that promo on this device for 14 days.
  - After 3 dismissals the promo is retired on this device.
  - Accepting the promo retires it. So does the browser reporting push permission as denied, since the page can't ask again.
  - At most one promo shows per visit, and a promo never shows while another toast is on screen.
- Add a push promo. It is offered at a moment where push is clearly useful, and only where push is supported and off on this device. Tapping its action is what asks the browser for permission. Closing the promo never does.
- Move the existing phone install hint onto the shared lifecycle. Today it shows once per device. After this change it follows the snooze and retire rules instead.
- On an iPhone or iPad, where push needs the app to be installed first, the push promo shows the install offer instead. Dismissing it counts against the install promo, so install is never offered twice under two names.

Assumptions to confirm in design and specs:
- The push promo triggers are **setting a reminder** and **sharing a card or inviting someone to a card or board**. Opening the notifications list is not a trigger.
- The install promo keeps its current timing (shortly after a page loads) and stays limited to phone browsers. Computers keep only the account menu's "Install app" row.
- It is still open whether a device that already saw the old install hint starts fresh on the new lifecycle or counts as one dismissal.

Out of scope: account-level promos and feature tips such as repeating cards or Google contacts. The lifecycle is built so these can be added later as new promos.

## Capabilities

### New Capabilities
- `device-promos`: offers of what the current device can do but isn't doing yet (install, push). Covers when each promo is eligible, what triggers it, and the shared snooze, retire and one-at-a-time rules.

### Modified Capabilities
- `installable-app`: the phone install hint changes from shown once per device to following the device-promos lifecycle. It also becomes the offer shown in place of the push promo on an iPhone or iPad.

## Impact

- Client only. No database, API or email changes.
- `src/components/account/install-hint.tsx`: moves onto the shared promo lifecycle. Its `localStorage` key changes or is migrated.
- New promo state and selection on the client, mounted where `InstallHint` is today in `src/app/(app)/layout.tsx`.
- The reminder and share/invite flows get a hook that asks for the push promo after a successful save.
- Reuses `src/lib/push-client.ts` (`pushSupport`, `currentSubscription`, `subscribe`), `src/lib/install.ts` and the `Toast` component.
- New strings in `messages/` for every locale.
