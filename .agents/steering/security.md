---
inclusion: always
---

# Security checks for every bug fix and feature

Apply the checks that match the change. In the final report, list what you
checked and anything you could not verify.

## Who can see it

- Every route, page and `'use server'` export is callable by anyone. Decide who
  may call it (anonymous, signed in, subscriber, owner, admin) and enforce it on
  the server.
- Put the restriction in the query (`isFree`, `isPublished`, `status`, owner id).
  Apply it to every reader: page, `generateMetadata`, `generateStaticParams`,
  sitemap, API route and server action.
- Return an explicit `select`. Never send `s3Key`, `s3Url`, internal ids of
  other users or fields the screen does not use.
- Never sign or read an S3 key taken from the request. Load the record by id,
  authorize, then use its stored key.

## Requests and input

- State-changing routes use `SecurityMiddleware` with auth, CSRF and a rate
  limit. Check the caller too: it must send `X-CSRF-Token` (`useCSRF`).
- Validate input with Zod (`.strict()`). Escape at output, including HTML sent
  to headless Chromium (keep JavaScript and network off there).
- Webhooks verify the signature. Use only the primary, verified e-mail.
- Read the client IP with `getClientIp`, never from raw headers.
- A new external host goes into the CSP by exact name, never a wildcard.

## Personal data (LGPD)

- New personal data must be covered by export, account deletion and retention.
- Record admin actions and account deletion with `recordAudit` (ids only).

## Secrets and access

- Secrets live in environment variables and a password manager. Never in code,
  logs, docs or Notion.
- New credentials get only the permissions they need. Buckets are private.
- The repository is public: keep exploit details out of commits and PRs.

## Tests

- Each access rule needs a test for the caller who must be refused (anonymous,
  another user, free plan), not only the allowed one.
- A serious flaw already in production gets its own branch from `main`, so it
  does not wait for unreleased work.
