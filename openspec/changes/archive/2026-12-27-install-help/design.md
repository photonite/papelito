# Design

## Context

See proposal.md (Why) and the delta specs. The install manifest, icons and theme color already ship from `installable-app`. Three existing pieces are reused here:
- the inline scripts that run before first paint in `src/app/layout.tsx`
- the `useSyncExternalStore` pattern in `theme-switch.tsx`
- the paper `Toast` shell in `src/components/ui/toast.tsx`, whose one action button is labelled "Undo" today

`/install` is outside `(app)`, and `src/proxy.ts` only redirects `/login` and todo paths, so the page is public without any change to the proxy.

## Goals / Non-Goals

**Goals:**
- One shared source of install state, used by the menu row, the hint and the page.

**Non-Goals:**
- Detecting every browser's install support. Anything without `beforeinstallprompt` is sent to the page's written steps.
- Social-preview images for the shared link. Its title and description are enough for now.

## Decisions

### 1. Keep `beforeinstallprompt` with an inline script
Chrome can fire the event before React loads, and a listener added on hydration would miss it. A third inline script in `<head>`, next to the theme and language scripts, calls `preventDefault()`, keeps the event on `window`, clears it on `appinstalled`, and dispatches an `installchange` event either way. `preventDefault()` also stops Chrome's automatic mini-infobar on Android, so it doesn't compete with our hint.

Alternative considered: a listener in a client module. It was rejected because it loses the race on fast loads.

### 2. `src/lib/install.ts`: one small store
- `useInstall()` returns `"installed" | "prompt" | "manual"`, built with `useSyncExternalStore` over the `installchange` event.
  - `installed`: `(display-mode: standalone)` matches, or `navigator.standalone` is set (iOS).
  - `prompt`: the kept event exists.
  - `manual`: anything else.
  - The server snapshot is `null`, meaning not known yet. Every control shows nothing for it, so neither the menu row nor the page's "installed" note flashes in before the browser has been asked.
- `install()` calls `prompt()` on the kept event and clears it, because each event can be used once.

### 3. The menu row
The row uses the same `menuRow` style and glyph-plus-text form as Export and Import. With `prompt`, it is a button that calls `install()` and closes the menu. With `manual`, it is a `Link` to `/install`. With `installed`, there is no row. The new glyph is a phone with a down arrow, `InstallGlyph`, drawn in the same tray style as `ExportGlyph` and placed in `src/components/glyph/`.

### 4. The phone hint is a toast with a labelled action
Add an optional `action` label to `Toast`. When it is given, the existing action slot shows that label instead of "Undo". Its click still calls the callback and closes the toast. That's a small change that keeps the toast shell as the single paper toast.

`InstallHint` is mounted in `src/app/(app)/layout.tsx`, so only signed-in pages show it. It shows when all of these are true:
- the state is not `installed`
- the device is a phone, meaning `(pointer: coarse)` and the narrower screen side is below 600 px
- `localStorage["install-hint"]` is not set

It is written to localStorage as soon as it closes for any reason. With `prompt`, the action is "Install". With `manual`, the text carries a link to `/install`. It waits about 2 seconds after the board loads, so it doesn't arrive together with the board's own toasts.

Alternative considered: user-agent sniffing for "phone". It was rejected because the pointer and screen-size media queries are the platform's own answer and also cover tablets sensibly.

### 5. `/install` page
A server page in the style of `/privacy`: the wordmark link, a paper `article`, and the `Footer`. It has three sections, Android, iPhone and iPad, and Computer, with each step written out. A small client `InstallButton` above them renders the button for `prompt`, an "installed" note for `installed`, and nothing for `manual`. It sets `metadata` with a title and description, so a shared link previews as "Install Papelito".

## Risks / Trade-offs

- **The kept event never fires** on a browser that would allow it: for example, Chrome holds it back after the user has turned the install down. The row and hint then fall back to the install page, which still works.
- **The mini-infobar is suppressed for everyone**, including people who never see our hint because they're on a computer. Accepted: the menu row and the browser's own install icon remain.
- **The hint appears on top of a board toast** if both happen at once. The delay makes this unlikely, and both can be closed.
- **The steps on the install page go stale** as browsers rename menu items. They are kept short and generic, such as "the browser menu" and "Install app or Add to Home Screen".
