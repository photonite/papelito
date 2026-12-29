## 1. Data

- [x] 1.1 Migration: `private.email_details` adds each comment author's `avatar_url` as `avatar`, for commented and mentioned emails
- [x] 1.2 DB test: the comment objects carry the author's picture

## 2. Email

- [x] 2.1 Add `sharp` as a direct dependency
- [x] 2.2 `email.ts` passes each comment's `avatar` through
- [x] 2.3 `layout.ts` draws the Google photo or the attached animal PNG instead of initials, one attachment per animal
- [x] 2.4 Tests for both pictures, the deduplicated attachment and a foreign picture address

## 3. Check

- [x] 3.1 Unit tests, DB tests, lint and build pass
