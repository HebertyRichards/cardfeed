# CONTEXT

Business rules and vocabulary for cardfeed: a spaced-repetition (SRS) language app that looks like a social
network. Each day's cards show up as posts in a feed and reviews run as stories. Everyone on the same language and
CEFR level studies the same official deck, and moving up a level requires passing an exam. Learners also write
their own decks, private or public; public ones pass an AI review and moderation before anyone sees them. Current phase: a personal
MVP with no billing, but with plans (Free, VIP, pause) already modeled so it can become a product without a
rewrite.

`Enforced in` points to where each rule lives on the server. Paths marked "(todo)" do not exist yet; whoever
implements the rule checks the path and removes the mark in the same change.

## Business rules

### BR-001: Shared official deck per language and level

- **Rule:** each language has one official deck: an ordered track of cards per CEFR level (A1 → A2 → B1 → B2 →
  C1 → C2). Every user on a level studies the same cards in the same order. Only an admin creates or edits
  official deck cards; learners write their own decks instead (BR-016).
- **Why:** owner's decision. Catalog audio is generated once and served to everyone, keeping AI cost per user near
  zero, and the level exam is only fair if everyone studied the same content.
- **Enforced in:** `apps/api/app/modules/curriculum/` (renamed in step 4.1, ADR 0011). Languages are rows (`curriculum_languages`, target or
  native) and `cefr_level` is a DB enum. Content comes from the ADR 0008 pipeline: an openly licensed frequency
  list (source and license recorded) becomes `pending` cards placed by rank bands per language; a cheaper AI
  model drafts part of speech, translation, an example sentence with its translation and, when the word has
  a trap, a usage note, then reviews its own drafts (ADR 0010). Drafts that fail a server check, are an
  inflected form, get an objection or fall in a 10% sample are flagged; an admin publishes the rest of a
  level in bulk and looks at flagged cards one by one. Learners and the exam only get `published` cards;
  every official deck write requires the `admin` role, except a learner's report, which only flags a published
  card (20 a day per user). No vocabulary lives in the repo.
  Learners get cards only through the daily feed (BR-002), never a whole level.

### BR-002: 5 new cards per calendar day

- **Rule:** at most 5 new cards per user calendar day, released in sequence within the current level. Cards from
  the user's own decks (BR-016) count toward the same 5; there is no separate allowance for them.
- **Why:** owner's decision. A sustainable pace; more new cards per day turns into an avalanche of reviews later.
- **Enforced in:** `apps/api/app/modules/srs/service.py` (`today`). The day comes from the profile time zone
  (BR-009), never from a date or time sent by the client. `released_on` stores that local day; `UNIQUE (user_id,
  card_id)` keeps two concurrent requests from releasing the same cards twice. A released card nobody answered
  stays in the next day's "new" list and does not free a slot. User deck cards join through the `source` column
  of `srs_card_states` (todo, step 4.2).

### BR-003: Reviews don't count against the new-card limit

- **Rule:** studied cards whose `due_at` has passed enter the day's review queue without counting toward the 5,
  including cards from previous levels.
- **Why:** this is what makes spaced repetition work; cutting reviews to fit new cards makes people forget.
- **Enforced in:** `apps/api/app/modules/srs/service.py` (`today`, `review`). A review is due from 00:00 of
  its local day; the answer is only `again` (back in 10 minutes) or `good` (1 day, 3 days, then the interval
  times the ease), and a card that is not due yet answers `409 CARD_NOT_DUE`.
- **Exceptions:** a paused account gets no queue at all (BR-010): the `srs` routes take `ActiveUser` from
  `apps/api/app/modules/billing/service.py` and answer `403 ACCOUNT_PAUSED`.

### BR-004: Level exam only after finishing the level

- **Rule:** the exam to advance (e.g. A1 → A2) unlocks only when every official deck card of the current level
  has been released and reviewed at least once. User deck cards don't count toward it.
- **Why:** owner's decision. The exam measures what was studied; unlocking it earlier invites guessing.
- **Enforced in:** `apps/api/app/modules/exams/service.py` (`status`, `start`), counting through
  `srs.service.level_progress`. There is no exam after C2.

