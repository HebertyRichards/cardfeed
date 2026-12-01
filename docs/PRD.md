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
- everyone on the same language and CEFR level follows the **same curriculum**, and a **level exam** at 75% moves
  you up;
- an **AI tutor** answers comments and chat on each card, with voice, inside a daily or weekly quota.

## Users

- **Now (MVP):** the owner, studying English (`en-US`) from A1, on the web, on a phone first.
- **Later:** Portuguese-speaking adults learning a language in short daily sessions, on web and mobile, on a Free
  or VIP plan.

## Goals

1. Study every day in under 10 minutes: 5 new cards plus due reviews (BR-002, BR-003).
2. Move up a CEFR level only by proving it: server-graded exam, 75% to pass, 12h cooldown (BR-004 to BR-006).
3. Keep AI cost per user predictable: catalog audio generated once (BR-007), dynamic audio behind a quota that
   resets at local midnight (BR-008, ADR 0007).
4. Be ready to charge later without rewriting the domain: plans, pause and plan changes already modeled (BR-010,
   BR-012, BR-015).

## Non-goals (MVP)

- Payments, invoices, the 7-day withdrawal flow (BR-011 is modeled, not built).
- User-created decks or cards; the curriculum is admin-only (BR-001).
- Followers, likes or public profiles; the "social" part is the format, not a network.
- AI-graded open questions in the exam (open question in CONTEXT.md).
- Mobile app (planned with Expo, ADR 0001, ADR 0004).

## Features

| Area | MVP behavior | Rules |
|---|---|---|
| Account | Email and password (Argon2id) or Google sign-in; email verification; IANA time zone with a 30-day change lock | BR-009, BR-013, BR-014, ADR 0005 |
| Curriculum | Ordered cards per language and CEFR level, each word inside a translated sentence with a usage note when it has a trap; AI-drafted, checked, admin-published; catalog audio | BR-001, BR-007, ADR 0008, ADR 0010 |
| Daily feed | Up to 5 new cards per local day as posts, with collapsible translation and audio | BR-002 |
| Reviews | Due cards as full-screen stories; the server computes the next `due_at` | BR-003 |
| Level exam | Unlocks after the level is done; drawn questions, deadline, one submission, server grading, promotion on pass, 12h wait on fail | BR-004 to BR-006 |
| AI tutor | A comment on a card opens a private thread with the tutor; text replies within a daily limit, voice reply within quota; app keeps working when AI is down | BR-008, BR-016, ADR 0003 |
| Plans and pause | Free (10 audios/week) and VIP (10/day); VIP pause with 15-day minimum and 6-month auto-resume, account frozen while paused | BR-008, BR-010, BR-012, BR-015 |

## Success metrics (personal MVP)

- The owner studies on at least 25 of 30 days in the first month.
- Average daily session under 10 minutes.
- Passes A1 → A2 through the exam, not by skipping.
- AI cost stays inside the quota: zero dynamic audio generated beyond the plan limit.

## Constraints

- Every limit, score and date is decided on the server; the frontend only displays (security rules in
  CLAUDE.md and GEMINI.md).
- AI provider is Groq, Google Gemini or local Ollama, chosen per deployment; Ollama mode has no voice (ADR 0003).
- Hosting on Railway with managed PostgreSQL and Redis (ADR 0006).
- Data protection: account data export and deletion must stay available even when the account is paused
  (BR-010).

## Risks

- **AI cost at scale:** quota and catalog audio cap it; cost per user vs plan price is checked before launch.
- **Midnight spike:** every quota resets at local midnight; spread across time zones, measured in the load test.
- **Fake accounts for extra quota:** canonical email, verified email and sign-up rate limits (BR-013, BR-014).
- **Legal:** terms and pause rules need a legal review before selling (BR-011).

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
| 1.12 | `auth`: email through Resend, password reset, password and email change, sign out other sessions | BR-017 | done |
| 1.13 | Screens: forgot and reset password, account page (change password and email), confirm new email | BR-017 | todo |
| 2.1 | Railway bucket, `audio_assets`, `audio_asset_id` on cards, presigned playback route | BR-007, ADR 0011 | done |
| 2.2 | `quota`: Lua script, local-midnight reset, weekly Free, promo credits | BR-008, ADR 0007 | todo |
| 2.3 | `ai_audio`: TTS/STT per provider, catalog audio generation, circuit breaker (prompt guard done in 2.4) | ADR 0003, BR-007 | todo |
| 2.4 | `feed`: private tutor thread per card (text), prompt guard, daily limit per plan, usage route | BR-013, BR-016 | done |
| 2.5 | Quota badge, comment drawer, AI-down states | — | todo |
| 2.6 | Personal words: save a word, AI translation after the prompt guard, private SRS card, per-plan limit | ADR 0008, BR-016 | done |
| 2.7 | Screens: personal words (add, list, delete) and the personal tag on cards | ADR 0008 | todo |
| 3.1 | `billing`: plan tier, subscription status, transitions, entitlements | BR-012, BR-015 | todo |
| 3.2 | Pause: 15-day lock (409), 6-month auto-resume, `due_at` shift, emails | BR-010 | todo |
| 3.3 | Pause modal and paused-account banner | BR-010 | todo |
| 3.4 | Admin API: user search with plan, status and level per language; plan courtesy with reason and expiry; AI chat usage and cost per user and plan (never the conversation text); admin action log; changelog entries | BR-008, BR-012 | todo |
| 3.5 | Admin console screens and the in-app "what's new" from the changelog | — | todo |

Before opening to other people: payment gateway and BR-011, legal review of the terms, cost per user vs plan
price, midnight spike plan, load test (100 to 500 users), mobile app with a public API entry point (ADR 0004, ADR 0005).
