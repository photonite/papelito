## Context

`renderLayout` in `src/lib/email/layout.ts` draws comment authors as initials. Pictures in emails are attached inline by `cid`, like the header mark and the illustrations. Profiles store `avatar_url` as a Google photo address or `origami:<n>`, and `/avatars/<n>.svg` draws animal n with coquena-avatars.

## Goals / Non-Goals

**Goals:** each comment author in an email is shown with the same picture as in the app.

**Non-Goals:** pictures for anyone other than comment authors; a fallback when a Google photo fails to load in a mail client.

## Decisions

- **Google photo by address, animal by attachment.** The user chose the photo for people who have one. The photo can only come from `lh3.googleusercontent.com`, which the layout checks again before using it. The animal is coquena's SVG drawn to a 64px PNG with sharp and attached once per animal, whatever the number of comments.
- **sharp as a stream.** A sharp pipeline is a readable stream, and nodemailer takes a stream as an attachment's content, so `renderLayout` stays synchronous and its callers don't change.
- **Authors without a profile** (a deleted account) get an animal picked from their name, as in the app.

## Risks / Trade-offs

- Showing a Google photo lets Google see that the email was opened, from where. Gmail and most webmail clients load images through a proxy; other clients may not. Accepted by the user's choice.
- A Google photo that no longer exists shows as a broken image in some clients. The name stays beside it as text.
