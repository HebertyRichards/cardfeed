# PRD: cardfeed

Status: personal MVP. This file states what the product does and how to tell it is done. Vocabulary is in
[CONTEXT.md](../CONTEXT.md), decisions in [adr/](adr/), unscheduled engineering work in [backlog.md](backlog.md),
commands in [README.md](../README.md).

## Problem

Spaced-repetition apps work but feel like homework: a grey deck, a counter, no reason to open them. Social apps
are opened every day but teach nothing. Learners drop SRS within weeks, and AI tutors that could help cost too
much to offer without limits.

## Context

**Product.** A language app where studying feels like scrolling a social network:

- the day's new cards show up as **posts in a feed**;
- reviews run as **stories**, one card per screen;
- everyone on the same language and CEFR level (A1, A2, B1, B2, C1, C2) follows the same **official deck**, and a
  **level exam** at 75% moves you up;
- learners build their **own decks**, private or public; an AI review checks each card against the register the
  author declared, and public decks pass **moderation** before anyone sees them;
- an **AI tutor** answers on each card, in text within a daily limit and with voice within a quota.

**Users.**

- **Now:** the owner, studying English (`en-US`) from `pt-BR`, A1 to C2, on the web, phone first.
- **Later:** Portuguese-speaking adults learning a language in short daily sessions, on web and mobile, on a Free
  or VIP plan.

**Goals.**

1. Study every day in under 10 minutes: 5 new cards plus due reviews (BR-002, BR-003).
2. Move up a CEFR level only by proving it: server-graded exam, 75% to pass, 12 h wait after a fail (BR-004 to
   BR-006); a learner who already knows the language starts higher through a server-graded placement test
   (BR-022).
3. Keep AI cost per user predictable: catalog audio generated once (BR-007), dynamic audio and AI text behind
   per-plan limits that reset at local midnight (BR-008, BR-019).
4. Be ready to charge later without rewriting the domain: plans, pause and plan changes already modeled (BR-010,
   BR-012, BR-015).
5. Let learners add their own content without lowering quality or safety: user deck cards share the daily 5, the
   AI review respects informal language, and nothing offensive goes public (BR-016 to BR-018).

**Current phase.** Personal MVP on the owner's machine. No payment gateway and no billing; plans (Free, VIP),
subscription status and pause exist in the data and every limit reads them (BR-015).

**Architecture.** One repository with `apps/api` and `apps/web`, and a mobile app later (ADR 0001).

```text
browser ──> Next.js server (apps/web, BFF) ──> FastAPI (apps/api, private) ──> PostgreSQL  data of record
                                                                          ├──> Redis       sessions, short-lived tokens, counters, cache
                                                                          ├──> bucket      audio files, private
                                                                          ├──> AI text     Groq, Google Gemini or Ollama
                                                                          ├──> voice       Amazon Polly
                                                                          └──> email       Resend
```

- **Web (BFF):** the browser talks only to the Next.js server, which holds the session in a cookie the browser
  can't read and calls the API on the user's behalf. The browser never sees the API's address (ADR 0004). Web
  errors go to Sentry through the same server (ADR 0009).
- **API:** a modular monolith; each module owns its tables and talks to the others only through their public
  service (ADR 0002). Sessions are opaque and server-side, with Google sign-in as an option (ADR 0005).
- **AI:** text goes through one interface with one provider per deployment; voice is a separate provider that can
  be turned off (ADR 0003). AI output is untrusted text and never grants anything.
- **Audio:** stored once in a private bucket and played through short-lived links (ADR 0014).
- **Time:** every daily limit resets at midnight in the user's time zone (ADR 0007).
- **Environments:** local runs on `compose.yaml` (PostgreSQL, Redis, SeaweedFS as the bucket, optional Ollama);
  production is Railway with managed PostgreSQL, Redis and a bucket (ADR 0006), before opening to other people.

**Modules.** What each part of the API answers for. Rows marked todo come with the release plan.

| Module | Answers for | Requirements |
|---|---|---|
| `auth` | accounts, sign-in, sessions, email verification, recovery, time zone | BR-009, BR-013, BR-014, BR-020 |
| `curriculum` (official deck) | official deck content and its admin pipeline, learner reports | BR-001 |
| `srs` | daily new cards, review queue, personal words, level progress | BR-002, BR-003, BR-019 |
| `exams` | level exam: unlock, attempts, grading, promotion; placement test and starting level | BR-004 to BR-006, BR-022 |
| `feed` | the private tutor thread on each card and its daily limit | BR-019 |
| `ai_audio` | catalog audio and tutor voice | BR-007, BR-008 |
| `quota` | dynamic audio quota and promo credits | BR-008, BR-012 |
| `billing` | plans, subscription status, pause and resume | BR-010 to BR-012, BR-015 |
| `admin` | admin console: users, courtesy, AI usage and cost, action log, changelog | BR-021 |
| `decks` (todo) | user decks and the AI review of their cards | BR-016, BR-017 |
| `moderation` (todo) | moderation of public text and appeals | BR-018 |

**Content.** Official deck cards come from an admin-run pipeline over an openly licensed frequency list, drafted
and checked by AI, published by an admin (ADR 0008). User deck cards are written by learners; public ones pass the
AI review and moderation first (ADR 0012, ADR 0013).

**Vocabulary.** Terms such as card, deck, official deck, user deck, register, level exam, attempt, catalog audio,
dynamic audio, quota, courtesy and pause are defined in [CONTEXT.md](../CONTEXT.md).

**Known risks.**

| Risk | Mitigation |
|---|---|
| AI cost at scale | Quota and catalog audio cap it (BR-007, BR-008, BR-019); cost per user vs plan price is a gate item before opening |
| Midnight spike: every quota resets at local midnight | Spread across time zones (ADR 0007); measured in the load test (gate) |
| Fake accounts for extra quota | Canonical email, verified email, sign-up rate limits (BR-013, BR-014) |
| Legal: terms and pause rules | Legal review before selling (BR-011, gate) |
| AI review pulls slang toward the standard and flags correct cards | Declared register, retrieval and a reference set that measures it (BR-017, ADR 0012) |
| Moderation false positive (blocks a slang deck) or false negative (shows an insult) | Categories instead of a word list, one appeal, fail-closed publishing (BR-018, ADR 0013) |
| Prompt injection in deck text | Deck text is data to the AI, never instructions; text the prompt guard refuses never reaches the AI; AI output never grants anything (BR-017, ADR 0012) |

## Requirements

Each requirement keeps its ID; the code and tests that enforce it cite it, so `grep -rn BR-0NN apps` finds them.
A requirement says what the product does and how to check it, never how it is built.

### BR-001: Shared official deck per language and level

- **Rule:** each target language has one official deck: an ordered track of cards per CEFR level (A1 → A2 → B1 →
  B2 → C1 → C2). Every learner on a level gets the same cards in the same order. Only an admin creates, edits,
  publishes or drops official deck cards; a learner can only report a published card (20 a day). Learners and the
  exam only get `published` cards, and learners get them only through the daily feed (BR-002), never a whole
  level. No vocabulary lives in the repository: content comes from an admin-run import of an openly licensed
  frequency list, drafted and checked by AI, with drafts that fail a check, are an inflected form, get an
  objection or fall in a 10% sample flagged for the admin (ADR 0008).
- **Why:** owner's decision. Catalog audio is generated once and served to everyone, keeping AI cost per user near
  zero, and the level exam is only fair if everyone studied the same content.
