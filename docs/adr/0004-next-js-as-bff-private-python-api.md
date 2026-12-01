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
- Every route has `page.tsx` (Server Component: session and initial data) and `PageClient.tsx`
  (`"use client"`).
- The API is not exposed to the internet in this phase.
- When mobile arrives, the API gets a public entry point with an opaque token kept in `expo-secure-store`
  (ADR 0005).

## Alternatives

- **Browser calls the API directly with a token:** one hop less, but the token lives in JavaScript, CORS is needed
  and the API is public from day one.

## Consequences

- One extra hop per request.
- The API attack surface stays private until mobile.
