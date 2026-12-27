# Proposal

## Why

People want Papelito on their Android phone as an app: an icon on the home screen and a window without browser chrome. Making the existing web app installable gets there with one codebase and no store review. It is also the first rung toward push notifications, which will come as a separate change.

## What Changes

- Papelito publishes a web app manifest: name "Papelito", start and scope at the site root, standalone display, and theme and background colors taken from the app's palette.
- New app icons at 192 and 512 pixels, and a 512 pixel maskable icon made by padding the existing `icon.svg` artwork into the maskable safe zone, so Android's circle and squircle crops never cut the artwork.
- The browser's toolbar and the installed app's title bar take the page color of the device's light or dark setting. A color mode chosen inside the app is not followed there, which is a known limit.
- Installing uses the browser's own install prompt and menu item. Papelito adds no install button or banner.
- Signing in with Google from the installed app returns the person to the installed app, not to a browser tab.
- Out of scope, for later changes: push notifications, a share target, offline use, a Play Store listing, and phone layout or touch-drag improvements.

## Capabilities

### New Capabilities
- `installable-app`: Papelito can be installed to a device's home screen and runs there as a standalone app with its own name, icons and colors, keeping sign-in and navigation inside that app.

### Modified Capabilities
<!-- None: color mode (appearance) and Google sign-in (user-auth) keep their requirements; how they behave in the installed app is owned by installable-app. -->

## Impact

- New `src/app/manifest.ts` (Next.js metadata file convention) and a `viewport` export with `themeColor` per color scheme in `src/app/layout.tsx`.
- New icon PNGs in `public/`, generated from `src/app/icon.svg`. The existing `apple-icon.png` stays as it is.
- Sign-in redirect through `src/app/auth/callback` must stay inside the manifest's scope. No change is expected, but it must be verified on a real Android device.
- No new dependencies, no database changes and no service worker.
