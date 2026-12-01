---
status: accepted
date: 2026-11-30
---

# ADR 0005: Opaque server-side session and Google sign-in on the server

## Context

Users sign in with a password or with Google. Sessions must be revocable at once (logout, password change,
chargeback), and the same session model must work on mobile later.

## Decision

- **Session:** a random 32-byte id; the DB stores only its hash.
- **Web:** the id goes in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie managed by Next.js.
- **Mobile:** the same id, kept in `expo-secure-store`.
- **Password:** Argon2id.
- **Google sign-in:** OAuth with the code exchanged on the server; the account is linked by Google `sub`, never
  by email alone.
- **Revocation:** logout, password change or chargeback delete the sessions in the DB and Redis.

## Alternatives

- **JWT:** no lookup per request, but no real revocation without a denylist.
- **Hosted auth provider:** less code, but cost per user and user data outside our DB.

## Consequences

- One session lookup per request, cached in Redis.
- Revocation is immediate.