### BR-005: Pass at 75% or more, graded only on the server

- **Rule:** pass when `score_percent >= 75.0`. The server draws the questions, stores a snapshot of the attempt
  with an expiry and accepts a single submission per attempt. The answer key never reaches the client. A pass
  records the attempt and promotes the level in the same transaction.
- **Why:** owner's decision (cutoff); a key or score computed on the client can be forged.
- **Enforced in:** `apps/api/app/modules/exams/service.py` (`start`, `submit`); `UNIQUE` on
  `exam_submissions.exam_attempt_id`. Up to 20 multiple-choice questions drawn only from the level's official deck
  cards, never from user decks (meaning, reverse and fill-the-gap from the example), 30 minutes per attempt;
  asking to start while an attempt is open returns that same attempt, and only the newest attempt of a level can be submitted. Unanswered
  questions count as wrong. The promotion runs through `srs.service.promote` in the submission's transaction.

### BR-006: Failing keeps the level and waits 12 hours

- **Rule:** below 75% the level stays, the response lists the cards to review, and a new attempt opens only 12
  hours later.
- **Why:** owner's decision. Without a wait, the exam becomes trial and error until the questions are memorized.
- **Enforced in:** `apps/api/app/modules/exams/service.py` (`_retry_at`). An attempt left to expire counts
  as a fail: the 12 hours start at its deadline, so opening and abandoning attempts can't reveal the questions.

### BR-007: Catalog audio doesn't use quota

- **Rule:** audio for official deck cards (new cards, reviews, replays and exam listening questions) is generated
  once per card and served from storage; it never counts against the user's AI quota.
- **Why:** it is shared content; charging quota for it would punish basic study.
- **Enforced in:** `apps/api/app/modules/ai_audio/` (`audio_assets` without an owner, played by
  `GET /audio/{audio_asset_id}`, ADR 0014), the ids on `curriculum` cards, filled by an admin through
  `POST /audio/catalog/{language}/{level}/fill` (`ai_audio/voice.py`, ADR 0015). Only dynamic audio calls
  `quota.service.take`.

### BR-008: Dynamic AI audio quota

- **Rule:** on-demand audio (chat, comments, personalized examples) has a per-plan quota, and one audio speaks
  at most 300 characters (a longer tutor reply is summarized first, ADR 0015):
  - VIP: 10 per calendar day, resetting at 00:00 in the user's time zone;
  - Free: 10 per week, resetting at 00:00 on the weekday the account was created (`free_reset_weekday`, 0 to 6,
    set at sign-up and never changed by the client);
  - paused account: 0 (the quota module reads it from `billing.service.account_state`).
  - Promotional credits live in a separate balance (`promo_audio_credits`) with an expiry, without touching the
    base quota.
- **Why:** owner's decision to control AI cost. A rolling 24h window is not allowed: a fixed reset time is
  predictable for the user. The sign-up weekday spreads Free resets across the week and closes the gap of
  signing up on Sunday at 23:50.
- **Enforced in:** `apps/api/app/modules/quota/service.py` (`take`, `give_back`, `status`; ADR 0007). A Lua
  script in Redis checks the plan's counter and increments both the day and the week counter, each with
  `EXPIREAT` at its local 00:00, so a plan change carries the usage (BR-012). Every unit is a row in
  `audio_usage_logs`, removed if the audio fails; if the script fails, the count runs on those rows under a
  per-user lock, and a counter never starts below those rows, so units counted while Redis was down still
  count once it is back. Promo credits (`quota_accounts`) are spent only after the quota and never by a paused
  account (`403 ACCOUNT_PAUSED`). `GET /quota/audio` shows what is left; admins grant credits (BR-021).
  `POST /audio/tutor/{message_id}` (`ai_audio/voice.py`) speaks a tutor reply once, with the voice of the
  learner's native language (the tutor answers in it): asking again returns the same audio without a new
  unit. The unit is taken before any paid call, the summary included, and any failure after that gives it
  back.

### BR-009: User time zone

- **Rule:** the time zone is an IANA name checked against a closed list on the server (e.g. `America/Sao_Paulo`).
  It can only change 30 days after the last change.
