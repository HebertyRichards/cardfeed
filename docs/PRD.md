# PRD: cardfeed

Status: draft for the personal MVP. Rules referenced as BR-xxx are in [CONTEXT.md](../CONTEXT.md); decisions as
ADR xxxx are in [adr/](adr/).

## Problem

Spaced-repetition apps work but feel like homework: a grey deck, a counter, no reason to open them. Social apps
are opened every day but teach nothing. Learners drop SRS within weeks, and AI tutors that could help cost too
much to offer without limits.

## Product

A language app where studying feels like scrolling a social network:

- the day's new cards show up as **posts in a feed**;
- reviews run as **stories**, one card per screen;
- everyone on the same language and CEFR level (A1, A2, B1, B2, C1, C2) follows the same **official deck**, and a
  **level exam** at 75% moves you up;
- learners build their **own decks**, private or public; an AI review checks each card against the register the
  author declared (formal, informal, slang), and public decks pass a **moderation** check before anyone sees them;
- an **AI tutor** answers comments and chat on each card, with voice, inside a daily or weekly quota.

## Users

- **Now (MVP):** the owner, studying English (`en-US`) through the CEFR levels from A1 to C2, on the web, on a
  phone first.
- **Later:** Portuguese-speaking adults learning a language in short daily sessions, on web and mobile, on a Free
  or VIP plan.

## Goals

1. Study every day in under 10 minutes: 5 new cards plus due reviews (BR-002, BR-003).
2. Move up a CEFR level only by proving it: server-graded exam, 75% to pass, 12h cooldown (BR-004 to BR-006).
3. Keep AI cost per user predictable: catalog audio generated once (BR-007), dynamic audio behind a quota that
   resets at local midnight (BR-008, ADR 0007).
4. Be ready to charge later without rewriting the domain: plans, pause and plan changes already modeled (BR-010,
   BR-012, BR-015).
5. Let learners add their own content without lowering quality or safety: user deck cards share the daily 5,
   the AI review respects informal language instead of "correcting" it, and nothing offensive goes public
   (BR-016 to BR-018).

## Non-goals (MVP)

- Payments, invoices, the 7-day withdrawal flow (BR-011 is modeled, not built).
- Learners editing the official deck; it stays admin-only (BR-001). Learners write their own decks instead.
- Followers, likes, community posts or public profiles; the "social" part is the format, not a network. Planned
  for a later PRD revision; the moderation in BR-018 is built so posts can reuse it.
- An MCP server or tools for external AI clients; retrieval (RAG) covers the review need at lower cost (ADR 0012).
- AI-graded open questions in the exam (open question in CONTEXT.md).
- Mobile app (planned with Expo, ADR 0001, ADR 0004).

## Features

| Area | MVP behavior | Rules |
|---|---|---|
| Account | Email and password (Argon2id) or Google sign-in; email verification; IANA time zone with a 30-day change lock | BR-009, BR-013, BR-014, ADR 0005 |
| Official deck | Ordered cards per language and CEFR level (A1 to C2), each word inside a translated sentence with a usage note when it has a trap; AI-drafted, checked, admin-published; catalog audio | BR-001, BR-007, ADR 0008, ADR 0010 |
| User decks | Private decks (owner only) and public decks (everyone, after review and moderation); their cards share the 5 new per day and never enter the exam | BR-002, BR-016, ADR 0011 |
| Deck card review | Author declares register and variety; AI returns a verdict, the detected register and a suggestion, grounded by retrieval; advisory on private decks, flags on public ones | BR-017, ADR 0012 |
| Moderation | External moderation model before anything goes public; insults, harassment, hate and threats are always blocked; fails closed | BR-018, ADR 0013 |
| Daily feed | Up to 5 new cards per local day as posts (official and user decks), with collapsible translation and audio | BR-002 |
| Reviews | Due cards as full-screen stories; the server computes the next `due_at` | BR-003 |
| Level exam | Unlocks after the level is done; drawn questions, deadline, one submission, server grading, promotion on pass, 12h wait on fail | BR-004 to BR-006 |
| AI tutor | A comment on a card opens a private thread with the tutor; text replies within a daily limit, voice reply within quota; app keeps working when AI is down | BR-008, BR-019, ADR 0003 |
| Plans and pause | Free (10 audios/week) and VIP (10/day); VIP pause with 15-day minimum and 6-month auto-resume, account frozen while paused | BR-008, BR-010, BR-012, BR-015 |

