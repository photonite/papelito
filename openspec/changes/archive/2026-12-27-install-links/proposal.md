# Proposal

## Why

The install page only helps people who find it. Signed-out visitors never see the account menu or the phone hint, so the landing page and the footer should point to it too.

## What Changes

- The sign-in page links to the install page, below the sign-in button.
- The footer links to the install page, next to the privacy link.
- Neither link is shown inside the installed app.

## Capabilities

### New Capabilities
<!-- None. -->

### Modified Capabilities
- `public-pages`: "Landing content" and "Footer" add the install page link.

## Impact

- `src/app/login/page.tsx` and `src/components/ui/footer.tsx`, reusing the existing `install` messages. No new text needs translating.
