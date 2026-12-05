# CONTEXT

cardfeed is a spaced-repetition (SRS) language app that looks like a social network. Each day's cards show up as
posts in a feed and reviews run as stories. Everyone on the same language and CEFR level studies the same
official deck, and moving up a level requires passing an exam. Learners also write their own decks, private or
public; public ones pass an AI review and moderation before anyone sees them. Plans (Free, VIP, pause) are
modeled from the start so the app can become a paid product without a rewrite.

This file is the shared vocabulary for docs, code, screens and conversations. Each entry says what a term is,
picks one canonical word per concept and lists the words to avoid. Rules are requirements in
[docs/PRD.md](docs/PRD.md) (BR-xxx) and decisions are in [docs/adr/](docs/adr/); entries point to them by ID and
never define a limit or number here. When the code or the team's usage differs from an entry, correct the entry
in the same change.

## Language

### Study

**Learner**:
A person who studies in the app: a user with the `user` role (`Role` in `apps/api/app/modules/auth/models.py`).
Docs and screens say learner; code says `user`.
_Avoid_: student (sounds like a school enrollment), member (implies a membership plan).

**Card**:
A study unit in a deck: the word in the target language shown inside an example sentence, with the translation
of both into the learner's native language, an optional usage note and audio. In code the word is `front`, its
translation `back`, the sentence `example` and its translation `example_back` (`Card` and `CardTranslation` in
`apps/api/app/modules/curriculum/models.py`; one translation row per native language).
_Avoid_: flashcard (the product is not a flip-card app), note (taken by the usage note).

**Usage note**:
A one-line hint on a card when the word has a trap (a false friend, a fixed preposition), stored per native
language as `usage_note`. It is not a grammar lesson.
_Avoid_: tip, explanation.

**Card status**:
Where an official deck card is in the content pipeline (`CardStatus`): `pending` (imported word, no content
yet), `draft` (content drafted, waiting for an admin), `published` (learners and the exam see it) or `dropped`
(never shown, kept so a later import skips the word). Learners only ever see `published` cards (BR-001).
`pending` here means "no content yet"; for user deck text (BR-017, BR-018) the docs also use `pending` for "not
yet cleared by the AI review or moderation". Say which one you mean.
_Avoid_: state (taken by the card state), live (say published).

**Flag**:
A mark on an official deck card that an admin must look at, with the reason (`CardFlag`): `check` (failed a
server check), `ai_review` (the reviewing model objected or gave no verdict), `inflected` (an inflected form of
another headword), `sample` (picked in the random sample of clean drafts) or `reported` (a learner reported the
published card). A flag is separate from the status: a flagged card keeps its status and bulk publishing skips it
(ADR 0008).
_Avoid_: report (a report is one way a card gets flagged), issue.

