---
status: accepted
date: 2026-12-01
---

# ADR 0009: Sentry for web errors through the tunnel

## Context

`apps/web` runs on Railway (ADR 0006) as the BFF (ADR 0004) with a strict nonce CSP whose `connect-src` is `'self'`.
Browser runtime errors and unhandled Next.js server errors need stack traces and grouping without opening the CSP to
third-party ingest hosts or leaking user data.

## Decision

- **Vendor and plan:** Sentry on the free Developer plan with pay-as-you-go disabled, so traffic spikes drop events
  instead of incurring surprise bills.
- **Data residency:** choose the **EU** region when creating the organization (Sentry does not allow changing the
  region afterward).
- **Browser tunnel:** send browser events through Sentry's Next.js tunnel (`serveTunnelIntegration` on the Node.js
  server, `tunnel: true` in the client) so `connect-src 'self'` stays unchanged and ad blockers do not drop reports.
- **No personal data:** disable SDK PII collection (`userInfo`, `cookies`, `httpHeaders`, `httpBodies`,
  `urlQueryParams`), drop console breadcrumbs, and scrub remaining events, transactions, spans, and breadcrumbs in a
  shared `scrubEvent` function before anything leaves the app (no `user`, no request bodies, no query strings or
  hashes such as `?next=`).
- **Low overhead:** `tracesSampleRate: 0.1`, production-only (`NODE_ENV === "production"`), and **no Session Replay**
  (avoids extra bundle size, quota burn, and recording screen content).
- **Source maps:** uploaded only when `SENTRY_AUTH_TOKEN` is present in the Railway build; builds without Sentry
  environment variables succeed locally and in CI.
- **Scope:** this ADR covers `apps/web` only. The FastAPI backend (`apps/api`) can join the same Sentry organization
  later as a separate project.

## Rejected alternatives

- **Railway logs only.** Zero extra dependency or vendor. But no client-side error capture, no source-mapped
  browser stack traces, and no issue grouping or regression alerts.
- **Self-hosted GlitchTip.** Open source, Sentry-SDK compatible, full data control. But it adds another service, a
  PostgreSQL and worker footprint, upgrades and maintenance on Railway, against ADR 0006's goal of minimal ops.
- **Better Stack.** Strong log and uptime tooling with error tracking. But less mature Next.js App Router and source
  map integration than Sentry, and another vendor to wire for client traces.
- **PostHog.** Product analytics and error tracking in one. But a heavier client SDK, a broader data-collection
  surface than the MVP needs, and a weaker error-triage workflow than Sentry.

## Consequences

- Browser error traffic adds small same-origin POST requests to `apps/web` on Railway; acceptable at MVP scale and
  kept bounded by `tracesSampleRate: 0.1` and no replay.
- `proxy.ts` and the CSP stay untouched (`connect-src 'self'`).
- Free Developer plan quotas are capped; when the app outgrows them, upgrade or revisit the provider.
- Scrubbing removes query strings, request bodies, headers, cookies, and console breadcrumbs, trading some debugging
  context for strict privacy by default.

## Amendment (as built)

Shipped as decided. What the code does, and where it differs (paths under `apps/web/`):

- **Options** live once in `src/lib/sentry.ts` (`sentryOptions`): DSN from `NEXT_PUBLIC_SENTRY_DSN`
  (empty disables Sentry), `enabled` only when `NODE_ENV === "production"`, `tracesSampleRate: 0.1`, and
  `dataCollection` with `userInfo`, `cookies`, `httpHeaders` and `urlQueryParams` off and `httpBodies` empty. No
  replay integration is registered.
- **Tunnel:** `src/instrumentation.ts` adds `serveTunnelIntegration()` on the server;
  `src/instrumentation-client.ts` sets `tunnel: true`. The CSP is built in `src/lib/csp.ts` (called from
  `src/proxy.ts`) and keeps `connect-src 'self'`.
- **Scrubbing** is wider than the Decision lists: `beforeSend` and `beforeSendTransaction` run `scrubEvent`,
  `beforeSendSpan` runs `scrubSpan`, `beforeBreadcrumb` runs `scrubBreadcrumb`. Besides `user`, bodies, query
  strings and hashes, they drop data keys that look like passwords, tokens, secrets, headers, cookies and tRPC
  input (`trpc.input`), keep only method and query-less URL of a request, and strip the query from URL-like
  attributes. Covered by `src/lib/sentry.test.ts`.
- **Server errors:** `onRequestError` is `Sentry.captureRequestError`, and `src/app/global-error.tsx` reports
  render errors. The server SDK starts only when `NEXT_RUNTIME === "nodejs"`; there is no Edge runtime setup, so
  code moved to the Edge runtime would report nothing (no route uses it today).
- **Source maps:** `next.config.ts` wraps the config in `withSentryConfig` with telemetry off; upload and debug id
  injection run only when `SENTRY_AUTH_TOKEN` is set. The `Dockerfile` takes `NEXT_PUBLIC_SENTRY_DSN`,
  `SENTRY_AUTH_TOKEN` and `SENTRY_PROJECT` as build arguments, and the token stays in the build stage, which the
  final image doesn't copy from.
- **Not in code:** the EU region and pay-as-you-go off are account settings; only the `.env.example` comment
  ("EU ingest") records the region.
