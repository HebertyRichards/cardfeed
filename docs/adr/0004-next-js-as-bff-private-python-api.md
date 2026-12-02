---
status: accepted
date: 2026-11-30
---

# ADR 0004: Next.js as BFF, private Python API

## Context

The web app needs a session the browser can't read, and the API holds every business rule. Mobile comes later.

## Decision

- The browser talks only to the Next.js server, which keeps the session in an `HttpOnly` cookie and calls the API
  over Railway's private network.
- Every route has `page.tsx` (Server Component: session and initial data) and a client file named after the
  route (`AdminPageClient.tsx` in `app/admin/`).
- The browser calls tRPC procedures on the Next.js server through TanStack Query. Each procedure calls FastAPI
  server-side and forwards only the headers it needs (`Authorization: Bearer` built from the session cookie,
  `X-Client-IP`). The FastAPI URL never reaches the browser.
- The API is not exposed to the internet in this phase.
- When mobile arrives, the API gets a public entry point with an opaque token kept in `expo-secure-store`
  (ADR 0005).

## Rejected alternatives

- **Browser calls the API directly with a token.** One hop less. But the token lives in JavaScript, CORS is needed
  and the API is public from day one.
- **Route handlers per endpoint instead of tRPC.** No extra library. But every call needs a hand-written handler
  and client types drift from the server.

## Consequences

- One extra hop per request.
- tRPC types end at the Next.js server. Each procedure's Zod output schema validates the FastAPI response and
  keeps only the fields the screen needs, so data stays on the server by default.
- The API attack surface stays private until mobile.