- **Why:** every daily limit depends on the time zone; changing it freely would grant extra quota.
- **Enforced in:** `apps/api/app/modules/auth/service.py` (`change_time_zone`).

### BR-010: Pause freezes the account

- **Rule:** a VIP can pause the subscription after accepting the pause terms (`pause_terms_accepted_at`). While
  paused the account is frozen: no feed, cards, exams or AI, only the account panel, invoices and data-protection
  requests. Resuming is accepted only after 15 days (`min_resume_at`); before that the server answers
  `409 PAUSE_MIN_DURATION_NOT_REACHED`. At 6 months (`max_resume_at`) the account resumes on its own, with an
  email 7 days and 24 hours before. On resume, every card's `due_at` is pushed forward by the frozen time.
- **Why:** owner's decision (retention). Freezing everything stops the pause from being used as a free plan;
  shifting `due_at` avoids an avalanche of overdue reviews on return.
- **Decisions:** an open exam attempt, in any language, blocks the pause with `409 EXAM_ATTEMPT_OPEN`. The
  frozen time is the exact duration from `paused_at` to the resume. `max_resume_at` is 6 calendar months in the
  user's time zone, with the day clamped to the month's end (Aug 31 → Feb 28). A new pause needs at least 30
  days since the last resume; before that, on the Free plan and on a canceled VIP, the server answers
  `403 PAUSE_NOT_ALLOWED`. The pause doesn't use up the paid period: on resume, `current_period_end` moves
  forward by the frozen time too, and a paused subscription never expires.
- **Auto-resume:** when `max_resume_at` passes, the account resumes as of `max_resume_at` (not the moment it
  runs), on the spot at the next study request or `GET /billing/status`, or in the daily job, whichever comes
  first. Both paths lock the open pause and re-check it in the transaction that shifts `due_at`, so a pause is
  never resumed twice.
- **Enforced in:** `apps/api/app/modules/billing/service.py` (`pause`, `resume`, `ActiveUser` on the `srs`,
  `exams` and card report routes, `account_state`); `apps/api/app/modules/billing/job.py` (daily auto-resume
  and the 7-day and 24-hour notices by email through `app/core/email.py`; a notice that fails stays unmarked
  and the next run tries again; each send gives up after 25 seconds, and after 3 failed sends in a row the run
  stops, so a provider outage never holds the locked rows for long); `due_at` moves through
  `srs.service.shift_due`. A unique index on `billing_pauses (user_id) WHERE resumed_at IS NULL` keeps one open
  pause per user. Pause and resume set the subscription status to `paused` and back to `active` in the same
  transaction, and delete the Redis key `user:{id}:entitlement`.

### BR-011: 7-day right of withdrawal

- **Rule:** an online purchase can be canceled with a full refund within 7 calendar days. After that the plan
  runs until the end of the paid period, with the pause (BR-010) as the alternative.
- **Why:** Brazilian Consumer Protection Code, art. 49. No clause in the terms can override it. The final terms
  get a legal review before selling.
- **Enforced in:** `apps/api/app/modules/billing/` (todo, together with the payment gateway).

### BR-012: Changing plans never resets the quota

- **Rule:** Free → VIP unlocks the VIP daily quota immediately. VIP → VIP (renewal) keeps the day's usage.
  VIP → Free resets nothing: the remaining balance stays and the full Free quota only comes at the next weekly
  reset. Canceling keeps VIP until `current_period_end`. Refund, chargeback or overdue payment revoke VIP
  immediately.
- **Why:** owner's decision. Switching plans can't become a way to get extra quota.
- **Enforced in:** `apps/api/app/modules/billing/service.py`: `grant_vip` (Free, canceled or expired to
  VIP, or a renewal), `cancel` (VIP until `current_period_end`; with no period end it ends now), `revoke`
  (VIP ends at once and an open pause ends with it) and the daily job, which turns a VIP whose period ran
  out into Free `expired`. Each change deletes the Redis key `user:{id}:entitlement` after its commit. The
  daily usage counters are never touched, so the day's usage carries over to the new plan's limit. The
  admin courtesy (BR-021) calls `grant_courtesy` and `revoke`; the payment gateway will call the rest.