## Success metrics (personal MVP)

- The owner studies on at least 25 of 30 days in the first month.
- Average daily session under 10 minutes.
- Moves up CEFR levels only through the exam (A1 → A2 first), never by skipping.
- AI cost stays inside the quota: zero dynamic audio generated beyond the plan limit.

## Constraints

- Every limit, score and date is decided on the server; the frontend only displays (security rules in
  CLAUDE.md and GEMINI.md).
- AI provider is Groq, Google Gemini or local Ollama, chosen per deployment; Ollama mode has no voice (ADR 0003).
- Hosting on Railway with managed PostgreSQL and Redis (ADR 0006). The first phase runs only on the owner's
  machine with `compose.yaml`; Railway comes before opening to other people.
- Data protection: account data export and deletion must stay available even when the account is paused
  (BR-010).
- Moderation runs on an external provider behind an interface; only the content text is sent, never account data
  (ADR 0013).
- Retrieval uses `pgvector` in the same PostgreSQL; the managed Railway PostgreSQL must support the extension
  (ADR 0006, ADR 0012).

## Risks

- **AI cost at scale:** quota and catalog audio cap it; cost per user vs plan price is checked before launch.
- **Midnight spike:** every quota resets at local midnight; spread across time zones, measured in the load test.
- **Fake accounts for extra quota:** canonical email, verified email and sign-up rate limits (BR-013, BR-014).
- **Legal:** terms and pause rules need a legal review before selling (BR-011).
- **AI review on informal language:** models pull slang and spoken forms toward the standard and flag correct
  cards; the declared register, retrieval and a reference set measure and reduce it (ADR 0012).
- **Moderation mistakes:** a false positive blocks valid study content (a slang deck), a false negative shows an
  insult; categories instead of a word list, an appeal queue and fail-closed publishing (ADR 0013).
- **Prompt injection in decks:** deck text goes to the AI only as `role: "user"` after the prompt guard, and
  the AI output never grants anything.

## Release plan

Steps in order. A step is set to `done` when it is finished.

