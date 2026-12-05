---
status: proposed
date: 2026-12-05
---

# ADR 0016: Placement test in level blocks drawn from the official deck

## Context

Every learner starts at A1: the level row is created at the first level the first time the learner opens a
language (`current_level` in `apps/api/app/modules/srs/service.py`), and only a passing level exam moves it
(BR-005). A learner who already reads B1 English has to go through every A1 and A2 card and two exams, each
unlocked only after every card of the level was reviewed (BR-004), before seeing a card at their level.

The obvious fix, letting the learner pick a level, breaks goal 2 of docs/PRD.md: a level is moved only by a
server-graded proof. Reusing the level exam to jump fails too: it unlocks only after finishing the level and waits
12 hours after a fail (BR-004, BR-006), so a B2 learner would still need days. The levels are frequency bands of
the official deck, not official CEFR lists (ADR 0008), so the only fair measure is the same deck the exam uses.

## Decision

Add a placement test to the `exams` module (BR-022):

- **Blocks per level, adaptive.** Draw 10 questions from the published official deck cards of A1, using the
  level exam's question builder (`_question` in `apps/api/app/modules/exams/service.py`: `meaning`, `reverse`,
  `cloze`, 3 distractors from the same level). A block passes at `PASS_PERCENT` (75.0, so 8 of 10). On a pass,
  draw the next level's block; on a fail, or after the C2 block, finish. The starting level is the failed block's
  level, or C2. Draw a block only when the learner reaches it, so an early stop reads no more cards. A level with
  fewer than 10 published cards finishes the test at that level.
- **Own table.** Store the test in a new `exam_placements` table owned by `exams`: one row per user and language
  (`UNIQUE (user_id, language)` makes it one test per language), with the snapshot of each block's questions and
  key (never sent out), the open block's level and `expires_at` (15 minutes), the starting level and when it
  finished. Grade a block by claiming it with a conditional update on its open state, so of two concurrent
  submissions exactly one is graded.
- **Starting level in the same transaction.** A new `srs` service function sets the level from A1 to the result
  without committing, or creates the level row at the result when the learner has none yet; `exams` commits it
  together with the finished test. It refuses a learner who is no longer at A1, so the test never moves a level
  down and never races a promotion. `promote` stays the level exam's only path.
- **Eligibility on the server.** The test is available while the learner is at A1, has no row in
  `exam_attempts` for the language and has not finished a placement. Routes sit behind `ActiveUser`, and the
  open-attempt check that blocks a pause also counts an open placement block (BR-010).
- **Screen.** The web shows the test as the first screen of a language with no released card, with a skip that
  starts at A1, one block at a time with an "I don't know" choice (sent as unanswered, so wrong), and a result
  that names the starting level and lists the missed words of the levels below.

## Alternatives

- **Calibrated adaptive test (item response theory).** Each card gets a difficulty from real answers and the test
  picks the next question by the current estimate, measuring with fewer questions. Switch when enough placements
  and exam answers exist to calibrate card difficulty per level; switching costs a difficulty model, a new
  stopping rule and a change to BR-022's acceptance criteria, but not the table's purpose.
- **Listening questions from catalog audio.** Adds a skill the text questions miss. Switch when every level of a
  language has catalog audio filled (BR-007); it costs a new question kind in the shared builder, used by the
  level exam too.

## Rejected alternatives

- **Self-declared starting level.** One tap, no test to build. A level nobody proved goes against goal 2 and lets
  a learner skip the content the exam is fair about.
- **Reusing the level exam to jump levels.** No new code. It unlocks only after finishing the level and waits 12
  hours between fails (BR-004, BR-006); relaxing either weakens a rule that must never break.
- **Reusing `exam_attempts` with a kind column.** One table fewer. The cooldown, the newest-attempt check and the
  open-attempt check would each need a kind filter, and a placement row could block or reopen a level exam
  (BR-005, BR-006) by mistake.
- **Fixed length for everyone (30 or 60 questions).** One request, simpler screen. A beginner answers dozens of
  questions above their level, and 5 questions per level measure worse than a block of 10.
- **AI conversation to estimate the level.** Feels natural and tests production. AI cost for every new learner, a
  result nobody can reproduce, and AI output must never grant anything (ADR 0003).
- **Retaking the placement test.** Forgives a bad day. It turns into trial and error until the blocks are
  memorized (the reason for BR-006); after the test, the level exam moves the level.

## Consequences

- It measures recognition of the deck's frequency bands, not speaking or grammar: "starts at B1" means "knew the
  A1 and A2 words". A learner placed too high fails the first level exam questions they don't know; watch the share
  of placed learners who fail their first exam at the starting level.
- Cards of the levels below the start are never released, so words missed there are only listed in the result.
  Studying them is deferred in docs/PRD.md until it has a rule for the daily 5 (BR-002).
- Failures land low: an expired block, an abandoned test or a thin deck finishes at a lower level, and a database
  error leaves the learner at A1 with the test still available. Nothing places a learner above what they passed.
- Guessing does not place anyone higher in practice: with 4 options, 8 of 10 by chance is about 0.04% per block.
- One more table and a level write outside `promote`; the "levels change only through a server-graded test" metric
  in docs/PRD.md counts finished placements as a valid source.
- No AI call and no quota: questions come from published cards already cached for the exam.