### BR-013: AI and plans only with a verified email

- **Rule:** no AI or plan feature works without a verified email. The email is normalized into
  `canonical_email` (no `+tag`, no dots for Gmail), which is `UNIQUE`.
  Google sign-in counts as a verified email.
- **Why:** otherwise one person creates several Free accounts to multiply the AI quota.
- **Enforced in:** `apps/api/app/modules/auth/service.py` (`canonical_email`, `verified_user`);
  `UNIQUE(canonical_email)` in the DB. The tutor and personal words take `VerifiedUser`.

### BR-014: IP only for rate limiting

- **Rule:** the IP is used only for short-window rate limits (at most 3 sign-ups per IP per hour and 5 per day)
  and as a risk signal to ask for a captcha. It never bans an account or an IP permanently.
- **Why:** carriers use CGNAT and many people share one IP; banning by IP blocks innocent users.
- **Enforced in:** `apps/api/app/modules/auth/router.py` with `app/core/ratelimit.py` (Redis counters, fail
  closed). Captcha is not built yet.

### BR-015: MVP without billing, plans already modeled

- **Rule:** there is no payment gateway in this phase. Even so, `plan_tier` (`free`, `vip`) and
  `subscription_status` (`active`, `paused`, `canceled`, `expired`) exist in the DB and every limit reads them.
- **Why:** owner's decision. Personal use now, paid product later, without rewriting quota and pause rules.
- **Enforced in:** `apps/api/app/modules/billing/models.py` (`billing_subscriptions`: `plan_tier`, `status`,
  `current_period_end`; no row means Free and active) and `billing.service.entitlement`, which every limit,
  `/auth/me` and the pause read. A VIP period that ended counts as Free at once, even before the daily job
  writes it. The entitlement is cached in Redis for at most 5 minutes and never past `current_period_end`.
  Only `billing` writes the table; no route takes a plan or status from the client.

### BR-016: User decks, private or public

- **Rule:** a learner with a verified email (BR-013) creates decks of cards in a target language. A **private**
  deck is visible only to its owner; anyone else gets 404. A **public** deck is visible to everyone, but each of
  its texts (title, description, every card) shows up only after moderation (BR-018) and, for cards, the AI
  review (BR-017). Making a private deck public, or editing a public one, runs both again on what changed. User
  deck cards count toward the daily 5 (BR-002) and never enter the level exam (BR-004, BR-005).
- **Why:** owner's decision. Learners study what they meet outside the app; the exam stays fair because it only
  uses the official deck.
- **Enforced in:** `apps/api/app/modules/decks/` (todo, ADR 0011).

### BR-017: AI review against the declared register

- **Rule:** the author of a deck card declares its register (`formal`, `neutral`, `informal`, `slang`,
  `vulgar`) and variety (e.g. `en-US`, `en-GB`). Server checks run first (the example contains the word, no
  link or markup, length limits). Then the AI judges whether the card is correct **for the declared register**,
  not against the formal standard, and returns a verdict (`ok`, `likely_error`, `unsure`), the register it
  detects and, when it disagrees, a suggestion with a reason. On a private deck the result is advice: the card
  is saved either way and the author decides. On a public deck `likely_error`, `unsure` or a register mismatch
  flags the card for an admin and it stays hidden; if the AI call fails, the card stays `pending`. Learners see
  the register as a label on the card.
- **Why:** owner's decision. Real language includes contractions, slang and regional forms (`gonna`, `ain't`,
  `there's two cars`); a reviewer that only knows the standard "corrects" valid cards. Public cards reach other
  learners, so doubt goes to a human; private cards only affect their author.
- **Enforced in:** `apps/api/app/modules/decks/` (todo). The public review is grounded by retrieval (ADR 0012).
  Card text goes to the AI only as `role: "user"`, after the prompt guard; the verdict is untrusted text that
  can flag or hide a card but never publish one.

### BR-018: Moderation before anything goes public

