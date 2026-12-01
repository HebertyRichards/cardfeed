# CONTEXT

Business rules and vocabulary for cardfeed: a spaced-repetition (SRS) language app that looks like a social
network. Each day's cards show up as posts in a feed and reviews run as stories. Everyone on the same language and
CEFR level studies the same curriculum, and moving up a level requires passing an exam. Current phase: a personal
MVP with no billing, but with plans (Free, VIP, pause) already modeled so it can become a product without a
rewrite.

`Enforced in` points to where each rule lives on the server. Paths marked "(todo)" do not exist yet; whoever
implements the rule checks the path and removes the mark in the same change.

## Business rules

### BR-001: Shared curriculum per language and level

- **Rule:** each language has one official, ordered track of cards per CEFR level (A1 → A2 → B1 → B2 → C1 → C2).
  Every user on a level studies the same cards in the same order. Only an admin creates or edits cards.
- **Why:** owner's decision. Catalog audio is generated once and served to everyone, keeping AI cost per user near
  zero, and the level exam is only fair if everyone studied the same content.
- **Enforced in:** `apps/api/app/modules/curriculum/`. Languages are rows (`curriculum_languages`, target or
  native) and `cefr_level` is a DB enum. Content comes from the ADR 0008 pipeline: an openly licensed frequency
  list (source and license recorded) becomes `pending` cards placed by rank bands per language; a cheaper AI
  model drafts part of speech, translation, an example sentence with its translation and, when the word has
  a trap, a usage note, then reviews its own drafts (ADR 0010). Drafts that fail a server check, are an
  inflected form, get an objection or fall in a 10% sample are flagged; an admin publishes the rest of a
  level in bulk and looks at flagged cards one by one. Learners and the exam only get `published` cards;
  every curriculum write requires the `admin` role, except a learner's report, which only flags a published
  card (20 a day per user). No vocabulary lives in the repo.
  Learners get cards only through the daily feed (BR-002), never a whole level.

### BR-002: 5 new cards per calendar day

- **Rule:** at most 5 new cards per user calendar day, released in sequence within the current level.
- **Why:** owner's decision. A sustainable pace; more new cards per day turns into an avalanche of reviews later.
- **Enforced in:** `apps/api/app/modules/srs/service.py` (`today`). The day comes from the profile time zone
  (BR-009), never from a date or time sent by the client. `released_on` stores that local day; `UNIQUE (user_id,
  card_id)` keeps two concurrent requests from releasing the same cards twice. A released card nobody answered
  stays in the next day's "new" list and does not free a slot.

### BR-003: Reviews don't count against the new-card limit

- **Rule:** studied cards whose `due_at` has passed enter the day's review queue without counting toward the 5,
  including cards from previous levels.
- **Why:** this is what makes spaced repetition work; cutting reviews to fit new cards makes people forget.
- **Enforced in:** `apps/api/app/modules/srs/service.py` (`today`, `review`). A review is due from 00:00 of
  its local day; the answer is only `again` (back in 10 minutes) or `good` (1 day, 3 days, then the interval
  times the ease), and a card that is not due yet answers `409 CARD_NOT_DUE`.
- **Exceptions:** a paused account gets no queue at all (BR-010; the check lands with `billing`).

### BR-004: Level exam only after finishing the level

- **Rule:** the exam to advance (e.g. A1 → A2) unlocks only when every card of the current level has been
  released and reviewed at least once.
- **Why:** owner's decision. The exam measures what was studied; unlocking it earlier invites guessing.
- **Enforced in:** `apps/api/app/modules/exams/service.py` (`status`, `start`), counting through
  `srs.service.level_progress`. There is no exam after C2.

### BR-005: Pass at 75% or more, graded only on the server

- **Rule:** pass when `score_percent >= 75.0`. The server draws the questions, stores a snapshot of the attempt
  with an expiry and accepts a single submission per attempt. The answer key never reaches the client. A pass
  records the attempt and promotes the level in the same transaction.
- **Why:** owner's decision (cutoff); a key or score computed on the client can be forged.
- **Enforced in:** `apps/api/app/modules/exams/service.py` (`start`, `submit`); `UNIQUE` on
  `exam_submissions.exam_attempt_id`. Up to 20 multiple-choice questions drawn from the level's cards
  (meaning, reverse and fill-the-gap from the example), 30 minutes per attempt; asking to start while an attempt
  is open returns that same attempt, and only the newest attempt of a level can be submitted. Unanswered
  questions count as wrong. The promotion runs through `srs.service.promote` in the submission's transaction.

### BR-006: Failing keeps the level and waits 12 hours

- **Rule:** below 75% the level stays, the response lists the cards to review, and a new attempt opens only 12
  hours later.
- **Why:** owner's decision. Without a wait, the exam becomes trial and error until the questions are memorized.
- **Enforced in:** `apps/api/app/modules/exams/service.py` (`_retry_at`). An attempt left to expire counts
  as a fail: the 12 hours start at its deadline, so opening and abandoning attempts can't reveal the questions.

### BR-007: Catalog audio doesn't use quota

- **Rule:** audio for curriculum cards (new cards, reviews, replays and exam listening questions) is generated
  once per card and served from storage; it never counts against the user's AI quota.
- **Why:** it is shared content; charging quota for it would punish basic study.
- **Enforced in:** `apps/api/app/modules/ai_audio/` (`audio_assets` without an owner, played by
  `GET /audio/{audio_asset_id}`, ADR 0011), the ids on `curriculum` cards and `apps/api/app/modules/quota/`
  (todo).