**Report**:
A learner's signal that a published official deck card is wrong. It sets the flag `reported`, takes no free text
and leaves the card published (`report` in `apps/api/app/modules/curriculum/service.py`). It is not an appeal.
_Avoid_: complaint, appeal (an appeal contests a moderation block on the author's own text).

**Deck**:
A set of cards in one target language: either the official deck or a user deck.
_Avoid_: curriculum (the code name of the official deck, never a product word), course (implies lessons
and a syllabus).

**Official deck**:
The admin-written, ordered track of cards for one target language, split by CEFR level, shared by every learner
and the only source of the level exam (BR-001, ADR 0008). Its code still lives in
`apps/api/app/modules/curriculum/` with `/curriculum` routes and `curriculum_*` tables, and keeps that name
(ADR 0008). In `srs` its cards have the source `official`.
_Avoid_: curriculum, official track, catalog (catalog is the audio of this deck, not the deck).

**User deck**:
A deck written by a learner, either **private** (only the owner sees it; anyone else gets 404) or **public**
(everyone sees it, each text only after the AI review and moderation) (BR-016, ADR 0008). In code
(`apps/api/app/modules/decks/`) the decks a learner writes have `kind = custom`; the **saved-words deck** has
`kind = words`. Public decks come with step 4.3.
_Avoid_: custom deck, personal deck (confused with personal words), community deck.

**Personal word**:
A word a learner saves; the AI drafts it, after the prompt guard, into a card of that learner's **saved-words
deck** for the language (ADR 0008, BR-016, BR-019). The route helper is `add_word` and the AI usage feature is
`word`. It never reaches other learners or the exam and doesn't take a slot of the daily new cards. Its card
state has the source `personal`, like every user deck card.
_Avoid_: saved word, vocabulary item, user card.

**Target language** and **native language**:
The language a learner studies and the language translations are written in. Both are rows of `Language`
(`curriculum_languages`) with a `target` and a `native` flag, not an enum. A code such as `en-US` identifies the
language row, not a register or variety of a card.
_Avoid_: source language (taken by several `source` columns), mother tongue.

**Frequency list**:
The openly licensed word list, with its source and license, that the official deck of a target language is
imported from (`WordSource`, `curriculum_word_sources`). Each word has a `rank`; a **level band** maps a rank
range to a level (`LevelBand`, `max_rank`) (ADR 0008).
_Avoid_: dictionary, word bank.

**Draft**:
The AI-written content of an official deck card (part of speech, translation, example and its translation,
usage note), produced by `fill_drafts` with the draft model (`llm_draft_model`) and waiting for an admin in the
`draft` status (ADR 0008).
_Avoid_: suggestion (the AI review's proposed fix on a user deck card).

**Level**:
A CEFR level (A1 to C2) of a language (`Level` enum, DB enum `cefr_level`). Each learner has one current level
per language (`Progress`, table `srs_progress`), set by the placement test or changed by a passing attempt.
_Avoid_: stage, grade (taken by the review answer), tier (taken by the plan tier).

**Card state**:
One learner's SRS record for one card in their study: when it was released, its `due_at`, interval, ease,
repetitions, lapses and last review (`CardState`, `srs_card_states`). Its `source` says whether the card is
`official` or `personal` (`CardSource`); user deck cards join through the same column (step 4.2).
_Avoid_: progress (taken by the level record), status (taken by the card status).

**Local day**:
A calendar day in the learner's profile time zone, from 00:00 to 00:00 (`day_window` in
`apps/api/app/modules/srs/service.py`). Every daily limit and every due date counts in local days (BR-009).
_Avoid_: 24 hours, today's date from the client.

**Released card**:
A card that entered a learner's study on a local day (`released_on` on the card state). A **new card** is a
released card that was never reviewed (`last_reviewed_at` is empty); it stays new until answered and does not
free a slot of the daily limit (BR-002).
_Avoid_: unlocked card (unlock is used for the exam), seen card.

**Due**:
A card is due once its `due_at` has passed; `due_at` is always 00:00 of a local day, so a due card shows up all
day. Due cards that were already reviewed form the day's review queue (BR-003).
_Avoid_: overdue (a due card is not late), scheduled.

**Review**:
Studying again an already-seen card that is due, answered `again` or `good` (the `grade` field in
`apps/api/app/modules/srs/schemas.py`; `review` in the srs service). The server computes the next `due_at`.
_Avoid_: replay (replay only plays the audio again), AI review (a language check of card content), revision.

**Feed**:
The screen that shows the day's new cards as **posts**. The `feed` API module, despite its name, holds the tutor
thread, not the list of new cards (that comes from `srs` `today`).
_Avoid_: timeline, wall.

**Story**:
The full-screen, one-card-per-screen format in which reviews run on the web. It is a screen format, not a
domain object.
_Avoid_: slide, reel.

### Exam

**Level exam**:
The exam that, when passed, promotes the learner to the next level of a language (BR-004 to BR-006). It unlocks
once the learner has finished the level; there is no exam after C2. Lives in `apps/api/app/modules/exams/`.
_Avoid_: quiz, test (both suggest something optional or ungraded).

**Finishing a level**:
Every published official deck card of the current level has been released and reviewed at least once
(`level_progress` in the srs service). User deck cards and personal words never count (BR-004). Until then the
exam answers `EXAM_LOCKED`.
_Avoid_: completing the level, level done.

**Placement test**:
The one-time test that sets a learner's starting level in a language, taken while still at A1 and before any
level exam attempt (BR-022, ADR 0016). It runs in **blocks** of 10 questions, one per level from A1 up, each
with its own deadline and one submission; it ends at the first block below the pass mark, and that block's
level is where the learner starts (C2 after passing the C2 block). It never moves a level down. Lives in
`apps/api/app/modules/exams/` with the level exam.
_Avoid_: level test, diagnostic, onboarding quiz ("quiz" and "test" alone suggest something ungraded), level
exam (that one promotes by one level after finishing it).

**Attempt**:
One run of the level exam: questions drawn by the server, stored as a snapshot with a deadline (`expires_at`),
and at most one submission (`Attempt`, `exam_attempts`). An **open attempt** has no submission and has not
expired. A **submission** holds the answers, `score_percent` and `passed` (`Submission`, `exam_submissions`).
_Avoid_: try, session (taken by the login session).

**Pass** and **fail**:
A submission passes when its score reaches the pass mark set in BR-005; otherwise it fails. An attempt left to
expire counts as a fail (BR-006). A pass and the promotion (`srs.service.promote`) happen in one transaction.
_Avoid_: approve, grade (taken by the review answer).

**Exam cooldown**:
The wait after a failed attempt before a new one can start (`COOLDOWN` and `_retry_at` in
`apps/api/app/modules/exams/service.py`; error `EXAM_COOLDOWN`) (BR-006). Not the same as the exam lock (level
not finished) or the pause cooldown (`PAUSE_COOLDOWN` in billing, the wait before a new pause).
_Avoid_: lockout, ban, retry delay.

### AI

**Tutor thread**:
A learner's private conversation with the AI tutor about one card in their study. A "comment" on a card opens it
on the web; nobody else sees it. Each message is a `TutorMessage` (`feed_tutor_messages`) with the author
`learner` or `tutor` (`apps/api/app/modules/feed/`). The code also calls it chat (`CHAT_PER_DAY`, the `chat:`
rate-limit key), which collides with `ChatModel`, the client for any text model call.
_Avoid_: chat room, comments section (both imply other people take part), chat (say tutor thread).

**Prompt guard**:
The check every learner text passes before it reaches a model: it normalizes the text, caps its length and
refuses known attempts to rewrite the instructions, answering `PROMPT_REJECTED` (`clean_text` and `clean_word`
in `apps/api/app/modules/ai_audio/guard.py`, ADR 0003). It is a speed bump, not the security boundary: learner
text also only ever goes as `role: "user"`.
_Avoid_: filter, moderation (moderation checks safety of text shown to others).

**AI text limit**:
How many tutor messages, personal words and deck card reviews a learner can use per local day, per plan
(BR-019; `CHAT_PER_DAY`, `WORDS_PER_DAY` and `REVIEWS_PER_DAY`, error `AI_LIMIT_REACHED`). It counts text calls
only and is separate from the audio quota.
_Avoid_: quota (the quota is audio only), credits.

**AI usage**:
The record of one billed model call for a learner: feature (`tutor`, `word`, `speech` or `deck_review`), plan,
model, tokens and cost, never the text (`AIUsage`, `ai_usage_logs`, `AIFeature` in
`apps/api/app/modules/ai_audio/models.py`). Admins read it (BR-021).
_Avoid_: AI log (sounds like it holds the conversation), spend.

**AI review**:
A model's language check of card content, always untrusted output that can flag or hide a card but never publish
one. Two different checks share the name: the self-review of official deck drafts, which sets the flag
`ai_review` (ADR 0008), and the review of user deck cards against their declared register and variety (BR-017,
ADR 0012, `apps/api/app/modules/decks/review.py`). Name which one when it matters.
_Avoid_: review (that is the SRS step), moderation (moderation checks safety, not language), proofreading.

**Verdict**:
The outcome of an AI review of a user deck card: `ok`, `likely_error` or `unsure`, with the register the model
detects and, when it disagrees, a **suggestion** with a reason (BR-017). Advice on a private deck, a reason to
flag on a public one.
_Avoid_: score, grade.

**Register**:
The style a card's text is written in: `formal`, `neutral`, `informal`, `slang` or `vulgar`, declared by the
author of a user deck card and checked by the AI review (BR-017). Learners see it as a label on the card
(`Register` in `apps/api/app/modules/decks/models.py`).
_Avoid_: tone, level (level is CEFR).

**Variety**:
The regional form a user deck card is written in, such as `en-US` or `en-GB`, declared with the register
(BR-017). It qualifies one card; the language code of the target language row identifies the language
studied.
_Avoid_: dialect, locale (locale is the interface language).

**Moderation**:
The external check that blocks insults, harassment and other harmful text before it is shown to other users
(BR-018, ADR 0013), in `apps/api/app/modules/moderation/`. A blocked text shows the category, not the score.
Each public text has a **public state**: `pending` (not checked yet, or the check failed), `listed` (visible),
`flagged` (waiting for an admin) or `blocked`.
_Avoid_: review (review is the SRS step, and the AI review checks language, not safety), filter, censorship.

**Appeal**:
The author's single request to reconsider a text that moderation blocked; it goes to the admin queue (BR-018).
_Avoid_: report (a report is a learner flagging someone else's official card), dispute.

**I disagree**:
The author's mark on an AI review verdict of their own deck card; an admin sees it next to a flagged card
(BR-017). In code it is a dispute (`review_disputed`). It is not an appeal: an appeal contests a moderation block.
_Avoid_: appeal, complaint.

**Admin queue**:
The list of items waiting for an admin: flagged official deck cards, and public deck cards the AI review flagged
or sampled plus blocked texts whose author appealed (`GET /admin/decks/queue`, BR-017, BR-018). An admin's
decision on a public text is final.
_Avoid_: inbox, backlog (taken by `docs/backlog.md`).

### Audio and quota

**Audio asset**:
One stored audio file in the private bucket, played by `audio_asset_id` through a short-lived URL
(`AudioAsset`, `audio_assets` in `apps/api/app/modules/ai_audio/models.py`; ADR 0014). An asset with no owner is
catalog audio; one with an owner is dynamic audio. The client never sends an audio URL.
_Avoid_: audio URL (the URL expires, the asset id stays), file, clip.

**Catalog audio**:
Audio of an official deck card (the word and the example), generated once and served to everyone, so it never
uses quota (BR-007). An admin fills it per language and level (`fill_catalog` in
`apps/api/app/modules/ai_audio/voice.py`); the card keeps `audio_asset_id` and `example_audio_asset_id`.
_Avoid_: static audio, AI audio (ambiguous: dynamic audio also comes from AI).

**Dynamic audio**:
Audio generated for one learner on demand; it uses quota (BR-008). Today it is the spoken version of a tutor
reply (`tutor_audio`), made once per message; a reply too long to speak is first summarized by the text model
(AI usage feature `speech`).
_Avoid_: "AI audio" (ambiguous: catalog audio also comes from AI), TTS (the voice engine, not the product
concept).

**Quota**:
How many dynamic audios the learner can still generate in the current cycle: a local day on VIP, a week starting
on `free_reset_weekday` on Free (BR-008, ADR 0007). Each generation takes one **unit** (a `Ticket`, logged in
`audio_usage_logs`), given back if the audio fails (`take` and `give_back` in
`apps/api/app/modules/quota/service.py`).
_Avoid_: credits (credits are only the promotional ones), AI limit (that is the text limit), allowance.

**Promo credit**:
A promotional audio unit an admin grants, kept in its own balance with an expiry (`promo_audio_credits` and
`promo_expires_at` on `QuotaAccount`) and spent only after the quota is used up (`AudioSource.promo`) (BR-008,
BR-021).
_Avoid_: bonus quota, extra quota (the base quota never grows).

### Accounts and plans

**Admin**:
A user with the `admin` role; only admins reach `/admin` and write the official deck (`AdminUser` in
`apps/api/app/modules/auth/service.py`; BR-021).
_Avoid_: moderator (moderation is an external model), staff.

**Verified user**:
A user whose email is confirmed (`email_verified_at`), either by the emailed link or by Google sign-in
(`VerifiedUser`; BR-013). AI and plan features need it. The **canonical email** (`canonical_email`) is the
normalized address that keeps one person from opening several accounts.
_Avoid_: confirmed user, active user (taken by `ActiveUser`).

**Session**:
An opaque login token kept in Redis by hash with a TTL (ADR 0005; `create_session`, `revoke_all_sessions`).
_Avoid_: JWT, cookie (the cookie only carries it to the BFF).

**Time zone**:
The IANA zone on the learner's profile (`time_zone`, e.g. `America/Sao_Paulo`) that defines the local day
(BR-009; `change_time_zone`).
_Avoid_: locale, the browser's time zone (the server never reads the time zone or date from a request).

**Subscription**:
A user's stored plan: plan tier, subscription status and the end of the paid period (`current_period_end`)
(`Subscription`, `billing_subscriptions` in `apps/api/app/modules/billing/models.py`; BR-015). No row means Free
and active. Only `billing` writes it.
_Avoid_: membership.

**Plan tier**:
`free` or `vip` (`PlanTier`). Code and docs also say "plan" for the tier (`plan` on `Entitlement`, AI usage and
audio usage rows).
_Avoid_: premium, pro, level (level is CEFR).

**Subscription status**:
`active`, `paused`, `canceled` (VIP kept until `current_period_end`, then expired) or `expired` (a VIP period ran
out; Free from then on) (`SubscriptionStatus`; BR-012, BR-015).
_Avoid_: state (taken by the card state and account state), cancelled (the code spells it `canceled`).

**Entitlement**:
The plan tier and status a user effectively has right now, computed from the subscription: a VIP whose period
ended counts as Free `expired` even before the daily job writes it (`Entitlement` and `entitlement` in
`apps/api/app/modules/billing/service.py`, cached under `user:{id}:entitlement`). Every limit reads the
entitlement, never the raw subscription row.
_Avoid_: plan (say plan tier for the stored value), access.

**Active user**:
A signed-in user whose account is not paused: the `ActiveUser` and `ActiveVerifiedUser` dependencies that guard
study, exam and AI routes (BR-010). It is not the `active` subscription status: a canceled VIP is an active user,
and a paused account fails both. The quota module reads the same fact as `AccountState(plan, paused)`.
_Avoid_: active subscription (a different thing), enabled.

**Pause**:
The `paused` state of a VIP subscription, with the account frozen (BR-010). Each pause is a `Pause` row
(`billing_pauses`) with `paused_at`, `pause_terms_accepted_at`, `min_resume_at`, `max_resume_at` and
`resumed_at`; at most one is open per user.
_Avoid_: suspension (suspension would be a penalty), freeze (say paused; frozen describes the account during a
pause), hold.

**Resume**:
Ending a pause, by the learner after `min_resume_at` or automatically at `max_resume_at` (**auto-resume**, in
`resume` and the daily job in `apps/api/app/modules/billing/job.py`). On resume every `due_at` and
`current_period_end` moves forward by the **frozen time**, the exact span from `paused_at` to the resume
(`srs.service.shift_due`).
_Avoid_: unpause, reactivate.

**Plan transition**:
A change of plan tier or status through `billing`: `grant_vip` (to VIP or a renewal), `cancel` (VIP until the
period end), `revoke` (VIP ends at once, and an open pause with it) and the daily expiry (BR-012). Cancel and
revoke are not synonyms.
_Avoid_: upgrade or downgrade (they hide which transition), plan switch.

**Courtesy**:
VIP days an admin grants by hand, with a reason, outside any payment (BR-021; `grant_courtesy`). Ending a
courtesy is logged as `courtesy_ended` but runs `billing.revoke`, which ends VIP whatever its origin.
_Avoid_: gift, bonus (both suggest a learner-facing promotion), trial.

**Admin action log**:
The record of every courtesy, promo grant, changelog change and public deck text decision, with the admin, the
target and the reason,
written in the same transaction as the change (`AdminAction`, `admin_actions`, `ActionKind` in
`apps/api/app/modules/admin/models.py`; BR-021).
_Avoid_: audit log (AI usage is a separate log), history.

**Changelog**:
The "what's new" notes an admin writes and publishes to learners; learners see only published entries
(`ChangelogEntry`, `changelog_entries`; BR-021).
_Avoid_: release notes (implies the repo's releases), news.

## Relationships

- The **official deck** of a target language has many **Cards**, each in one **Level** and with one translation
  per **native language**. A **user deck** has many **Cards** and one owner.
- A **frequency list** feeds the official deck; **level bands** place its words in levels; the AI writes
  **drafts**, which an admin publishes or the server **flags**.
- A **personal word** is one private **Card** in its learner's saved-words deck, one such deck per language.
- A learner has one current **Level** per language and one **card state** (`due_at`) per **released card**,
  whatever its source.
- A **Level exam** has many **Attempts**; each attempt has at most one **submission**; a passing **Attempt**
  changes the learner's **Level**.
- A learner has at most one **placement test** per language; its **blocks** run from A1 up, and when it finishes
  it sets the learner's starting **Level** in the same step.
- A **Card** of the official deck has up to two **catalog audio** assets (word and example). A **tutor thread**
  belongs to one learner and one card; each tutor reply can have one **dynamic audio** asset.
- The **entitlement** (from the **Subscription**) sets the **Quota** for **Dynamic audio** and the **AI text
  limit**; **Catalog audio** never goes through the quota, and **promo credits** are spent only after it.
- A **Subscription** has many **Pauses** over time, at most one open; a **pause** blocks the learner from being
  an **active user** until it **resumes**.
- Every **courtesy**, promo grant and **changelog** change writes one **admin action log** row.
- A public **user deck** card passes the **AI review** and **moderation** before it shows; a blocked text can
  have one **appeal**, and flagged cards and appeals land in the **admin queue**.
