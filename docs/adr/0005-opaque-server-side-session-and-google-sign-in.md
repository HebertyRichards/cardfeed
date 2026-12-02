---
status: accepted
date: 2026-11-30
---

# ADR 0005: Opaque server-side session and Google sign-in on the server

## Context

Users sign in with a password or with Google. Sessions must be revocable at once (logout, password change,
chargeback), and the same session model must work on mobile later.

## Decision

- **Session:** a random 32-byte id. Redis keeps `session:{sha256(id)}` -> user id with a 30-day TTL; the raw id
  is never stored. Email verification tokens use the same pattern (`verify:{sha256}`, 24 h, read once).
- **Web:** the id goes in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie managed by Next.js.
- **Mobile:** the same id, kept in `expo-secure-store`.
- **Password:** Argon2id.
- **Google sign-in:** OAuth with the code exchanged on the server; the account is linked by Google `sub`, never
  by email alone.
- **Revocation:** logout deletes the key. Password change and chargeback will add a per-user index of keys
  when those features are built.

## Rejected alternatives

- **JWT.** No lookup per request. But no real revocation without a denylist, and sessions must be revocable at
  once.
- **Sessions table in PostgreSQL.** Survives a Redis loss. But it adds a table, a cleanup job for expired rows and
  a DB query per request.
- **Hosted auth provider.** Less code. But a cost per user, and user data outside our DB.

## Consequences

- One Redis lookup per request; Redis down means nobody is signed in (fail closed, 503).
- Redis must persist to disk (AOF on in `compose.yaml`); losing Redis data signs everyone out.
- Revocation is immediate.
