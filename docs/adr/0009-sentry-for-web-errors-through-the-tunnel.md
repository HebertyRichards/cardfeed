---
status: proposed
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

## Alternatives

- **Railway logs only:** zero extra dependency or vendor, but no client-side error capture, no source-mapped browser
  stack traces, and no issue grouping or regression alerts.
- **Self-hosted GlitchTip:** open source and Sentry-SDK compatible with full data control, but adds another service,
  PostgreSQL/worker footprint, upgrades, and maintenance on Railway, contradicting ADR 0006's goal of minimal ops.
- **Better Stack:** strong log and uptime tooling with error tracking, but less mature Next.js App Router and source
  map integration than Sentry and another vendor to wire for client traces.
- **PostHog:** combines product analytics with error tracking, but heavier client SDK, broader data-collection
  surface than needed for MVP, and weaker error-triage workflow than Sentry.

## Consequences

- Browser error traffic adds small same-origin POST requests to `apps/web` on Railway; acceptable at MVP scale and
  kept bounded by `tracesSampleRate: 0.1` and no replay.
- `proxy.ts` and the CSP stay untouched (`connect-src 'self'`).
- Free Developer plan quotas are capped; when the app outgrows them, upgrade or revisit the provider.
- Scrubbing removes query strings, request bodies, headers, cookies, and console breadcrumbs, trading some debugging
  context for strict privacy by default.