- **Rule:** every text shown to other users (public deck title, description and cards; later posts, comments,
  usernames and bios) passes an external moderation model before it is visible. Insults, harassment, hate,
  threats, sexual content, personal data and spam are always blocked. Profanity depends on the case: it is
  allowed only as the word being studied, in a card whose declared register is `slang` or `vulgar`, and never
  aimed at a person. A blocked text shows the category, not the score. If the moderation call fails, the text
  stays `pending` and is not published. The author can appeal a block once; the appeal goes to the admin queue.
- **Why:** owner's decision. A word list would block valid study content (a slang deck) and miss insults that use
  no listed word; moderation by categories fits a language app. Failing closed keeps an outage from publishing
  unchecked text.
- **Enforced in:** `apps/api/app/modules/moderation/` (todo, ADR 0013). Only the content text is sent to the
  provider, never account data.

### BR-019: Daily limits on AI text

- **Rule:** asking the tutor and saving a personal word have their own limits per local day, resetting at 00:00
  in the profile time zone (BR-009):
  - tutor messages: Free 20, VIP 100;
  - personal words: Free 3, VIP 20;
  - an unknown plan gets 0; a paused account can't reach these routes at all (BR-010, `ActiveUser`).
  A refused text (prompt guard), a duplicate word or a failed AI call never uses the limit.
- **Why:** owner's decision to cap AI text cost per plan. Studying is never limited: the feed, reviews and the
  exam don't call the AI, so they keep working when it is down. The numbers are a starting point the owner can
  change.
- **Enforced in:** `apps/api/app/modules/feed/service.py` (`CHAT_PER_DAY`, `send`) and
  `apps/api/app/modules/srs/service.py` (`WORDS_PER_DAY`, `add_word`), through `consume` and `refund` in
  `app/core/ratelimit.py` (Redis, fail closed). Dynamic audio keeps its own quota (BR-008).

### BR-020: Account recovery and changes

- **Rule:**
  - "Forgot password" always answers the same, whether or not the account exists. The link is single use and
    valid for 30 minutes. Using it sets the password, confirms the email and signs out every session.
  - Changing the password needs the current one; it keeps the current session, signs out the others and
    emails a notice.
  - Changing the email needs the current password. A link valid for 1 hour goes to the new address and a
    notice to the old one. Nothing changes until the link is used; then the new address is verified and every
    session is signed out.
  - An account that only signs in with Google has no password: it sets one through "forgot password" first.
- **Why:** account takeover. Whoever holds a stolen session can't lock the owner out without the password, and
  the owner hears about every change.
- **Enforced in:** `apps/api/app/modules/auth/service.py` (`request_password_reset`, `reset_password`,
  `change_password`, `request_email_change`, `confirm_email_change`, `revoke_all_sessions`); tokens live in
  Redis by hash (ADR 0005); rate limits in `apps/api/app/modules/auth/router.py`. Email goes out after the
  response through `app/core/email.py`.

### BR-021: Admin console

- **Rule:** only the `admin` role reaches `/admin`. An admin can:
  - search users and see their plan, status, period end and level per language;
  - grant a VIP courtesy of 1 to 365 days with a required reason. It counts from the end of a running VIP
    period, so it never shortens one, and is refused for a paused account or a VIP with no end date;
  - end VIP at once, with a reason (an open pause ends with it);
  - see AI calls, tokens and cost per user, feature and plan, never the conversation text;
  - grant promotional audio credits (1 to 100, expiring in 1 to 90 days) with a reason (BR-008);
  - write, edit, publish and delete changelog entries; learners see only published ones.

  Every courtesy, promo grant and changelog change is written to the action log with the admin, the target and the
  reason, in the same transaction as the change: a refused change leaves no log row.
- **Why:** owner's decision. Support needs to fix a plan by hand, and the log shows who did it and why. AI
  text cost varies with every conversation, unlike the fixed card limits, so it is the number to watch.
- **Enforced in:** `apps/api/app/modules/admin/` (`AdminUser` on every route, `admin_actions`,
  `changelog_entries`); `billing.service.grant_courtesy`; `ai_audio.service.chat_for_user` logs every
  answered AI call in `ai_usage_logs` with its tokens and its cost from the `LLM_*_PRICE` settings (empty: cost
  unknown), even when the answer is unusable, because the provider bills it.

## Language

