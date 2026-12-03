# Backlog

Unscheduled engineering work. Nothing here is planned: an item becomes work only when it is moved into a release
step of [PRD.md](PRD.md). Each item states what is wrong today and the direction to fix it; the fix itself is
decided when it is picked up. Items marked **ADR** need a decision record first, per
[adr/README.md](adr/README.md).

## Known gaps

Decided on 2026-12-02 to wait: the API tests run on SQLite and fakeredis, so row locks and time zones in stored
dates are only exercised by the CI migrations (PostgreSQL enums are checked by `apps/api/tests/test_postgres.py`
against the migrated CI database); the daily billing job has never run against real
PostgreSQL, Redis and email; the Docker images are never built in CI (RF-28); e2e mocks the API (RF-26); and the
review findings below.

## Review findings

Findings from an architecture review of the code on 2026-12-01.

### Web BFF and API contract

- **RF-01 — No central tRPC error formatter.** `server/trpc/init.ts` has no `errorFormatter`, so an unexpected
  error thrown outside the `FASTAPI_TO_TRPC` mapping can reach the client with its raw message. Direction: one
  formatter that, in production, turns any `INTERNAL_SERVER_ERROR` into a fixed message and only exposes the
  public app code.
- **RF-02 — Error codes kept by hand in three places.** Python `error_codes.py`, `schema/errors.ts` and
  `FASTAPI_TO_TRPC` drift apart; `CONFLICT`, `METHOD_NOT_ALLOWED` and `TIME_ZONE_CHANGE_LOCKED` already fall back
  to `UNKNOWN_ERROR`, so the screen loses their meaning. The response Zod schemas are also hand-written copies of
  the API DTOs. Direction: generate codes and response types from the API's OpenAPI schema, or add a test that
  fails when the lists differ.
- **RF-03 — No typed environment.** `process.env` is read lazily, so a missing `API_URL` or `SITE_URL` shows up
  only on the first request (`missing_config`, `missing_site_url`). Direction: a validated env module that fails
  at startup.
- **RF-04 — Single batch link for everything.** `server/trpc/client.tsx` uses only `httpBatchLink`, so query
  responses don't stream. Direction: split by operation type, streaming for queries and the non-streaming link
  for mutations (a streaming response resolves before `Set-Cookie` is written, which would break login and
  logout).
- **RF-05 — Server data is seeded, not prefetched.** Pages await a `createCaller` call and `setQueryData` the
  result, which blocks the page until the API answers, even though the query client already dehydrates pending
  queries. Direction: start the prefetch without awaiting it and let the pending query stream to the client.
- **RF-06 — Default React Query retries.** Only `staleTime` (30s) is set; failed queries retry 3 times, which
  multiplies load on the API when it is already down. Direction: explicit `retry`, `gcTime` and
  `refetchOnWindowFocus` defaults, with per-query overrides (the SRS queue needs a short stale time).
- **RF-07 — No retry with backoff on the API client.** `lib/api.ts` has a timeout but no retry, while CLAUDE.md
  asks every external call for at most 2 retries with backoff. Direction: retry idempotent GETs only, on network
  and timeout errors, never on 4xx.

### Observability

- **RF-08 — No request id across BFF and API.** The API puts `request_id` in the error envelope, but the BFF
  neither forwards an id to the API nor logs the one it gets back, so a user error can't be traced to an API log
  line. Direction: generate or pass an `X-Request-ID` per request and log it on both sides.
- **RF-09 — No structured logs or tRPC error hook in the BFF.** The only signal is Sentry. Direction: JSON logs
  with a severity field, an `onError` on the tRPC handler, and the same PII scrubbing rules Sentry uses.
- **RF-10 — No health probes for the web app.** Neither Dockerfile has a `HEALTHCHECK` and the BFF has no
  liveness or readiness route. Direction: a liveness route that never calls out and a readiness route that
  checks the API with a short timeout.

### Security

