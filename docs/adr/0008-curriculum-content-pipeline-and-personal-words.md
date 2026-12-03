---
status: accepted
date: 2026-12-01
---

# ADR 0008: Curriculum content from a pipeline, plus personal words

## Context

The curriculum (BR-001) started as a hand-written JSON seed: 50 `en-US` words per level, with the Portuguese
translation baked into the `back` field. That doesn't scale to the product goal (every language, learners with
different native languages), puts unreviewed content in the repo, and only covers a toy vocabulary.

Learners also want to save words they meet outside the app (a text, a video) and study them with the same SRS,
which a shared, admin-only track can't offer.

## Decision

Hybrid model:

- **Official track (BR-001 stays):** one ordered track per language and CEFR level, shared by everyone, and the
  only content the level exam (BR-004 to BR-006) draws from.
- **No vocabulary hand-written in the repo.** The track is built by an admin-run import:
  1. an openly licensed frequency word list per language gives the ordered headwords; frequency bands map to
     CEFR levels (an approximation, documented per language with the list's source and license);
  2. the AI drafts the translation into each supported native language, part of speech and example sentence;
  3. cards stay `draft` until an admin reviews and publishes them; learners only get published cards.
     The step 1.9 amendment below replaces the review of every card with checks, flags and a sample.
- **Languages are data, not code:** target languages and native languages are rows checked by the server, not an
  enum that needs a migration per language. A card has one front (target language) and one translation per
  native language. The MVP ships `en-US` → `pt-BR`.
- **Personal words:** a learner can save a word; the server asks the AI for the translation and example (after
  the prompt guard) and adds a private card to that learner's SRS. Personal cards never enter the exam, are never
  shared, and their AI cost is limited per plan.
- `srs` keeps only `card_id`, language and level as plain values, so it does not depend on how the curriculum
  stores content; personal cards add a `source` column to `srs_card_states` when that step lands.

## Rejected alternatives

- **Keep the hand-written seed.** Zero AI cost. But one person writes every card of every language; not a product.
- **Only personal words, no shared track.** No content to maintain. But the exam loses its meaning, catalog audio
  can't be shared and every word costs AI.
- **Buy a licensed CEFR word list.** Better level mapping. But a cost and license terms per language.

## Consequences

- One AI batch per language and level, paid once, plus admin review time before publishing.
- Frequency bands are not official CEFR lists; the exam stays fair because everyone gets the same track.
- Tests build their own cards; no fixture data in the repo pretends to be curriculum.
- Personal words need a limit rule before they ship (open decision in docs/PRD.md).

## Amendment (as built, step 1.8)

The admin sends the list as JSON (`rank`, `word`), parsed from the CSV by the admin client, so the API takes no
file uploads. Drafting runs 25 words per admin call instead of a background job. Learners read translations in
`pt-BR` until the profile has a native language field.

## Amendment (checked drafts and sampled admin review, step 1.9)

Accepted 2026-12-01. Replaces step 3 of the Decision (an admin reviews and publishes every card); the rest stands.

A track from A1 to C2 is 5,000 to 8,000 words per target language, multiplied by each native language, so one
person reviewing card by card is the bottleneck that decides when learners get content. Cards also grew: the word
now comes inside a translated sentence, with a usage note when the word has a trap (to be, to have, false
friends), which is more text to review per card. Drafting is translation and short writing, not reasoning, so it
does not need the main chat model.

- Drafting and checking use `LLM_DRAFT_MODEL`, a cheaper model set per deployment (falls back to `LLM_MODEL`).
  The client never picks it.
- Each fill call drafts 50 pending cards, then a second call asks the same cheap model to review the drafts. If
  either call fails, nothing is saved and the cards stay pending.
- A draft is **flagged** for an admin when any of these hold, checked in this order:
  1. a server check fails: the example doesn't contain the word, or any text has a link or markup;
  2. the AI says the word is an inflected form of another headword (`was` → `be`);
  3. the reviewing model objects or gives no verdict;
  4. it falls in a random 10% sample of the clean drafts, to measure how good the checks are.
- The admin publishes a level's unflagged, complete drafts in bulk, and looks at the flagged ones one by one:
  edit, publish (clears the flag) or drop (the word stays, so a later import skips it).
- Learners can report a published card. The card stays published and gets a `reported` flag for the admin. The
  report takes no free text and is limited to 20 a day per user.

Rejected alternatives:

- **Admin reviews every card (the Decision as first written).** Best quality. But publishing waits on hours of
  review per level and language.
- **Publish whatever passes the server checks, no human.** Fastest. But wrong translations reach learners until
  someone reports them, and nothing measures how often that happens.
- **Main model for drafting.** Maybe fewer mistakes. But several times the cost per card, for a task the cheap
  model plus a review pass handles.

Consequences:

- Admin time scales with the flagged share, not the track size; the sample rate shows whether the checks can be
  trusted, and is a constant to tune.
- Two cheap AI calls per 50 cards instead of one expensive call per 25.
- A wrong card that passes every check can reach learners; the report button and the sample are the safety net.
- Grammar beyond a one-line usage note (full lessons with right and wrong examples) is not covered; it would be a
  new content type.

## Amendment (as built, steps 2.4 and 2.6)

Personal cards live in `srs` (`srs_personal_cards`, plus `source` on `srs_card_states`) rather than in a module of
their own, because `srs` already serves the study queue and a separate module would need `srs` while `srs` needed
it back. They are due the day they are saved, don't use one of the 5 new cards and are left out of
`level_progress`; the daily limit is BR-019.

## Amendment (user decks; the curriculum becomes the official deck, step 4.1)

Accepted 2026-12-01. Narrows BR-001 ("only an admin creates or edits cards") to the official deck. The Decision
and the step 1.9 amendment still describe how the official deck is built.

The official track is admin-only, so learners can't study words they meet outside the app, and the product can't
grow content from its own users. Personal words add one private card at a time, which doesn't cover a learner who
wants to build a set (a series' slang, work vocabulary) or share it. The word "curriculum" also stopped fitting:
once learners have decks, the admin track is one more deck with special rules, and two words for the same thing
confuse docs, code and screens.

- **One vocabulary:** a **deck** is a set of cards in one target language. The **official deck** is the old
  curriculum: admin-written, ordered by CEFR level (A1 to C2), shared by everyone, the only source of the level
  exam. A **user deck** is written by a learner and is **private** or **public**.
- **Product rules** (requirements in docs/PRD.md): a private deck is visible only to its owner (404 for anyone
  else) and the AI review is advice (BR-016, BR-017). A public deck is visible to everyone, but every text passes
  moderation (BR-018) and every card the AI review (BR-017) before it shows; doubt goes to the admin queue. User
  deck cards count toward the same 5 new cards per day (BR-002), reviews stay unlimited (BR-003), and they never
  enter the exam or count toward finishing a level (BR-004, BR-005).
- **SRS:** user deck cards use the `source` column on `srs_card_states` that the Decision planned and steps 2.4
  and 2.6 added, so `srs` keeps storing only ids and plain values.
- **Rename in code (step 4.1):** the `curriculum` module, schemas, routes, web code and messages move to the deck
  vocabulary. Table names keep their `curriculum_` prefix: Alembic autogenerate sees a table rename as drop plus
  create, which would lose data, and migrations are never written by hand.

Rejected alternatives:

- **Keep learners on personal words only.** No moderation needed. But no sets and no sharing.
- **Let learners edit the official deck.** Fastest growth. But the exam stops being fair and catalog audio loses
  its one-time cost.
- **Keep the word "curriculum" for the official track.** No rename work. But two words for one concept in every
  doc and screen.

Consequences:

- Public decks bring user content to other learners, so moderation (ADR 0013) ships before or with them.
- The split of the daily 5 between official and user deck cards, deck limits per plan and user card audio are
  open decisions in docs/PRD.md.
- Personal words (step 2.6) overlap with private decks; whether a saved word lands in a private deck is open.
- The database keeps `curriculum_*` table names under the new code names.

## Amendment (keep `curriculum` as the code name; step 4.1 dropped)

Accepted 2026-12-02. Replaces the "Rename in code (step 4.1)" bullet of the user decks amendment and moves "keep
the word curriculum" from rejected to chosen; the rest of that amendment stands.

The rename was sized before starting: 47 API files and 30 web files, tRPC procedure names, e2e mocks and tests,
for a change of words only. The tables would keep their `curriculum_` prefix anyway, so the code would mix both
names whatever we did, and every open branch touching the module would conflict with it.

- The code keeps `curriculum` for the official deck: module, schemas, routes (`/curriculum`), tRPC procedures and
  tables. In code, `curriculum` means the official deck and nothing else.
- **Official deck** stays the product word in screens, messages and docs.
- User decks live in their own module, `apps/api/app/modules/decks/`, with `deck_` tables.

Rejected alternatives:

- **Rename now, in one mechanical commit.** One vocabulary everywhere but the tables. Large diffs and merge
  conflicts with parallel work, for no change in behavior.
- **Rename at the end of phase 4.** Same cost, plus the new deck code to rename.

Consequences:

- One mapping to remember: `curriculum` (code) = official deck (product); the glossary says so.
- Step 4.1 leaves the release plan, and the open decision on the route prefix goes with it.

## Amendment (as built, step 4.2)

- User decks live in `apps/api/app/modules/decks/` (`deck_decks`, `deck_cards`). Saved words became cards of a
  per-language **saved-words deck** there (`kind = words`); `srs_personal_cards` is gone, and the step 2.6 rules
  (due at once, no slot of the daily 5, never in the exam, BR-019 limit) are unchanged.
- The SRS keeps the source `personal` on `srs_card_states` for every user deck card, saved word or not, instead
  of a new `deck` value: the feed and the web schemas already read `personal`, so a new value would have broken
  both for no change in behavior. `srs` asks `decks` for the content; `decks` never imports `srs` and gets
  `srs.service.forget` passed in to drop study states when it deletes cards, in the same transaction.
- The split of the daily 5 (open decision D-04) was settled as at most 2 user deck cards while the level has
  official cards left (`DECK_NEW_PER_DAY` in `apps/api/app/modules/srs/service.py`), all 5 otherwise. Rejected:
  a separate allowance on top of the 5, which breaks the pace BR-002 exists for; and no cap, which lets a large
  deck crowd out the official track and delay the exam.