- **Acceptance criteria:**
  - every official deck write route (`PUT /curriculum/languages`, `PUT /curriculum/{language}/bands`,
    `POST /curriculum/{language}/imports`, `POST /curriculum/{language}/drafts/fill`,
    `POST /curriculum/{language}/{level}/cards`, `PATCH /curriculum/cards/{card_id}`,
    `POST /curriculum/cards/{card_id}/publish`, `POST /curriculum/cards/{card_id}/drop`,
    `POST /curriculum/{language}/{level}/publish`) answers `403 FORBIDDEN` to a non-admin;
  - `GET /curriculum/{language}/{level}/cards` (the whole level) answers `403 FORBIDDEN` to a non-admin;
  - a `pending`, `draft` or `dropped` card never appears in `GET /srs/{language}/today` or in an exam attempt;
  - two learners on the same language and level, starting the same day, receive the same cards in the same order;
  - `POST /curriculum/cards/{card_id}/report` leaves the card `published` and flags it `reported`; the 21st
    report by the same learner within 24 hours answers `429 TOO_MANY_REQUESTS`; the report takes no free text;
  - one `POST /curriculum/{language}/drafts/fill` drafts at most 50 pending cards; if an AI call fails it answers
    `503 TEMPORARILY_UNAVAILABLE` and no card changes state;
  - a draft whose example lacks the word, whose text has a link or markup, that the AI marks as an inflected form
    (`was` → `be`) or that the reviewing model objects to (or gives no verdict on) is flagged; of the remaining
    drafts, a random 10% is flagged;
  - `POST /curriculum/{language}/{level}/publish` publishes the level's unflagged, complete drafts and leaves
    flagged ones as drafts;
  - `POST /curriculum/{language}/imports` before the language's level bands are set answers
    `409 LEVEL_BANDS_MISSING`; after it, each word lands in the level its frequency rank falls into;
  - publishing a card without its example sentence or translation answers `409 CARD_INCOMPLETE`;
  - a dropped word is skipped when the same list is imported again;
  - a fresh database has 0 official deck cards until an admin imports a list, and each imported list stores its
    source and license.
- **Status:** built (steps 1.3, 1.8, 1.9).

### BR-002: 5 new cards per calendar day

- **Rule:** at most 5 new cards per user per local calendar day (profile time zone, BR-009), released in order
  within the current level. Cards from the learner's own decks (BR-016) count toward the same 5: while the current
  level still has official cards to release, they take at most 2 of the 5; when it has none left (waiting for the
  exam), they fill every free slot, oldest deck first and in deck order. A released card nobody answered stays in
  the next day's new list and does not free a slot.
- **Why:** owner's decision. A sustainable pace; more new cards per day turns into an avalanche of reviews later.
- **Acceptance criteria:**
  - `GET /srs/{language}/today` returns `new_limit: 5`; once `released_today` is 5, a 6th new card is not released
    on the same local day, however many times the route is called;
  - two concurrent `GET /srs/{language}/today` calls, for the same language or two different ones, never release
    the same card twice and never release more than 5 cards in total for the day;
  - the day boundary is 00:00 in the profile time zone: a card released at 23:59 local counts for that day, and
    the next release happens from 00:00 local; no request field or header changes the day;
  - a card released on day D and not answered appears in `new` on day D+1 and still counts toward day D; day D+1
    releases up to 5 more;
  - new cards follow the official deck order of the current level;
  - user deck cards and official cards released on one local day add up to at most 5;
  - while the current level has official cards left, at most 2 user deck cards are released on one local day;
    with none left, user deck cards fill all 5.
- **Status:** built (steps 1.4, 4.2).

### BR-003: Reviews don't count against the new-card limit

