# Design

## Context

See proposal.md (Why) and specs/installable-app/spec.md for the requirements.

The current state:
- `src/app/layout.tsx` exports `metadata` but no `viewport`, so no `theme-color` is set.
- The app's icons are `src/app/icon.svg` (the note mark, `viewBox="4 3 56 56"`, with a transparent background) and a 180 px `src/app/apple-icon.png`.
- The page colors live in `src/app/styles/theme.css`: `--page` is `#ece6d8` in light and `#1c1b19` in dark. An inline script applies the in-app color mode from localStorage before first paint.
- Google sign-in sets `redirectTo` to `${window.location.origin}/auth/callback`. The callback then redirects to `safeReturnPath(...)` on the same origin. The whole flow stays on one origin.
- `src/proxy.ts` refreshes the session on every route except static assets. It only redirects `/login` and todo paths.
- There are no SVG rasterizers on the machine (`rsvg-convert`, ImageMagick). Playwright's Chromium is installed as a dev dependency.

## Goals / Non-Goals

**Goals:**
- Meet Chrome's install criteria with the least new surface: a manifest and icons, with no service worker.

**Non-Goals:**
- No service worker of any kind. Chrome no longer requires one to install, and the first one arrives with push.
- No change to the sign-in code, unless testing on a device shows it is needed.

## Decisions

### 1. Manifest via `src/app/manifest.ts`
Use the Next.js metadata file convention. Next serves it at `/manifest.webmanifest` and adds the `<link rel="manifest">` itself. The fields:
- `name` and `short_name` from `APP_NAME`, with `description` taken from the layout's `metadata`.
- `id: "/"`, `start_url: "/"`, `scope: "/"`.
- `display: "standalone"`.
- `background_color` and `theme_color` set to `#ece6d8`.

Alternatives considered:
- A static `manifest.json`, which can't import `APP_NAME`, so the name would drift.
- A per-locale manifest, which isn't needed because "Papelito" is the same in en, es and ar.

`id` is set explicitly so a later change to `start_url` doesn't create a second installed app.

### 2. Theme color via a `viewport` export
In `layout.tsx`, export `viewport` with `themeColor` as two media entries: `#ece6d8` for `(prefers-color-scheme: light)` and `#1c1b19` for `(prefers-color-scheme: dark)`. Next renders these as `<meta name="theme-color" media=...>`.

Alternative considered: have the localStorage script rewrite the meta tag so the bar follows the in-app mode. It was rejected for now. The spec accepts the limit, and the script would need to keep the bar in sync whenever the mode toggles. It can come later as a small add-on if the mismatch is bothersome.

The values repeat `--page` from `theme.css`. Each one gets a one-line comment pointing back to that file.

### 3. Icons: render `icon.svg` once with Playwright and commit the PNGs
Add `scripts/app-icons.mjs`, next to the existing `import-art.mjs`. It loads the SVG into Chromium through Playwright and writes three files to `public/icons/`:
- **`icon-192.png` and `icon-512.png`** (`purpose: "any"`): the mark as it is, with a transparent background, the same as the site icon.
- **`icon-maskable-512.png`** (`purpose: "maskable"`): a full-bleed `#ece6d8` square, with the mark scaled to fit inside the central 80% safe-zone circle (a diameter of 409.6 px at 512). The script centers the mark using its bounding box.

The PNGs are committed and the script is run by hand whenever the mark changes, the same way `apple-icon.png` is handled today.

Alternatives considered:
- `sharp` or a favicon service, which would add a dependency for three files.
- `ImageResponse` icon routes, which render at request time. That is more moving parts than static files, and the result looks the same.

### 4. Sign-in in standalone mode: verify, don't change
On Android, an installed app sends navigation outside its scope (accounts.google.com, Supabase) to a Custom Tab. When the redirect returns to an in-scope URL (`/auth/callback`), Chrome brings it back into the app window. Because the whole flow stays on one origin and `scope` is `/`, the current code should already meet the "Sign-in stays in the app" requirement. A task covers checking this on a real phone. A code change happens only if that check fails.

### 5. Leave `proxy.ts` as it is
The proxy matcher also matches `/manifest.webmanifest`, so the proxy refreshes the session on that request. That's harmless because the proxy never redirects it, and Chrome fetches the manifest rarely. The PNGs are already excluded by the matcher's extension rule.

## Risks / Trade-offs

- **The in-app Dark mode on a light device shows a light status bar.** The spec accepts this. A follow-up could have the theme script update `theme-color`.
- **The OAuth return lands in a browser tab on some Android or browser combinations**, such as Samsung Internet or other non-Chrome browsers. Mitigation: the spec is checked on Chrome. If it fails there, add a `launch_handler` or adjust the redirect in a follow-up.
- **The maskable icon can look cramped or too small** once the safe-zone padding is applied. Mitigation: check it at maskable.app or with the "Maskable icon" preview in Chrome DevTools before committing.
- **The hard-coded colors can drift from `theme.css`.** Mitigation: the comments point to the source, and these colors rarely change.

## Migration Plan

This change only adds things. Deploy it as usual. To roll back, revert the commit. Apps already installed stay on the home screen until the person removes them.
