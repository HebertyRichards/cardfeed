---
status: accepted (review step replaced by ADR 0010; the official track is the official deck and user decks are added by ADR 0011)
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
     ADR 0010 replaces the review of every card with checks, flags and a sample.
- **Languages are data, not code:** target languages and native languages are rows checked by the server, not an
  enum that needs a migration per language. A card has one front (target language) and one translation per
  native language. The MVP ships `en-US` → `pt-BR`.
- **Personal words:** a learner can save a word; the server asks the AI for the translation and example (after
  the prompt guard) and adds a private card to that learner's SRS. Personal cards never enter the exam, are never
  shared, and their AI cost is limited per plan.
- `srs` keeps only `card_id`, language and level as plain values, so it does not depend on how the curriculum
  stores content; personal cards add a `source` column to `srs_card_states` when that step lands.

## Alternatives

- **Keep the hand-written seed:** zero AI cost, but one person writes every card of every language; not a product.
- **Only personal words (no shared track):** no content to maintain, but the exam loses its meaning, catalog
  audio can't be shared and every word costs AI.
- **Buy a licensed CEFR word list:** better level mapping, but cost and license terms per language.

## Consequences

- One AI batch per language and level, paid once, plus admin review time before publishing.
- Frequency bands are not official CEFR lists; the exam stays fair because everyone gets the same track.
- Tests build their own cards; no fixture data in the repo pretends to be curriculum.
- Personal words need a limit rule before they ship (open question in CONTEXT.md).
- As built (step 1.8): the admin sends the list as JSON (`rank`, `word`), parsed from the CSV by the admin
  client, so the API takes no file uploads. Drafting runs 25 words per admin call instead of a background job.
  Learners read translations in `pt-BR` until the profile has a native language field.
- As built (steps 2.4 and 2.6): personal cards live in `srs` (`srs_personal_cards`, plus `source` on
  `srs_card_states`) rather than in a module of their own, because `srs` already serves the study queue and
  a separate module would need `srs` while `srs` needed it back. They are due the day they are saved, don't
  use one of the 5 new cards and are left out of `level_progress`; the daily limit is BR-019.