- **RF-11 — CSP allows inline styles.** `lib/csp.ts` sets `style-src 'self' 'unsafe-inline'`. Direction: move
  to nonce'd styles, or record in an ADR why inline styles stay.
- **RF-12 — CSP has a single exit only by luck.** `proxy.ts` is small today; once it gains branches (locale,
  redirects, auth), any `return` that skips the CSP ships a page without one. Direction: one helper that every
  response leaves through, and a test that asserts the header on each branch.
- **RF-13 — Missing headers.** No `Permissions-Policy` and no `Cross-Origin-Opener-Policy` in `next.config.ts`.
- **RF-14 — No rate limit in the BFF.** Login and sign-up rely only on the API limits keyed by `X-Client-IP`.
  Direction: decide whether the BFF needs its own limit or whether the API limit is enough, and record it.
- **RF-15 — CSRF relies on `Origin` plus `SameSite=Lax` only.** Acceptable today. Direction: also reject
  `Sec-Fetch-Site: cross-site` and require a custom header on tRPC calls, so a plain form post can never reach a
  procedure.
- **RF-16 — ADR: nonce CSP vs static shells.** A nonce CSP with `'strict-dynamic'` and Partial Prerendering /
  Cache Components can't be combined: a prerendered shell has no nonce, so the page paints and never hydrates.
  Record that PPR stays off while the nonce CSP is in place, before anyone turns it on.

### Performance

- **RF-17 — Nothing is cached.** Every fetch is `no-store` and every page `force-dynamic`, including official
  deck and catalog reads that change only on publish. Direction: cache those reads with tag-based invalidation
  on publish; private data stays uncached.
- **RF-18 — No code splitting.** There are no `dynamic()` imports; the exam runner and dialogs load with the
  page. Direction: lazy-load heavy, below-the-fold or on-demand components and non-critical providers.
- **RF-19 — Three web fonts on every page.** Direction: check which pages need the serif and mono families and
  load them only there, with fallback metrics adjusted.
- **RF-20 — No bundle budget.** Direction: measure first-load JS per route in CI and fail when it grows past a
  set limit; a report that never fails protects nothing.
- **RF-21 — ADR: React Compiler.** Not enabled. If it is turned on, test reads of objects that change in place
  (`form.watch` from react-hook-form, store getters called during render) first; the compiler memoizes them and
  the UI stops updating.

### Design system and accessibility

- **RF-22 — Dark mode follows the OS only.** The `.dark` variant exists but there is no toggle or stored
  preference.
- **RF-23 — No automated accessibility checks.** No Storybook a11y addon and no axe run in Playwright; stories
  render in pt-BR only. Direction: run stories as tests with the a11y addon and add a locale switch to the
  Storybook toolbar.
- **RF-24 — The default Tailwind palette is still available.** Direction: reset the default colors in the theme
  so only the semantic tokens can be used.

### Quality and process

- **RF-25 — No architectural lint rules.** ESLint doesn't enforce the layout (server code imported by client
  components, `components/ui` importing `features`). Direction: import-boundary rules per zone, with a count per
  file that may only go down.
- **RF-26 — Tests stop at the router.** Vitest runs in node only (no component tests), and e2e mocks tRPC in the
  browser against `next dev`. Nothing exercises the real tRPC handler (batching, error mapping) against recorded
  API answers. Direction: an in-memory test harness that runs the real handler with API fixtures and blocks real
  network, and e2e against a production build.
- **RF-27 — No commit hooks or dependency bot.** Direction: pre-commit lint on staged files, pre-push typecheck,
  conventional commits, and Renovate or Dependabot.
- **RF-28 — CI gaps.** No Docker build and no CodeQL. Direction: add them to `ci.yml`. (`cancel-in-progress` stays
  off on purpose: `ci.yml` notes that a commit whose run was cancelled has no result.)

## Done

- **RF-29 — Docs discipline.** Resolved by the docs restructure: ADRs list their rejected alternatives, the PRD's
  "Out of scope" section records ideas refused on purpose, and CONTEXT.md is a glossary with terms to avoid.