**Card**: a study unit in a deck: the word in the target language shown inside an example sentence, with the
translation of both into the learner's native language, an optional usage note and audio. Official deck cards go
`pending` → `draft` → `published`, or `dropped` (kept so a later import skips the word). A **flag** marks a card
an admin must look at. _Avoid_: flashcard, note.

**Personal word**: a word a learner saves; the AI drafts it into a private card in that learner's study.
It never reaches other learners or the exam and doesn't use one of the day's 5 new cards (ADR 0008,
BR-019).

**Tutor thread**: a learner's private conversation with the AI tutor about one card in their study. A
"comment" on a card opens it; nobody else sees it. _Avoid_: chat room, comments section.

**Deck**: a set of cards in one target language. The **official deck** is the admin-written, ordered track for a
language, split by CEFR level, and the only source of the level exam (BR-001). A **user deck** is written by a
learner and is **private** (owner only) or **public** (everyone, after review and moderation) (BR-016).
_Avoid_: curriculum, course.

**Register**: the style a card's text is written in: `formal`, `neutral`, `informal`, `slang` or `vulgar`,
declared by the author of a user deck card and checked by the AI review (BR-017).

**Moderation**: the external check that blocks insults, harassment and other harmful text before it is public
(BR-018). _Avoid_: review (review is the SRS step, and the AI review checks language, not safety).

**Level**: a CEFR level (A1 to C2) of a language. Each user has one current level per language. _Avoid_: stage.

**Review**: studying again an already-seen card whose `due_at` has passed, answered `again` or `good`. _Avoid_:
replay (replay only plays the audio again).

**Level exam**: the exam that, at 75% or more, promotes the user to the next level. _Avoid_: quiz, test.

**Attempt**: one run of the level exam, with drawn questions, a deadline and a single submission.

**Catalog audio**: audio of an official deck card, generated once and served to everyone.

**Dynamic audio**: audio generated by the AI for one user (chat, comment, personalized example); it uses quota.
_Avoid_: "AI audio" (ambiguous: catalog audio also comes from AI).

**Quota**: how many dynamic audios the user can still generate in the current cycle (day on VIP, week on Free).
_Avoid_: credits (credits are only the promotional ones).

**Subscription**: a user's plan tier (`free` or `vip`), its status (`active`, `paused`, `canceled`,
`expired`) and the end of the paid period (BR-015). No subscription means Free. _Avoid_: membership.

**Courtesy**: VIP days an admin grants by hand, with a reason, outside any payment (BR-021). _Avoid_: gift,
bonus.

**Changelog**: the "what's new" notes an admin publishes to learners (BR-021).

**Pause**: the `paused` state of a VIP subscription, with the account frozen (BR-010). _Avoid_: suspension
(suspension would be a penalty).

## Relationships

- The **official deck** has many **Cards**, each in one **Level**. A **user deck** has many **Cards** and one owner.
- A user has one current **Level** per language and one SRS state (`due_at`) per released **Card**.
- A **Level exam** has many **Attempts**; a passing **Attempt** changes the user's **Level**.
- The user's plan sets the **Quota** for **Dynamic audio**; **Catalog audio** never goes through the quota.

## Open questions

- Audio for personal words: dynamic audio exists now (ADR 0015); whether a saved word gets audio, and
  whether it uses the dynamic audio quota (BR-008), is open.
- Native languages beyond `pt-BR` and the frequency list per target language (source and license) are picked
  per language when it is added.
- Grammar lessons (a rule with right and wrong examples, beyond the one-line usage note) would be a new
  content type; not planned yet.
- User decks (BR-016): how the daily 5 split between official and user deck cards, deck and card limits per
  plan, and whether user deck card audio uses the dynamic audio quota.
- Personal words (ADR 0008, step 2.6) overlap with private decks; whether a saved word lands in a private deck.
- The moderation provider and the embedding provider per deployment (ADR 0012, ADR 0013).

- "Finishing the level" (BR-004) assumes 100% of cards reviewed once; the owner may want another percentage.
- Open-ended exam questions graded by AI are optional in the original spec. They stay out of the MVP until it is
  decided how an AI grade enters the 75% calculation.
