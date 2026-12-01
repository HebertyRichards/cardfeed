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
| Curriculum | Ordered cards per language and CEFR level, with catalog audio; `en-US` A1 and A2 seeded | BR-001, BR-007 |
| Daily feed | Up to 5 new cards per local day as posts, with collapsible translation and audio | BR-002 |
| Reviews | Due cards as full-screen stories; the server computes the next `due_at` | BR-003 |
| Level exam | Unlocks after the level is done; drawn questions, deadline, one submission, server grading, promotion on pass, 12h wait on fail | BR-004 to BR-006 |
| AI tutor | Comment and chat on a card; text reply always, voice reply within quota; app keeps working when AI is down | BR-008, ADR 0003 |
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

The step-by-step roadmap, with the owner of each step, is in the [README](../README.md#roadmap).