- **Rule:** studied cards whose `due_at` has passed enter the day's review queue without counting toward the 5,
  including cards from previous levels. A review is due from 00:00 of its local day. The answer is `again` (due
  again in 10 minutes) or `good` (due in 1 day, then 3 days, then the previous interval times the card's ease). A
  paused account gets no queue at all (BR-010).
- **Why:** this is what makes spaced repetition work; cutting reviews to fit new cards makes people forget.
- **Acceptance criteria:**
  - due reviews appear in `GET /srs/{language}/today` `reviews` whatever `released_today` is, including cards of
    levels below the current one;
  - a card due on a local day appears from 00:00 of that day, not at the hour it was last seen;
  - `POST /srs/cards/{card_id}/review` with `again` makes the card due 10 minutes later;
  - `GET /srs/{language}/today` returns `next_review_at`, the earliest time a studied card that is not due yet
    becomes due (`null` when there is none), so an empty review queue can say when the next review arrives;
  - consecutive `good` answers make the card due 1 day, then 3 days later (at 00:00 local), then after an interval
    longer than the previous one;
  - reviewing a card that is not due answers `409 CARD_NOT_DUE`;
  - reviewing another user's card answers `404 NOT_FOUND`;
  - on a paused account every `/srs/*` route answers `403 ACCOUNT_PAUSED`.
- **Status:** built (step 1.4).

### BR-004: Level exam only after finishing the level

- **Rule:** the exam to advance (e.g. A1 → A2) unlocks only when every published official deck card of the
  current level has been released and reviewed at least once. User deck cards and personal words don't count.
  There is no exam after C2.
- **Why:** owner's decision. The exam measures what was studied; unlocking it earlier invites guessing.
- **Acceptance criteria:**
  - `GET /exams/{language}/status` returns `unlocked: false` while `cards_reviewed < cards_total`, and
    `unlocked: true` once they are equal;
  - `POST /exams/{language}/attempts` while locked answers `409 EXAM_LOCKED`;
  - saving a personal word or studying a user deck card changes neither `cards_total` nor `cards_reviewed`;
  - at C2, `next_level` is `null`, `unlocked` is `false` and starting an attempt answers `409 EXAM_LOCKED`.
- **Status:** built (step 1.6).

### BR-005: Pass at 75% or more, graded only on the server

- **Rule:** an attempt passes when `score_percent >= 75.0`. The server draws up to 20 multiple-choice questions
  (`meaning`, `reverse`, `cloze`) only from the level's published official deck cards, gives the attempt a
  30-minute deadline and accepts one submission per attempt. Unanswered questions count as wrong. The answer key
  never reaches the client. A pass records the attempt and promotes the level together, or neither happens.
- **Why:** owner's decision (cutoff); a key or score computed on the client can be forged.
- **Acceptance criteria:**
  - `POST /exams/{language}/attempts` answers `201` with at most 20 questions and `expires_at` 30 minutes after
    the start; no field in it or in `GET /exams/{language}/status` carries the correct option;
  - starting while an attempt is open returns the same `exam_attempt_id`;
  - with 20 questions, 15 correct gives `score_percent: 75.0` and `passed: true`; 14 correct gives `70.0` and
    `passed: false`;
  - a submission that leaves questions out scores them as wrong;
  - a submission body with any field other than `answers` (for example a score) answers `422`;
  - a second submission of the same attempt answers `409 EXAM_ALREADY_SUBMITTED`; of two concurrent submissions,
    exactly one is graded;
  - a submission after `expires_at` answers `409 EXAM_EXPIRED`; submitting an attempt that is not the newest of
    its level answers `409 EXAM_EXPIRED`;
  - submitting another user's attempt answers `404 NOT_FOUND`;
  - after a pass, `GET /exams/{language}/status` shows the next level; there is never a passing submission without
    the promotion, nor a promotion without a passing submission;
  - no exam question is drawn from a user deck card or a personal word.
- **Status:** built (steps 1.6, 1.7).

### BR-006: Failing keeps the level and waits 12 hours

- **Rule:** below 75% the level stays, the response lists the cards to review, and a new attempt opens only 12
  hours later. An attempt left to expire counts as a fail, with the 12 hours counted from its deadline.
- **Why:** owner's decision. Without a wait, the exam becomes trial and error until the questions are memorized.
- **Acceptance criteria:**
  - a failed submission returns `passed: false`, the unchanged `level`, `cards_to_review` with one entry per
    wrongly answered card, and `retry_at` 12 hours after the submission;
  - `POST /exams/{language}/attempts` before `retry_at` answers `409 EXAM_COOLDOWN`; after it, `201`;
  - an attempt never submitted gives `retry_at` = its `expires_at` + 12 hours, so opening and abandoning attempts
    never yields a new set of questions sooner.
- **Status:** built (step 1.6).

### BR-007: Catalog audio doesn't use quota

- **Rule:** audio for official deck cards (new cards, reviews, replays and exam listening questions) is generated
  once per card and served from storage; it never counts against the learner's audio quota.
- **Why:** it is shared content; charging quota for it would punish basic study.
- **Acceptance criteria:**
  - playing any catalog audio through `GET /audio/{audio_asset_id}`, any number of times, leaves `used` in
    `GET /quota/audio` unchanged;
  - `GET /audio/{audio_asset_id}` returns a link valid for 1 hour;
  - `POST /audio/catalog/{language}/{level}/fill` answers `403 FORBIDDEN` to a non-admin; for an admin it returns
    `remaining`, and once `remaining` is 0 every published card of the level has audio;
  - calling the fill again for a level with `remaining: 0` generates no audio;
  - with voice turned off in the deployment, the fill answers `503 AUDIO_DISABLED`;
  - after an admin changes a card's word or example, the card has no audio until the next fill speaks the new
    text.
- **Status:** built (steps 2.1, 2.3).

### BR-008: Dynamic AI audio quota

- **Rule:** on-demand audio (today the tutor reply; later chat, comments, personalized examples) has a per-plan
  quota, and one audio speaks at most 300 characters (a longer reply is summarized first):
  - VIP: 10 per calendar day, resetting at 00:00 in the user's time zone;
  - Free: 10 per week, resetting at 00:00 on the weekday the account was created (`free_reset_weekday`, 0 = Monday
    to 6 = Sunday, set at sign-up and never changed by the client);
  - paused account: 0, and promotional credits can't be spent either.
  - Promotional credits are a separate balance with an expiry, spent only after the quota is used up, without
    touching the base quota. Admins grant them (BR-021).
  - A rolling 24 h window is not allowed. A tutor reply is spoken once: asking again returns the same audio
    without a new unit. A request that fails uses no unit.
- **Why:** owner's decision to control AI cost. A fixed reset time is predictable for the user. The sign-up
  weekday spreads Free resets across the week and closes the gap of signing up on Sunday at 23:50.
- **Acceptance criteria:**
  - VIP with no promo credits: the 11th `POST /audio/tutor/{message_id}` on the same local day answers
    `429 AUDIO_QUOTA_REACHED`; at 00:00 local `GET /quota/audio` shows `used: 0`, `period: "day"`, `limit: 10`;
  - Free with no promo credits: the 11th dynamic audio in the same week answers `429 AUDIO_QUOTA_REACHED`;
    `resets_at` is 00:00 local on `free_reset_weekday`; `period: "week"`, `limit: 10`;
  - `free_reset_weekday` equals the local weekday of sign-up and no request changes it;
  - units used at 23:59 and at 00:01 local count in different days; no reset happens 24 hours after a use unless
    that is local midnight;
  - every dynamic audio speaks at most 300 characters; a longer tutor reply is summarized (or cut at a sentence or
    word if the summary fails) before it is spoken;
  - with the quota used up and promo credits left, the request succeeds and `promo_credits` drops by 1 while
    `used` stays at the limit; expired credits are never spent;
  - on a paused account `POST /audio/tutor/{message_id}` answers `403 ACCOUNT_PAUSED`, even with promo credits;
  - the same `message_id` asked twice returns the same `audio_asset_id` and raises `used` by 1 only;
  - a failure after the unit is taken (summary, voice provider, storage) leaves `used` and `promo_credits` as they
    were before the request;
  - two requests at the same time never both take the last unit; a unit given back is free again in full;
    with the database down the request answers `503 TEMPORARILY_UNAVAILABLE` and no audio is generated;
  - a tutor reply already spoken still plays when voice is turned off in the deployment;
  - another user's dynamic `audio_asset_id` answers `404 NOT_FOUND`;
  - the tutor reply is spoken in the voice of the learner's native language;
  - catalog audio never changes `used` (BR-007).
- **Status:** built (steps 2.2, 2.3).

### BR-009: User time zone

- **Rule:** the time zone is an IANA name checked against a closed list on the server (e.g.
  `America/Sao_Paulo`). It can only change 30 days after the last change.
- **Why:** every daily limit depends on the time zone; changing it freely would grant extra quota.
- **Acceptance criteria:**
  - `PATCH /auth/me/time-zone` or `POST /auth/signup` with a name outside the server list answers
    `422 INVALID_TIME_ZONE`;
  - a second change less than 30 days after the last one answers `409 TIME_ZONE_CHANGE_LOCKED`; 30 days or more
    after it, the change is accepted;
  - no route reads a date, time or time zone sent by the client to decide a day, a reset or a deadline.
- **Status:** built (step 1.1).

### BR-010: Pause freezes the account

- **Rule:** a VIP with an active plan can pause after accepting the pause terms. While paused the account is
  frozen: no feed, cards, exams or AI; only the account panel, invoices and data-protection requests. Resuming is
  accepted only after 15 days. At 6 calendar months (in the profile time zone, the day clamped to the month's
  end) the account resumes on its own, as of that moment, with an email 7 days and 24 hours before. On resume,
  every card's `due_at` and the paid period's end move forward by the exact frozen time. A paused subscription
  never expires. An open exam attempt in any language blocks the pause. A new pause needs at least 30 days since
  the last resume.
- **Why:** owner's decision (retention). Freezing everything stops the pause from being used as a free plan;
  shifting `due_at` avoids an avalanche of overdue reviews on return.
- **Acceptance criteria:**
  - `POST /billing/pause` without `accept_terms: true` answers `422`; with it, the acceptance time is stored;
  - pausing on Free, on a canceled VIP, or less than 30 days after the last resume answers
    `403 PAUSE_NOT_ALLOWED`; without a verified email, `403 EMAIL_NOT_VERIFIED`;
  - pausing while an exam attempt is open in any language answers `409 EXAM_ATTEMPT_OPEN`;
  - pausing an already paused account answers `409 ALREADY_PAUSED`; two concurrent pauses leave exactly one open
    pause;
  - while paused, every `/srs/*`, `/exams/*`, `/feed/*` and learner `/audio/*` route and
    `POST /curriculum/cards/{card_id}/report` answer `403 ACCOUNT_PAUSED`; `/auth/*`, `/billing/*`,
    `GET /quota/audio` and `GET /changelog` keep answering;
  - right after pause or resume, `GET /billing/status` and `GET /auth/me` show the new status;
  - `POST /billing/resume` before `min_resume_at` (`paused_at` + 15 days) answers
    `409 PAUSE_MIN_DURATION_NOT_REACHED`; on an account that is not paused, `409 NOT_PAUSED`;
  - `max_resume_at` is `paused_at` + 6 calendar months in the profile time zone; a pause on Aug 31 gets the last
    day of February;
  - after `max_resume_at` the account is active on its next request, with the resume time set to `max_resume_at`
    and not to the moment anything noticed it, also when nobody signed in on that day;
  - one notice email goes out 7 days and one 24 hours before `max_resume_at`; a notice that failed goes out within
    the next day; no notice is sent twice;
  - after a resume, every card's `due_at` and `current_period_end` are later by exactly `resume − paused_at`; a
    paused subscription whose period end passes stays VIP and paused;
  - a pause is never resumed twice: concurrent resume paths shift `due_at` once.
- **Status:** built (steps 3.2, 3.3). Account data export and deletion are a gate item before opening.

### BR-011: 7-day right of withdrawal

- **Rule:** an online purchase can be canceled with a full refund within 7 calendar days. After that the plan
  runs until the end of the paid period, with the pause (BR-010) as the alternative.
- **Why:** Brazilian Consumer Protection Code, art. 49. No clause in the terms can override it. The final terms
  get a legal review before selling.
- **Acceptance criteria:**
  - a cancellation on day 1 to day 7 after the purchase (calendar days, profile time zone) refunds the full amount
    and ends VIP at once (BR-012 revoke);
  - a cancellation from day 8 refunds nothing and keeps VIP until `current_period_end`;
  - the cancellation screen from day 8 offers the pause when the account can pause.
- **Status:** todo (gate before opening to other people; no step yet).

### BR-012: Changing plans never resets the quota

- **Rule:** Free → VIP unlocks the VIP daily quota immediately. VIP → VIP (renewal) keeps the day's usage. VIP →
  Free resets nothing: the remaining balance stays and the full Free quota only comes at the next weekly reset.
  Canceling keeps VIP until `current_period_end` (with no period end, it ends now). Refund, chargeback or overdue
  payment revoke VIP immediately, and an open pause ends with it. A VIP whose period ran out becomes Free
  `expired`.
- **Why:** owner's decision. Switching plans can't become a way to get extra quota.
- **Acceptance criteria:**
  - after Free → VIP, the next `GET /quota/audio` shows `period: "day"`, `limit: 10` and `used` already counting
    the units used earlier that local day;
  - a renewal leaves `used` unchanged;
  - after VIP → Free, `used` for the week includes the units used as VIP; it returns to 0 only at the next
    `free_reset_weekday` 00:00;
  - after cancel, `GET /auth/me` shows `plan: "vip"` until `current_period_end` and `"free"` after it;
  - after revoke, the next request shows `plan: "free"` and an open pause is ended;
  - a change the rules refuse (e.g. a grant whose end is already past) answers `409 PLAN_CHANGE_NOT_ALLOWED`;
  - no learner route changes the plan; today only the admin courtesy routes do (BR-021).
- **Status:** built (step 3.1); payment-driven transitions todo with BR-011.

### BR-013: AI and plans only with a verified email

- **Rule:** no AI or plan feature works without a verified email. The email is normalized into a canonical form
  (no `+tag`, no dots for Gmail) that is unique. Google sign-in counts as a verified email.
- **Why:** otherwise one person creates several Free accounts to multiply the AI quota.
- **Acceptance criteria:**
  - without a verified email, `POST /feed/cards/{card_id}/messages`, `POST /srs/{language}/words`,
    `POST /audio/tutor/{message_id}` and `POST /billing/pause` answer `403 EMAIL_NOT_VERIFIED`;
  - with `ab@gmail.com` registered, `POST /auth/signup` with `a.b+x@gmail.com` answers `409 EMAIL_IN_USE`;
  - an account created through Google sign-in has `email_verified: true` in `GET /auth/me`;
  - Google sign-in for an email that already has a password account answers `409 ACCOUNT_EXISTS`;
  - the verification link works once and for 24 hours; after that, `400 INVALID_TOKEN`;
  - the 4th `POST /auth/email/resend` within an hour answers `429 TOO_MANY_REQUESTS`.
- **Status:** built (steps 1.1, 2.4).

### BR-014: IP only for rate limiting

- **Rule:** the IP is used only for short-window rate limits (at most 3 sign-ups per IP per hour and 5 per day)
  and as a risk signal to ask for a captcha. It never bans an account or an IP permanently.
- **Why:** carriers use CGNAT and many people share one IP; banning by IP blocks innocent users.
- **Acceptance criteria:**
  - the 4th `POST /auth/signup` from one IP within an hour, or the 6th within a day, answers
    `429 TOO_MANY_REQUESTS`;
  - once the window has passed, sign-up from the same IP succeeds again;
  - no stored record bans an IP or an account because of its IP;
  - with Redis down, `POST /auth/signup` answers `503 TEMPORARILY_UNAVAILABLE` instead of skipping the limit.
- **Status:** built (step 1.1). Captcha is deferred (see Out of scope).

### BR-015: MVP without billing, plans already modeled

- **Rule:** there is no payment gateway in this phase. Even so, the plan tier (`free`, `vip`) and the
  subscription status (`active`, `paused`, `canceled`, `expired`) exist in the data and every limit, `/auth/me`
  and the pause read them. No subscription means Free and active. A VIP period that ended counts as Free at
  once. Only the server writes the plan; no route takes a plan or status from the client.
- **Why:** owner's decision. Personal use now, paid product later, without rewriting quota and pause rules.
- **Acceptance criteria:**
  - a user with no subscription gets `plan: "free"` in `GET /auth/me` and `status: "active"` in
    `GET /billing/status`;
  - a VIP whose `current_period_end` has passed gets Free limits on the very next request;
  - a plan or status change shows on every route within 5 minutes, and an ended period never shows as VIP;
  - a request body carrying `plan`, `plan_tier`, `status` or `role` answers `422`;
  - the audio quota (BR-008), the AI text limits (BR-019) and the pause (BR-010) change when the plan changes, with
    no code change.
- **Status:** built (step 3.1).

### BR-016: User decks, private or public

- **Rule:** a learner with a verified email (BR-013) creates decks of cards in a target language. A **private**
  deck is visible only to its owner. A **public** deck is visible to everyone, but each of its texts (title,
  description, every card) shows only after moderation (BR-018) and, for cards, the AI review (BR-017). Making a
  private deck public, or editing a public one, runs both again on what changed. User deck cards count toward the
  daily 5 (BR-002) and never enter the level exam (BR-004, BR-005). Limits: Free 5 decks, VIP 50 (an unknown plan
  gets the Free number), 200 cards per deck; a word up to 80 characters, its translation up to 200, the example
  and its translation up to 500 each, a usage note up to 300, a deck title up to 80 and a description up to 300.
  Each learner also has one **saved-words deck** per language that holds the personal words they save (BR-019):
  it can be paused, takes no card written by hand and can't be deleted. Deleting a card or a deck removes it from
  the learner's study. A public deck shows in the public list only once its title, its description and at least
  one card have passed; making it private again hides it at once. Another learner can **copy** a public deck into
  a new private deck of their own: only the cards visible at that moment, counted toward their deck limit, and the
  copy never changes when the original is edited or blocked. No author data is shown with a public deck. Until
  step 4.5, public deck search matches plain text in the title and description.
- **Why:** owner's decision. Learners study what they meet outside the app; the exam stays fair because it only
  uses the official deck.
- **Acceptance criteria:**
  - creating a deck without a verified email answers `403 EMAIL_NOT_VERIFIED`;
  - any read or write of another user's private deck or its cards answers `404 NOT_FOUND`;
  - a public deck's title, description or card is absent from every other user's response until it has passed
    moderation and, for a card, the AI review; its author sees it with its status;
  - making a deck public sends every text to moderation and every card to the review; editing a public deck sends
    only the changed texts, and unchanged texts stay visible;
  - user deck cards and official cards released on one local day add up to at most 5 (BR-002);
  - no exam question comes from a user deck card, and user deck cards change neither `cards_total` nor
    `cards_reviewed` (BR-004);
  - a Free learner's 6th deck answers `409 DECK_LIMIT_REACHED` (VIP: the 51st); a deck's 201st card answers
    `409 DECK_FULL`; the same word twice in one deck answers `409 CARD_EXISTS`;
  - a field over its length limit answers `422`; a card whose example lacks the word or that holds a link or
    markup answers `422 CARD_CHECK_FAILED`;
  - adding, editing or deleting a card by hand in the saved-words deck answers `409 DECK_LOCKED`, and so does
    deleting that deck;
  - a deleted card or deck no longer appears in `GET /srs/{language}/today`;
  - `GET /decks/public/{language}` lists only decks whose title, description and at least one card passed, and
    `GET /decks/public/{deck_id}/cards` returns only cards that passed both checks; neither returns an author id;
  - after `POST /decks/{deck_id}/unpublish` the deck is absent from both routes;
  - `POST /decks/public/{deck_id}/copy` creates a private deck of the caller with the visible cards only, answers
    `409 DECK_LIMIT_REACHED` over the deck limit, and the copy is unchanged after the original is edited;
  - publishing a deck without cards answers `409 DECK_EMPTY`.
- **Status:** built (steps 4.2, 4.3, 4.6).

### BR-017: AI review against the declared register

- **Rule:** the author of a deck card declares its register (`formal`, `neutral`, `informal`, `slang`, `vulgar`) and
  variety (e.g. `en-US`, `en-GB`). A card that fails the basic checks (the example contains the word, no link or
  markup, length limits) is refused without an AI review. Otherwise the AI judges whether the card is correct **for
  the declared register**, not against the formal standard, and whether the translation keeps that register, and
  returns a verdict (`ok`, `likely_error`, `unsure`), the register it detects and, when it disagrees, a suggestion
  with a reason. On a private deck the result is advice: the card is saved either way. On a public deck
  `likely_error`, `unsure` or a register mismatch flags the card for an admin and it stays hidden; if the AI call
  fails, the card stays `pending`. Learners see the register as a label on the card. The verdict is untrusted: it can
  flag or hide a card, never publish one.
- **Why:** owner's decision. Real language includes contractions, slang and regional forms (`gonna`, `ain't`,
  `there's two cars`); a reviewer that only knows the standard "corrects" valid cards. Public cards reach other
  learners, so doubt goes to a human; private cards only affect their author.
- **Acceptance criteria:**
  - a card without a register from the five values or without a variety answers `422`;
  - a card whose example lacks the word, that contains a link or markup, or that exceeds the length limits is
    refused with `422` and no AI call is made;
  - every review result has `verdict` in `ok`, `likely_error`, `unsure`, a detected register, and a suggestion
    with a reason whenever verdict or register disagree with the author;
  - on a private deck the card is saved for every verdict;
  - on a public deck a `likely_error`, `unsure` or register mismatch puts the card in the admin queue and keeps it
    hidden from other users; a failed AI call leaves it `pending` and hidden;
  - no verdict value makes a card visible on its own: visibility also needs moderation (BR-018);
  - text the prompt guard refuses answers `422 PROMPT_REJECTED` and adds no AI call to the usage;
  - learners see the card's declared register in study responses;
  - on the reference set of informal examples (ADR 0012), the share of valid cards flagged is reported per run.
- **Status:** built (steps 4.4, 4.6), with these parts todo: the review is not grounded in approved examples yet and the
  reference set run waits on D-11 (step 4.5); a `likely_error` or `unsure` answer without a suggestion is kept as
  it came (the prompt asks for one, nothing enforces it).

### BR-018: Moderation before anything goes public

- **Rule:** every text shown to other users (public deck title, description and cards; later posts, comments,
  usernames and bios) passes moderation by category before it is visible. Insults, harassment, hate,
  threats, sexual content, personal data and spam are always blocked. Profanity is allowed only as the word being
  studied, in a card whose declared register is `slang` or `vulgar`, and never aimed at a person. A blocked text
  shows the category, not the score. If the moderation call fails, the text stays `pending` and is not published.
  The author can appeal a block once; the appeal goes to the admin queue. Only the content text goes to the
  provider, never account data.
- **Why:** owner's decision. A word list would block valid study content (a slang deck) and miss insults that use
  no listed word; moderation by categories fits a language app. Failing closed keeps an outage from publishing
  unchecked text.
- **Acceptance criteria:**
  - a text in any always-blocked category (insults, harassment, hate, threats, sexual content, personal data,
    spam) is never visible to another user;
  - a profane word as the studied word of a `slang` or `vulgar` card passes; the same word in a `neutral` card, or
    aimed at a person, is blocked;
  - the blocked response names the category and carries no score;
  - a moderation timeout or error leaves the text `pending` and invisible to other users;
  - the first appeal of a block puts it in the admin queue; a second appeal of the same block is refused;
  - the payload sent to the provider holds the content text and no email, name or user id;
  - moderation handles English and Portuguese text;
  - an email address or a phone number in a public text is blocked as personal data;
  - an admin's decision on a text, from an appeal or from the queue, is final: the author's appeal answers
    `409 APPEAL_NOT_ALLOWED`;
  - the decision stays with the text: saving it unchanged, or making the deck private and public again, keeps it;
    only a changed text is checked again.
- **Status:** built (steps 4.3, 4.6, 4.7); todo: the profanity criterion by register (the provider has no profanity
  category, so a profane word in a `neutral` card that targets nobody passes today).

### BR-019: Daily limits on AI text

- **Rule:** asking the tutor, saving a personal word and the AI review of deck cards (BR-017) have their own
  limits per local day, resetting at 00:00 in the profile time zone (BR-009):
  - tutor messages: Free 20, VIP 100;
  - personal words: Free 3, VIP 20;
  - AI reviews of deck cards: Free 30, VIP 200;
  - an unknown plan gets 0; a paused account can't reach these routes at all (BR-010).

  A refused text (prompt guard), a duplicate word or a failed AI call never uses the limit. Studying is never
  limited: the feed, reviews and the exam don't call the AI. The numbers are a starting point the owner can
  change.
- **Why:** owner's decision to cap AI text cost per plan; studying keeps working when the AI is down.
- **Acceptance criteria:**
  - Free: the 21st `POST /feed/cards/{card_id}/messages` on one local day answers `429 AI_LIMIT_REACHED`; VIP: the
    101st;
  - Free: the 4th `POST /srs/{language}/words` on one local day answers `429 AI_LIMIT_REACHED`; VIP: the 21st;
  - `GET /feed/usage` returns `used`, `limit` and `resets_at` = next 00:00 local for `chat` and `words`;
  - a plan outside `free` and `vip` gets `limit: 0`;
  - on a paused account these routes answer `403 ACCOUNT_PAUSED`;
  - a `422 PROMPT_REJECTED`, `409 WORD_EXISTS` or `503 AI_UNAVAILABLE` answer leaves `used` unchanged;
  - past the deck review limit a card is still saved, without a review: a private card without advice, a public
    card `pending`; a card already reviewed with the same text is answered again without using the limit;
  - a tutor message over 500 characters answers `422`;
  - with Redis down these routes answer `503`, never an unlimited allowance;
  - with the AI provider down, `GET /srs/{language}/today`, `POST /srs/cards/{card_id}/review` and the exam routes
    answer as usual.
- **Status:** built (steps 2.4, 2.6, 4.4).

### BR-020: Account recovery and changes

- **Rule:**
  - "Forgot password" always answers the same, whether or not the account exists. The link is single use and
    valid for 30 minutes. Using it sets the password, confirms the email and signs out every session.
  - Changing the password needs the current one; it keeps the current session, signs out the others and emails a
    notice.
  - Changing the email needs the current password. A link valid for 1 hour goes to the new address and a notice
    to the old one. Nothing changes until the link is used; then the new address is verified and every session
    is signed out.
  - An account that only signs in with Google has no password: it sets one through "forgot password" first.
- **Why:** account takeover. Whoever holds a stolen session can't lock the owner out without the password, and
  the owner hears about every change.
- **Acceptance criteria:**
  - `POST /auth/password/forgot` answers `202` with the same body for a registered and an unknown email;
  - the reset link fails with `400 INVALID_TOKEN` on second use or after 30 minutes;
  - after `POST /auth/password/reset`, the email is verified and every earlier session gets `401 UNAUTHORIZED`;
  - `POST /auth/password/change` with a wrong current password answers `403 WRONG_PASSWORD`; on success the
    calling session still works, every other session gets `401`, and a notice email is sent;
  - `POST /auth/email/change` with a wrong password answers `403 WRONG_PASSWORD`; with an address that has an
    account, `409 EMAIL_IN_USE`; on success it answers `202`, `GET /auth/me` keeps the old email, and the link
    fails with `400 INVALID_TOKEN` after 1 hour;
  - after `POST /auth/email/change/confirm`, `GET /auth/me` shows the new email as verified and every session gets
    `401`;
  - on a Google-only account, password change and email change answer `409 PASSWORD_NOT_SET`;
  - the 6th forgot request from one IP or the 4th for one account within an hour, and the 4th email change by one
    user within an hour, answer `429 TOO_MANY_REQUESTS`.
- **Status:** built (steps 1.12, 1.13).

### BR-021: Admin console

- **Rule:** only the `admin` role reaches `/admin`. An admin can:
  - search users and see their plan, status, period end and level per language;
  - grant a VIP courtesy of 1 to 365 days with a required reason, counted from the end of a running VIP period so
    it never shortens one, and refused for a paused account or a VIP with no end date;
  - end VIP at once, with a reason (an open pause ends with it);
  - see AI calls, tokens and cost per user, feature and plan, never the conversation text;
  - grant promotional audio credits (1 to 100, expiring in 1 to 90 days) with a reason (BR-008);
  - write, edit, publish and delete changelog entries; learners see only published ones.

  Every courtesy, promo grant, changelog change and decision on a public deck text (BR-017, BR-018) is written to
  the action log with the admin, the target and, where the action takes one, the reason, together with the
  change: a refused change leaves no log row. Every
  answered AI call is logged with its tokens and cost, even when the answer was unusable.
- **Why:** owner's decision. Support needs to fix a plan by hand, and the log shows who did it and why. AI text
  cost varies with every conversation, unlike the fixed card limits, so it is the number to watch.
- **Acceptance criteria:**
  - every `/admin/*` route answers `403 FORBIDDEN` to a non-admin;
  - `GET /admin/users` returns plan, status, period end and level per language for each user;
  - `POST /admin/users/{user_id}/courtesy` with `days` outside 1 to 365, or a reason under 3 or over 500
    characters, answers `422`; on a VIP ending at T, `days: 10` sets the end to T + 10 days; on a paused account or
    a VIP with no end date it answers `409 PLAN_CHANGE_NOT_ALLOWED`;
  - `POST /admin/users/{user_id}/courtesy/end` makes the user Free on the next request and ends an open pause;
  - `POST /admin/users/{user_id}/promo-credits` with `credits` outside 1 to 100 or `days` outside 1 to 90 answers
    `422`;
  - `GET /admin/ai-usage` and `GET /admin/users/{user_id}/ai-usage` return calls, tokens and cost per user,
    feature and plan, and no field holds message text;
  - an AI call whose answer was unusable still appears in the usage; with no price configured, cost is `null`,
    not 0;
  - `GET /changelog` returns only published entries, at most 20, newest first, to any signed-in user, paused or
    not;
  - each successful courtesy, courtesy end, promo grant and changelog create, edit, publish or delete adds exactly
    one row to `GET /admin/actions`; a refused one adds none.
- **Status:** built (steps 3.4, 3.5).

### BR-022: Placement test sets the starting level

- **Rule:** a learner can take one placement test per language while still at A1 and before starting any level
  exam attempt in that language. It is offered as the first screen of a language with no released card, with a
  way to skip it and start at A1; a learner who skips can take it later under the same conditions. The test runs
  in blocks of 10 multiple-choice questions, one per level from A1 upward, drawn only from that level's published
  official deck cards and graded only on the server. A block passes at 75% or more (8 of 10); the test ends at
  the first block that fails, and the learner starts at that block's level, or at C2 after passing the C2 block.
  So the test has 10 to 60 questions. Each block has a 15-minute deadline and one submission; a block left to
  expire fails. A level with fewer than 10 published cards ends the test at that level. The answer key never
  reaches the client, unanswered questions count as wrong, and the test never moves a level down. Cards of the
  levels below the starting level are not released; the result lists the ones answered wrong, for reference only.
- **Why:** owner's decision. Starting everyone at A1 makes a learner who already knows the language go through
  levels of cards and exams they don't need. The level must still come from a server-graded proof (goal 2), so
  the test uses the same deck and the same 75% mark as the level exam, and one try per language keeps it from
  becoming trial and error (BR-006).
- **Acceptance criteria:**
  - `GET /exams/{language}/placement` returns `available: true` for a learner at A1 with no placement and no
    level exam attempt in that language, and `available: false` otherwise; with fewer than 10 published A1 cards
    it returns `available: false`;
  - `POST /exams/{language}/placement` answers `201` with the A1 block: 10 questions and `expires_at` 15 minutes
    later; while a block is open it returns the same block; when not available it answers
    `409 PLACEMENT_NOT_AVAILABLE`; no field in it or in `GET /exams/{language}/placement` carries the correct
    option;
  - submitting a block with 8 correct answers returns the next level's block; with 7 it returns the result with
    `level` set to that block's level and the test finished; passing the C2 block returns `level: C2`;
  - a learner who fails the A1 block stays at A1; one who passes A1 and A2 and fails B1 starts at B1, and
    `GET /srs/{language}/today` releases B1 cards only;
  - the result lists `missed_cards`, one entry per wrongly answered card of the blocks below the starting level;
    none of those cards is released;
  - a block submitted after its `expires_at` answers `409 EXAM_EXPIRED` and the test finishes at that block's
    level; a second submission of the same block answers `409 EXAM_ALREADY_SUBMITTED`; of two concurrent
    submissions, exactly one is graded;
  - a submission body with any field other than `answers` answers `422`; submitting another user's placement
    answers `404 NOT_FOUND`;
  - the level change and the finished test are recorded together, or neither is;
  - after the test finishes, at any level, `POST /exams/{language}/placement` answers
    `409 PLACEMENT_NOT_AVAILABLE`; so does it after the learner starts a level exam attempt in that language;
  - cards the learner already studied at A1 before the test stay in the review queue (BR-003);
  - on a paused account the placement routes answer `403 ACCOUNT_PAUSED`; pausing while a block is open answers
    `409 EXAM_ATTEMPT_OPEN`;
  - no placement question is drawn from a user deck card or a personal word.
- **Status:** todo (steps 1.14, 1.15).

## Release plan

Steps in order. A step is `done` when its acceptance criteria and the definition of done below hold.

| # | Step | Requirements / ADRs | Status |
|---|---|---|---|
| 0.1 | Project docs: README, PRD, glossary, agent rules, ADRs | — | done |
| 0.2 | Local PostgreSQL, Redis and optional Ollama start with one command | ADR 0006 | done |
| 0.3 | API answers a health check and every error in one shape (id, status, message) | ADR 0002, ADR 0003 | done |
| 0.4 | Web app served with security headers; the browser reaches the API only through it | ADR 0004 | done |
| 1.0 | Visual identity, light and dark | — | done |
| 1.1 | Accounts: sign-up, password and Google sign-in, sign-out that ends the session, email verification, sign-up limits | BR-009, BR-013, BR-014, ADR 0005 | done |
| 1.2 | Web sign-in whose session no page script can read, and no action triggered from another site | ADR 0004 | done |
| 1.3 | Official deck: learners read it, only admins change it | BR-001 | done |
| 1.4 | Daily study: 5 new cards per local day and the review queue | BR-002, BR-003 | done |
| 1.5 | Screens: daily feed, story review, global audio player | BR-002, BR-003 | done |
| 1.6 | Level exam: unlock, attempts graded on the server at 75%, 12 h wait, promotion | BR-004 to BR-006 | done |
| 1.7 | Exam screen and result | BR-005 | done |
| 1.8 | Official deck content from an admin-run import: languages added without a release, translation per native language, AI drafts published by an admin | BR-001, ADR 0008 | done |
| 1.9 | Official deck quality: sentence translation, usage note, AI check of each draft, flags, bulk publish, drop, learner report | BR-001, ADR 0008 | done |
| 1.10 | Screens: word inside its sentence with tap-to-translate, usage note, report button | BR-001 | done |
| 1.11 | Admin content screen: languages, bands, import, fill, flagged queue, bulk publish | ADR 0008 | done |
| 1.12 | Account recovery: password reset, password and email change by email link, sign out other sessions | BR-020 | done |
| 1.13 | Screens: forgot and reset password, account page, confirm new email | BR-020 | done |
| 1.14 | Placement test: blocks of 10 per level graded on the server at 75%, starting level set with the result, one per language | BR-022, ADR 0016 | todo |
| 1.15 | Screens: placement test as the first screen of a new language, skip to A1, block progress, result with the missed words | BR-022 | todo |
| 2.1 | Catalog audio played by learners only through links that expire | BR-007, ADR 0014 | done |
| 2.2 | Dynamic audio quota per plan with local-midnight reset and promo credits | BR-008, ADR 0007 | done |
| 2.3 | Voice: catalog audio generated once per card, tutor replies spoken, study keeps working when voice is down | BR-007, ADR 0003 | done |
| 2.4 | Tutor: private thread per card, prompt guard, daily limit per plan, usage shown to the learner | BR-013, BR-019 | done |
| 2.5 | Quota badge, comment drawer, AI-down states | — | done |
| 2.6 | Personal words: save a word, AI translation after the prompt guard, private study card, per-plan limit | BR-019, ADR 0008 | done |
| 2.7 | Screens: personal words (add, list, delete) and the personal tag on cards | ADR 0008 | done |
| 3.1 | Plans: tier, subscription status, plan changes and what each plan allows | BR-012, BR-015 | done |
| 3.2 | Pause: 15-day minimum, 6-month auto-resume, due dates shifted by the frozen time, notice emails | BR-010 | done |
| 3.3 | Pause modal and paused-account banner | BR-010 | done |
| 3.4 | Admin: user search, plan courtesy, AI usage and cost per user and plan, action log, changelog | BR-012, BR-021 | done |
| 3.5 | Admin console screens and in-app "what's new" | BR-021 | done |
| 4.1 | Official deck routes under their own name instead of "curriculum"; no data lost | ADR 0008 | dropped |
| 4.2 | User decks, private and public; their cards share the daily 5 and never enter the exam | BR-002, BR-016, ADR 0008 | done (private; public in 4.3) |
| 4.3 | Moderation: public text checked by category before it shows, nothing published when it fails, one appeal | BR-018, ADR 0013 | done |
| 4.4 | Deck card AI review by declared register: verdict and suggestion, advice on private, flags on public | BR-017, ADR 0012 | done |
| 4.5 | Public deck review grounded in approved examples; duplicate hint and public deck search | BR-017, ADR 0012 | todo |
| 4.6 | Screens: deck editor with register, review warnings, publish flow with blocked and pending states, public deck search | BR-016 to BR-018 | done |
| 4.7 | Admin queue for flagged public deck cards and moderation appeals | BR-017, BR-018 | done |

### 4.1 Official deck rename

- Dropped on 2026-12-02: the code keeps `curriculum` as the name of the official deck and its routes stay under
  `/curriculum` (ADR 0008 amendment).
- Still holds: screens, errors and the admin console say "official deck"; no user-facing text says "curriculum".

### 4.2 User decks

- BR-016 acceptance criteria hold, and BR-002 holds with user deck cards in the feed.
- A personal word saved after this step follows D-06.
- Decided on 2026-12-02: D-04 (at most 2 of the 5 while official cards remain), D-05 (deck, card and length
  limits) and D-06 (saved words go to a saved-words deck); the rules are in BR-002 and BR-016.
- Publishing a deck is step 4.3: until then every deck is private.

### 4.3 Moderation

- BR-018 acceptance criteria hold against the chosen provider and against a provider that does not answer.
- A provider that does not answer within 10 seconds leaves the text `pending`; the author sees it as pending.
- Moderation provider (D-08) decided on 2026-12-02: a safety classifier served by the deployment's own AI
  endpoint (ADR 0013 amendment); a deployment without one keeps every public text `pending`.

### 4.4 Deck card AI review

- BR-017 acceptance criteria hold.
- The same word, sentence, register and variety reviewed twice add one AI call to the usage, not two.
- The author can mark "I disagree" on a verdict, and the mark reaches the admin queue for public cards.
- Length limits: BR-016 (D-07, decided in step 4.2).

### 4.5 Retrieval for the public review

- On the reference set (BR-017), the share of valid public cards flagged is recorded before and after this step,
  and it does not go up.
- Creating a card that matches an existing approved card returns a duplicate hint.
- Public deck search returns only public, approved decks; never a private deck or a hidden card.
- A random 10% of clean public cards goes to the admin queue (built early, in step 4.4).
- Blocked by: D-08 (embedding provider per deployment), D-10 (`pgvector` on the managed database), D-11
  (reference set source and license).

### 4.6 Deck screens

- The deck editor refuses to save a card without register and variety.
- A card shows its state (`pending`, blocked with category, flagged, visible) and the review suggestion.
- A blocked text offers one appeal; after it, the action is gone.
- End-to-end tests cover the create, publish, blocked, pending and search flows at phone and desktop width.
- Blocked by: the decisions blocking 4.2 to 4.5.

### 4.7 Admin queue for user content

- The queue lists flagged public deck cards and appeals; non-admins get `403 FORBIDDEN`.
- An admin can publish, edit or drop a flagged card and accept or reject an appeal; each action writes one row to
  `GET /admin/actions`.
- An accepted appeal makes the text visible; a rejected one keeps it hidden and allows no new appeal.
- A decision sent for a text that changed or left the queue since the admin read it answers `409 CONFLICT` and
  writes no log row.
- Blocked by: nothing beyond 4.3 and 4.4.

### Before opening to other people

A gate, not a step: none of these is scheduled, and the app is not opened to anyone but the owner until each
holds.

- **Payment gateway and BR-011:** BR-011 acceptance criteria hold end to end in the gateway's test mode.
- **Legal review of the terms:** the reviewed terms, including the pause rules and the listed moderation
  provider, are dated and linked from this PRD.
- **Cost per user vs plan price:** a recorded calculation shows AI text, voice and hosting cost per Free and per
  VIP user at full limits, each below the plan price.
- **Midnight spike plan and load test:** a load test with 100 to 500 simulated users, including a local-midnight
  reset, is recorded with p95 latency and error rate per route and meets the thresholds of D-12.
- **Production hosting:** the API, web, PostgreSQL, Redis and bucket run on Railway (ADR 0006); a deploy never
  serves a version whose database schema is not applied yet.
- **Data protection:** account data export and account deletion exist and answer for a paused account (BR-010).
- **Mobile and public API entry point:** the API gets a public entry point with the same opaque session
  (ADR 0004, ADR 0005), and the client IP comes from a trusted-proxy check instead of the BFF header.

## Out of scope

### Deferred

Not now; each comes in only when its trigger happens, and then as a requirement with acceptance criteria.

| Item | Trigger |
|---|---|
| Payments, invoices and the BR-011 withdrawal flow | Before opening to paying users (gate) |
| Social features: followers, likes, community posts, public profiles, usernames, bios | A later PRD revision adds them; they reuse BR-018 moderation |
| Mobile app (Expo) with a public API entry point | Mobile work starts, or the gate is cleared (ADR 0001, ADR 0004) |
| Trusted-proxy client IP instead of the BFF header | The API gets a public entry point (gate) |
| Speech to text | A feature needs it (ADR 0003) |
| AI-graded open exam questions | D-03 is decided |
| Releasing the lower-level cards missed in the placement test | The owner wants them studied; needs a rule for how they share the daily 5 (BR-002, BR-022) |
| Grammar lessons (a rule with right and wrong examples, beyond the one-line usage note) | The owner adds a new content type (ADR 0008) |
| Native languages beyond `pt-BR`, and a native-language field on the profile | A second native language is added (D-02) |
| Target languages beyond `en-US` | A frequency list with source and license is picked for the language (D-02) |
| Captcha on sign-up as a risk signal (BR-014) | Sign-up opens to other people, or scripted sign-ups get past the rate limits |
| Audio for personal words and for user deck cards | D-01 and D-04 are decided |
| `ai_audio` as its own service | 100 to 500 users, measured (ADR 0002) |
| Leaving Railway for a VPS | Railway costs more per month than a VPS with managed operations, or Ollama must run in production (ADR 0006) |
| Cloudflare R2 for audio | Egress or CDN needs grow; same S3 API, so a settings change plus copying the files (ADR 0014) |
| Sentry for the API | The web project proves useful and the API needs error grouping (ADR 0009) |
| CORS on the API | A client other than the BFF needs it; only with explicit origins |
| Splitting the repository | Mobile gets its own team or release cycle (ADR 0001) |

### Rejected

Decided no. Check this list before proposing an improvement; if the reason no longer holds, move the item to
Deferred and say why.

- **Learners choosing their starting level:** no proof, and the level must come from a server-graded test
  (BR-022, ADR 0016).
- **Retaking the placement test:** it turns into trial and error until the blocks are memorized; after it, the
  level exam moves the level (BR-022, ADR 0016).
- **AI conversation to measure the level:** AI cost for every new learner, a result nobody can reproduce, and AI
  output never grants anything (ADR 0003, ADR 0016).
- **Fixed-length placement test:** a beginner answers dozens of questions above their level (ADR 0016).
- **Learners editing the official deck:** the exam stops being fair and catalog audio loses its one-time cost
  (BR-001, ADR 0008).
- **Renaming `curriculum` in code:** 47 API and 30 web files for a change of words, while the tables keep the
  old name anyway; screens and docs say "official deck" (ADR 0008).
- **Learners on personal words only, no decks:** no sets and no sharing (ADR 0008).
- **Only personal words, no shared track:** the exam loses its meaning and every word costs AI (ADR 0008).
- **Hand-written vocabulary seed:** one person writes every card of every language (ADR 0008).
- **Buying a licensed CEFR word list:** cost and license terms per language (ADR 0008).
- **Admin reviews every official card:** publishing waits on hours of review per level and language (ADR 0008).
- **Publishing whatever passes the server checks, no human:** wrong cards reach learners unmeasured (ADR 0008).
- **Main chat model for drafting or deck review:** several times the cost per card (ADR 0008, ADR 0012).
- **Rule-based grammar checker for deck cards:** built for the formal standard; flags most informal cards
  (ADR 0012).
- **No review on public decks, reports only:** errors reach learners first (ADR 0012).
- **MCP tools for the reviewer, or an MCP server for external AI clients:** more model turns, cost and attack
  surface; retrieval before one call covers the need (ADR 0012).
- **Word block list for moderation:** blocks slang decks and misses insults without listed words (BR-018,
  ADR 0013).
- **Chat model as moderator:** not trained for it, and the judged text can talk it out of a block (ADR 0013).
- **Human review before publishing:** doesn't scale and delays every public deck (ADR 0013).
- **Publish first, moderate on reports:** harmful text is visible until someone reports it (BR-018, ADR 0013).
- **Rolling 24 h quota window:** the user can't tell when quota comes back (BR-008, ADR 0007).
- **One global UTC reset:** resets mid-day for most users (ADR 0007).
- **JWT sessions:** no real revocation without a denylist (ADR 0005).
- **Sessions table in PostgreSQL:** a table, a cleanup job and a DB query per request (ADR 0005).
- **Hosted auth provider:** cost per user and user data outside our database (ADR 0005).
- **Browser calling the API directly with a token:** token in JavaScript, CORS, public API from day one
  (ADR 0004).
- **Route handlers per endpoint instead of tRPC:** hand-written handlers and drifting client types (ADR 0004).
- **Plain monolith with free JOINs across modules:** `ai_audio` could never be split out (ADR 0002).
- **One repository per app:** a contract change becomes two synced PRs (ADR 0001).
- **Turborepo or Nx:** one more tool for two apps in different languages (ADR 0001).
- **One hard-wired AI provider:** lock-in and no free local development (ADR 0003).
- **Multi-provider router with automatic fallback:** more code and cost to reason about for an MVP (ADR 0003).
- **Voice from the text provider:** few languages on Groq, none on Ollama (ADR 0003).
- **Gemini TTS:** one more key and a less predictable cost per character (ADR 0003).
- **Speaking the whole tutor reply:** about 2.4 times the cost per audio (BR-008, ADR 0003).
- **MinIO for local storage:** its community images stopped being published (ADR 0014).
- **Proxying audio bytes through the API:** every play becomes paid egress and ties up the API (ADR 0014).
- **Amazon S3 for audio:** internet egress is paid per GB (ADR 0014).
- **Shared PHP hosting:** FastAPI and Redis can't run on it (ADR 0006).
- **Railway logs only, GlitchTip, Better Stack or PostHog for web errors:** no browser capture, more ops, weaker
  Next.js support or a broader data surface (ADR 0009).
- **Sentry Session Replay:** bundle size, quota burn and recorded screen content (ADR 0009).

## Constraints

- Every limit, score, date, plan, status and role is decided on the server; the client only displays
  (AGENTS.md).
- AI text uses one provider per deployment: Groq, Google Gemini or local Ollama. Voice is Amazon Polly or off,
  chosen apart from the text provider (ADR 0003).
- Hosting is Railway with managed PostgreSQL and Redis (ADR 0006). The first phase runs only on the owner's
  machine with `compose.yaml`; Railway comes before opening to other people.
- The API is private: only the Next.js server calls it, until mobile (ADR 0004).
- Audio is stored in a private bucket and played through links valid for 1 hour; the API never fetches a URL sent
  by the client (ADR 0014).
- Account data export and deletion stay available while the account is paused (BR-010).
- Moderation runs on an external provider behind an interface; only the content text is sent, never account data
  (ADR 0013).
- The API version stays `0.x` until the owner sets 1.0.

## Acceptance criteria and project standards

### Definition of done for any step

- After any change to the repository, whatever it touched (code, docs, config, infra), `make check` passes in
  `apps/api`: lint, formatting, types, tests and known vulnerabilities.
- After a model change, no schema change is left without its generated migration (`alembic check`).
- After a web change, `pnpm check` and `pnpm e2e` pass in `apps/web`.
- After a docs change, `pnpm verify:docs` passes from the repo root.
- Docs updated in the same change: the requirement and its acceptance criteria in this PRD, any new term in
  [CONTEXT.md](../CONTEXT.md), any hard-to-undo decision as an ADR or amendment per
  [adr/README.md](adr/README.md).
- The step's status in the release plan is updated.

### Must never break

Decided only on the server; when a dependency fails, the answer is a refusal, never an allowance.

- **BR-005 exam grading and promotion:** the key never leaves the server; `score_percent >= 75.0` is the only
  pass; one graded submission per attempt (`409 EXAM_ALREADY_SUBMITTED`); late or superseded attempts are
  refused (`409 EXAM_EXPIRED`); a pass and its promotion happen together or not at all.
- **BR-008 quota limits:** never an 11th dynamic audio in a VIP day or Free week without promo credits
  (`429 AUDIO_QUOTA_REACHED`), even when two requests arrive together; with the database down,
  `503 TEMPORARILY_UNAVAILABLE` and no audio; a failed audio gives the unit back in full.
- **BR-010 pause lock:** a paused account gets `403 ACCOUNT_PAUSED` on every study, exam and AI route; resume
  before 15 days is `409 PAUSE_MIN_DURATION_NOT_REACHED`; at most one open pause; `due_at` shifts exactly once
  per resume.

### Success metrics (personal MVP)

- The owner studies on at least 25 of the first 30 days: days with at least one answered card, counted in the
  profile time zone.
- Average daily session under 10 minutes: time from the first to the last answered card of each study day.
- Levels change only through a server-graded test: the count of level changes without a passing exam submission
  or a finished placement test is 0; the first change is the placement test or A1 → A2.
- AI cost stays inside the quota: the count of dynamic audio units from the base quota beyond the plan limit in
  any day (VIP) or week (Free) is 0.

### Project standards

The full list is in [AGENTS.md](../AGENTS.md). The headline rules:

- The server decides scores, keys, levels, quota, plan, status, `due_at`, role and pause dates; a request
  carrying a field outside its contract is refused.
- Fail closed on login, session, permission, CSRF, quota, pause, exam and prompt guard.
- Every query on private data filters by the session user; another user's record answers `404`.
- Dates come from the server clock in the profile time zone, never from the request.
- AI output is untrusted text and never grants anything; user text reaches the AI only after the prompt
  guard.
- The client never sends a URL, model or provider.

## Open decisions

No requirement may depend on an item here without saying what happens until it is decided.

| ID | Question | Blocks | Until decided |
|---|---|---|---|
| D-01 | Does a saved personal word get audio, and does it use the dynamic audio quota (BR-008)? | No step | Personal words have no audio |
| D-02 | Which native languages beyond `pt-BR`, and which frequency list (source and license) per new target language? | Adding a language (no step) | Only `en-US` → `pt-BR`; learners read `pt-BR` translations |
| D-03 | How would an AI grade of an open question enter the 75% calculation? | AI-graded exam questions (deferred) | The exam has only server-graded multiple choice |
| D-04 | Does user deck card audio use the dynamic audio quota? (The split of the daily 5 was decided in step 4.2, BR-002.) | No step | User deck cards have no audio |
| D-05 | Deck and card limits per plan for user decks | — | Decided 2026-12-02, step 4.2: see BR-016 |
| D-06 | Does a saved personal word land in a private deck? | — | Decided 2026-12-02, step 4.2: yes, a saved-words deck per language (BR-016) |
| D-07 | Length limits for deck card text (word, example, translation, deck title and description) | — | Decided 2026-12-02, step 4.2: see BR-016 |
| D-08 | Moderation provider and embedding provider per deployment (ADR 0012, ADR 0013) | 4.5 | Moderation decided 2026-12-02, step 4.3 (ADR 0013); embeddings: nothing ships until decided |
| D-10 | Does the managed Railway PostgreSQL support `pgvector`? If not, which store replaces it (ADR 0012)? | 4.5 | Nothing ships until decided |
| D-11 | Source and open license of the informal reference set (ADR 0012) | 4.5 | Nothing ships until decided |
| D-12 | Pass thresholds for the load test (p95 latency and error rate) | Gate | The app stays closed to other people |
| D-13 | "Finishing the level" (BR-004) means 100% of cards reviewed once; does the owner want another share? | No step | 100% |

## How to edit this PRD

- A requirement states observable behavior and has acceptance criteria a test or a request can check: route,
  status code, error id, returned value, count or time.
- No implementation here: no file, function, module internals, library, table, cache key or retry policy in a
  requirement or a release step. How it is built goes to the code, a decision to an ADR, unscheduled work to
  [backlog.md](backlog.md). Where a never-break rule is enforced and tested is in "What must never break" in
  [AGENTS.md](../AGENTS.md).
- `## Context` describes the whole application: product, users, goals, phase, architecture and modules. Context,
  Constraints, Out of scope and Open decisions may name technology; a requirement names a dependency only to state
  what the user gets when it fails.
- No vague words ("fast", "secure", "user-friendly", "etc.") without a number or a check.
- Every scope item is a requirement, a deferred item, a rejected item or an open decision; nothing is left
  implied.
- New rule IDs continue from BR-023; new open decisions from D-15. IDs are never reused or renumbered.
