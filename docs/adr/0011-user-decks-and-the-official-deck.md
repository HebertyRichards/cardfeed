---
status: accepted
date: 2026-12-01
---

# ADR 0011: User decks, and the curriculum becomes the official deck

Narrows BR-001 ("only an admin creates or edits cards") to the official deck. ADR 0008 and ADR 0010 stand for how
the official deck is built.

## Context

The official track (BR-001) is admin-only, so learners can't study words they meet outside the app, and the
product can't grow content from its own users. ADR 0008 adds personal words, one private card at a time, which
doesn't cover a learner who wants to build a set (a series' slang, work vocabulary) or share it.

The word "curriculum" also stopped fitting: once learners have decks, the admin track is one more deck with
special rules, and two words for the same thing confuse docs, code and screens.

## Decision

- **One vocabulary:** a **deck** is a set of cards in one target language. The **official deck** is the old
  curriculum: admin-written, ordered by CEFR level (A1 to C2), shared by everyone, the only source of the level
  exam. A **user deck** is written by a learner and is **private** or **public**.
- **Private decks** are visible only to their owner (404 for anyone else). The AI review (BR-017) is advice.
- **Public decks** are visible to everyone, but every text passes moderation (BR-018) and every card the AI
  review (BR-017) before it shows; doubt goes to the admin queue.
- **Daily limit:** user deck cards count toward the same 5 new cards per day (BR-002). Reviews stay unlimited
  (BR-003).
- **Exam:** user deck cards never enter it and never count toward finishing a level (BR-004, BR-005).
- **SRS:** `srs_card_states` gets the `source` column ADR 0008 already planned, so `srs` keeps storing only ids
  and plain values.
- **Rename in code (step 4.1):** the `curriculum` module, schemas, routes, web code and messages move to the deck
  vocabulary. Table names keep their `curriculum_` prefix: Alembic autogenerate sees a table rename as drop plus
  create, which would lose data, and migrations are never written by hand.

## Alternatives

- **Keep learners on personal words only (ADR 0008):** no moderation needed, but no sets and no sharing.
- **Let learners edit the official deck:** fastest growth, but the exam stops being fair and catalog audio loses
  its one-time cost.
- **Keep the word "curriculum" for the official track:** no rename work, but two words for one concept in every
  doc and screen.

## Consequences

- Public decks bring user content to other learners, so moderation (ADR 0013) ships before or with them.
- The split of the daily 5 between official and user deck cards, deck limits per plan and user card audio are
  open questions in CONTEXT.md.
- Personal words (step 2.6) overlap with private decks; whether a saved word lands in a private deck is open.
- The database keeps `curriculum_*` table names under the new code names.