### BR-008: Dynamic AI audio quota

- **Rule:** on-demand audio (chat, comments, personalized examples) has a per-plan quota:
  - VIP: 10 per calendar day, resetting at 00:00 in the user's time zone;
  - Free: 10 per week, resetting at 00:00 on the weekday the account was created (`free_reset_weekday`, 0 to 6,
    set at sign-up and never changed by the client);
  - paused account: 0.
  - Promotional credits live in a separate balance (`promo_audio_credits`) with an expiry, without touching the
    base quota.
- **Why:** owner's decision to control AI cost. A rolling 24h window is not allowed: a fixed reset time is
  predictable for the user. The sign-up weekday spreads Free resets across the week and closes the gap of
  signing up on Sunday at 23:50.
- **Enforced in:** `apps/api/app/modules/quota/` (todo): atomic Lua script in Redis with `EXPIREAT` at the next
  local 00:00, plus a row in `audio_usage_logs`. See ADR 0007.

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
  email 7 days and 24 hours before. On resume, every card's `due_at` is pushed forward by the frozen days.
- **Why:** owner's decision (retention). Freezing everything stops the pause from being used as a free plan;
  shifting `due_at` avoids an avalanche of overdue reviews on return.
- **Enforced in:** `apps/api/app/modules/billing/` (todo), including the daily auto-resume job.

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
- **Enforced in:** `apps/api/app/modules/billing/` (todo); the change deletes the Redis key
  `user:{id}:entitlement` in the same operation.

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
- **Enforced in:** `apps/api/app/modules/billing/` (todo); both fields are DB enums and only the server changes
  them.

### BR-016: Daily limits on AI text

- **Rule:** asking the tutor and saving a personal word have their own limits per local day, resetting at 00:00
  in the profile time zone (BR-009):
  - tutor messages: Free 20, VIP 100;
  - personal words: Free 3, VIP 20;
  - an unknown plan gets 0 (and a paused account will, when `billing` lands).
  A refused text (prompt guard), a duplicate word or a failed AI call never uses the limit.
- **Why:** owner's decision to cap AI text cost per plan. Studying is never limited: the feed, reviews and the
  exam don't call the AI, so they keep working when it is down. The numbers are a starting point the owner can
  change.
- **Enforced in:** `apps/api/app/modules/feed/service.py` (`CHAT_PER_DAY`, `send`) and
  `apps/api/app/modules/srs/service.py` (`WORDS_PER_DAY`, `add_word`), through `consume` and `refund` in
  `app/core/ratelimit.py` (Redis, fail closed). Dynamic audio keeps its own quota (BR-008).

### BR-017: Account recovery and changes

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

## Language

**Card**: a curriculum study unit: the word in the target language shown inside an example sentence, with the
translation of both into the learner's native language, an optional usage note and audio. Status `pending`
→ `draft` → `published`, or `dropped` (kept so a later import skips the word). A **flag** marks a card an
admin must look at. _Avoid_: flashcard, note.

**Personal word**: a word a learner saves; the AI drafts it into a private card in that learner's study.
It never reaches other learners or the exam and doesn't use one of the day's 5 new cards (ADR 0008,
BR-016).

**Tutor thread**: a learner's private conversation with the AI tutor about one card in their study. A
"comment" on a card opens it; nobody else sees it. _Avoid_: chat room, comments section.

**Curriculum**: the official ordered track of cards for a language, split by CEFR level. _Avoid_: deck, course.

**Level**: a CEFR level (A1 to C2) of a language. Each user has one current level per language. _Avoid_: stage.

**Review**: studying again an already-seen card whose `due_at` has passed, answered `again` or `good`. _Avoid_:
replay (replay only plays the audio again).

**Level exam**: the exam that, at 75% or more, promotes the user to the next level. _Avoid_: quiz, test.

**Attempt**: one run of the level exam, with drawn questions, a deadline and a single submission.

**Catalog audio**: audio of a curriculum card, generated once and served to everyone.

**Dynamic audio**: audio generated by the AI for one user (chat, comment, personalized example); it uses quota.
_Avoid_: "AI audio" (ambiguous: catalog audio also comes from AI).

**Quota**: how many dynamic audios the user can still generate in the current cycle (day on VIP, week on Free).
_Avoid_: credits (credits are only the promotional ones).

**Pause**: the `paused` state of a VIP subscription, with the account frozen (BR-010). _Avoid_: suspension
(suspension would be a penalty).

## Relationships

- A **Curriculum** has many **Cards**, each in one **Level**.
- A user has one current **Level** per language and one SRS state (`due_at`) per released **Card**.
- A **Level exam** has many **Attempts**; a passing **Attempt** changes the user's **Level**.
- The user's plan sets the **Quota** for **Dynamic audio**; **Catalog audio** never goes through the quota.

## Open questions

- Audio for personal words: none until dynamic audio exists (steps 2.2 and 2.3); then it would use the
  dynamic audio quota (BR-008).
- Native languages beyond `pt-BR` and the frequency list per target language (source and license) are picked
  per language when it is added.
- Grammar lessons (a rule with right and wrong examples, beyond the one-line usage note) would be a new
  content type; not planned yet.

- "Finishing the level" (BR-004) assumes 100% of cards reviewed once; the owner may want another percentage.
- Open-ended exam questions graded by AI are optional in the original spec. They stay out of the MVP until it is
  decided how an AI grade enters the 75% calculation.
