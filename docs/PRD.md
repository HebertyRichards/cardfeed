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
| AI tutor | Comment and chat on a card; text reply always, voice reply within quota; app keeps working when AI is down | BR-008, ADR 0003 |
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
- Hosting on Railway with managed PostgreSQL and Redis (ADR 0006).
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
| 1.11 | Admin content screen: languages, bands, import, fill, flagged queue (edit, publish, drop), bulk publish | ADR 0010 | todo |
| 2.1 | S3 storage choice, `audio_asset_id`, catalog audio generation | BR-007 | todo |
| 2.2 | `quota`: Lua script, local-midnight reset, weekly Free, promo credits | BR-008, ADR 0007 | todo |
| 2.3 | `ai_audio`: prompt guard, TTS/STT per provider, circuit breaker | ADR 0003 | todo |
| 2.4 | `feed`: comments and AI chat (routes); Claude reviews security | BR-008 | todo |
| 2.5 | Quota badge, comment drawer, AI-down states | — | todo |
| 2.6 | Personal words: save a word, AI translation after the prompt guard, private SRS card, per-plan limit | ADR 0008 | todo |
| 3.1 | `billing`: plan tier, subscription status, transitions, entitlements | BR-012, BR-015 | todo |
| 3.2 | Pause: 15-day lock (409), 6-month auto-resume, `due_at` shift, emails | BR-010 | todo |
| 3.3 | Pause modal and paused-account banner | BR-010 | todo |
| 3.4 | Admin API: user search with plan, status and level per language; plan courtesy with reason and expiry; AI chat usage and cost per user and plan (never the conversation text); admin action log; changelog entries | BR-008, BR-012 | todo |
| 3.5 | Admin console screens and the in-app "what's new" from the changelog | — | todo |
| 4.1 | Rename Curriculum to official deck in code: module, schemas, routes, web and i18n; table names stay | ADR 0011 | todo |
| 4.2 | `decks`: private and public user decks, deck cards in the daily 5 through the `srs` `source` column, never in the exam | BR-002, BR-016, ADR 0011 | todo |
| 4.3 | `moderation`: external provider behind an interface, categories, fail closed, appeal to the admin queue | BR-018, ADR 0013 | todo |
| 4.4 | Deck card AI review: declared register and variety, verdict and suggestion, advisory on private, flags on public | BR-017, ADR 0012 | todo |
| 4.5 | Retrieval for the public review: `pgvector`, embeddings per provider, official cards plus approved public cards plus the reference set; duplicate hint and deck search | ADR 0012 | todo |
| 4.6 | Screens: deck editor with register, review warnings, publish flow with blocked and pending states, public deck search | BR-016 to BR-018 | todo |
| 4.7 | Admin queue for flagged public deck cards and moderation appeals | BR-017, BR-018 | todo |

Before opening to other people: payment gateway and BR-011, legal review of the terms, cost per user vs plan
price, midnight spike plan, load test (100 to 500 users), mobile app with a public API entry point (ADR 0004, ADR 0005).