| # | Step | Rules | Status |
|---|---|---|---|
| 0.1 | Docs: README, PRD, CONTEXT, CLAUDE, GEMINI, ADRs | — | done |
| 0.2 | Dev infra: `compose.yaml` (PostgreSQL, Redis, optional Ollama) | ADR 0006 | done |
| 0.3 | API skeleton: health, error envelope, settings, AI chat client, Dockerfile | ADR 0002, ADR 0003 | done |
| 0.4 | Web skeleton: Next.js, strict TS, security headers, `page.tsx` + `<Route>PageClient.tsx` | ADR 0004 | done |
| 1.0 | Visual identity, tokens and `components/ui/` primitives | — | done |
| 1.1 | `auth`: sign-up, password login, Google login, opaque session, email verification, rate limit | BR-009, BR-013, BR-014, ADR 0005 | done |
| 1.2 | Session BFF in web: `HttpOnly` cookie, CSRF, per-request `QueryClient` | ADR 0004 | done |
| 1.3 | `curriculum`: tables, `en-US` A1 and A2 seed, cached reads, admin-only writes | BR-001 | done |
| 1.4 | `srs`: per-card state, 5 new per day, review queue | BR-002, BR-003 | done |
| 1.5 | Screens: daily feed, story review, global audio player | BR-002, BR-003 | done |
| 1.6 | `exams`: attempt snapshot, server grading, 75%, 12h cooldown, promotion | BR-004 to BR-006 | done |
| 1.7 | Exam screen and result | BR-005 | done |
| 1.8 | `curriculum` pipeline: languages as data, translation per native language, AI draft + admin publish, drop the hand-written seed | BR-001, ADR 0008 | done |
| 1.9 | `curriculum` quality: sentence translation, usage note, cheaper draft model, AI review pass, flags, bulk publish, drop, learner report | BR-001, ADR 0010 | done |
| 1.10 | Screens: word inside its sentence with tap-to-translate, usage note, report button | BR-001 | done |
| 1.11 | Admin content screen: languages, bands, import, fill, flagged queue (edit, publish, drop), bulk publish | ADR 0010 | done |
| 1.12 | `auth`: email through Resend, password reset, password and email change, sign out other sessions | BR-020 | done |
| 1.13 | Screens: forgot and reset password, account page (change password and email), confirm new email | BR-020 | done |
| 2.1 | Railway bucket, `audio_assets`, `audio_asset_id` on cards, presigned playback route | BR-007, ADR 0014 | done |
| 2.2 | `quota`: Lua script, local-midnight reset, weekly Free, promo credits | BR-008, ADR 0007 | done |
| 2.3 | `ai_audio`: TTS through Amazon Polly (STT later), catalog audio generation, circuit breaker (prompt guard done in 2.4) | ADR 0015, BR-007 | done |
| 2.4 | `feed`: private tutor thread per card (text), prompt guard, daily limit per plan, usage route | BR-013, BR-019 | done |
| 2.5 | Quota badge, comment drawer, AI-down states | — | done |
| 2.6 | Personal words: save a word, AI translation after the prompt guard, private SRS card, per-plan limit | ADR 0008, BR-019 | done |
| 2.7 | Screens: personal words (add, list, delete) and the personal tag on cards | ADR 0008 | done |
| 3.1 | `billing`: plan tier, subscription status, transitions, entitlements | BR-012, BR-015 | done |
| 3.2 | Pause: 15-day lock (409), 6-month auto-resume, `due_at` shift, emails | BR-010 | done |
| 3.3 | Pause modal and paused-account banner | BR-010 | done |
| 3.4 | Admin API: user search with plan, status and level per language; plan courtesy with reason and expiry; AI chat usage and cost per user and plan (never the conversation text); admin action log; changelog entries | BR-012, BR-021 | done |
| 3.5 | Admin console screens and the in-app "what's new" from the changelog | BR-021 | done |
| 4.1 | Rename Curriculum to official deck in code: module, schemas, routes, web and i18n; table names stay | ADR 0011 | todo |
| 4.2 | `decks`: private and public user decks, deck cards in the daily 5 through the `srs` `source` column, never in the exam | BR-002, BR-016, ADR 0011 | todo |
| 4.3 | `moderation`: external provider behind an interface, categories, fail closed, appeal to the admin queue | BR-018, ADR 0013 | todo |
| 4.4 | Deck card AI review: declared register and variety, verdict and suggestion, advisory on private, flags on public | BR-017, ADR 0012 | todo |
| 4.5 | Retrieval for the public review: `pgvector`, embeddings per provider, official cards plus approved public cards plus the reference set; duplicate hint and deck search | ADR 0012 | todo |
| 4.6 | Screens: deck editor with register, review warnings, publish flow with blocked and pending states, public deck search | BR-016 to BR-018 | todo |
| 4.7 | Admin queue for flagged public deck cards and moderation appeals | BR-017, BR-018 | todo |

Before opening to other people: payment gateway and BR-011, legal review of the terms, cost per user vs plan
price, midnight spike plan, load test (100 to 500 users), mobile app with a public API entry point (ADR 0004, ADR 0005).

Not now (known gaps, decided on 2026-12-02 to wait): the API tests run on SQLite and fakeredis, so row locks,
PostgreSQL enums and time zones in stored dates are only exercised by the CI migrations; the daily billing job
has never run against real PostgreSQL, Redis and email; the Docker images are never built in CI (RF-28); e2e
mocks the API (RF-26); and the review findings below.

## Review findings

Findings from an architecture review of the current code (2026-12-01). Nothing here is scheduled: a finding
becomes work only when it is moved into a release step above. Each one states what is wrong today and the
direction to fix it; the fix itself is decided when it is picked up. Items marked **ADR** need a decision record
first.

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
- **RF-28 — CI gaps.** No `cancel-in-progress`, no Docker build, no CodeQL. Direction: add them to `ci.yml`.
- **RF-29 — Docs discipline.** Direction: ADRs list the rejected alternative; an `out-of-scope` note records
  ideas refused on purpose so they aren't proposed again; a glossary lists terms to avoid.
