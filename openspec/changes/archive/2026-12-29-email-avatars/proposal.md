## Why

Comment and mention emails still show each comment's author as a dark circle with their first letter. The app shows people as their Google photo or their origami animal everywhere else, and the avatars spec says no account is shown as initials.

## What Changes

- Comment and mention emails show each comment's author with their Google photo when they have one, otherwise with their origami animal.
- The animal is drawn as a PNG and attached to the email, because Gmail and Outlook don't show SVG. The Google photo is loaded from Google's profile image host, the one picture an email loads from a server.
- `private.email_details` returns each comment author's stored picture (`avatar_url`).
- The todo-sharing and activity specs stop mentioning initials.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `email-design`: a new requirement for comment authors' pictures.
- `todo-sharing`: "Profile photos" falls back to the origami animal, not initials.
- `activity`: "Activity event icons and names" talks about a person's picture, not "image or initials".

## Impact

- New migration that redefines `private.email_details`.
- `src/lib/notifications/email.ts` and `src/lib/email/layout.ts`.
- `sharp` becomes a direct dependency (it is already installed through Next).
