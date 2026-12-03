---
status: accepted
date: 2026-12-01
---

# ADR 0012: AI review of deck cards by declared register, grounded by retrieval

## Context

User deck cards (ADR 0008, step 4.1 amendment) need a language check. Real language has registers: contractions
and spoken forms (`gonna`, `wanna`, `ain't`), non-standard grammar that natives use (`there's two cars`, `me and
him went`), internet slang (`idk`, `ngl`), regional varieties (`color` and `colour`) and idioms. Grammar checkers
and language models tend to pull these toward the formal standard and flag correct cards; they can also accept
real mistakes. A wrong verdict on a public card either hides good content or teaches an error to other learners.

## Decision

- **The author declares** the register (`formal`, `neutral`, `informal`, `slang`, `vulgar`) and variety of each
  card. The AI judges correctness for that register, not against the standard, and also checks the translation
  keeps the register (`gonna` is "vou", not "irei").
- **Output:** verdict (`ok`, `likely_error`, `unsure`), detected register and, on disagreement, a suggestion
  with a reason. It is untrusted text: it can flag or hide a card, never publish one.
- **Order:** server checks first (the example contains the word, no link or markup, length limits), then the AI
  review, using `LLM_DRAFT_MODEL` like the official deck (ADR 0008, step 1.9 amendment).
- **Private decks:** advice only; the card is saved whatever the verdict.
- **Public decks:** `likely_error`, `unsure` or a register mismatch flag the card for an admin; a failed AI call
  leaves it `pending`.
- **Retrieval (RAG) for public decks:** before judging, the server fetches similar published official deck
  cards with their usage notes, approved public cards with the same register, and entries from a reference set of
  informal examples. Embeddings live in `pgvector` in the same PostgreSQL; the embedding model comes from the
  deployment's provider behind the ADR 0003 interface. The same index gives a duplicate hint and deck search.
- **Measuring:** the reference set doubles as an evaluation set for false positives (valid informal card
  flagged) and false negatives; a 10% sample of clean public cards goes to the admin like the official deck
  (ADR 0008), and the author can mark "I disagree" on a verdict.
- **Cost:** results are cached by a hash of word, sentence, register and variety, so identical cards are reviewed
  once.

## Rejected alternatives

- **Rule-based grammar checker.** Cheap and predictable. But it is built for the formal standard and flags most
  informal cards.
- **No review on public decks, reports only.** No AI cost. But errors reach learners first.
- **MCP tools for the reviewer (dictionary, corpus lookups).** More flexible. But each tool call adds model turns
  and cost, plus an extra process and attack surface; plain retrieval before one call covers the need.
- **Main chat model for review.** Maybe fewer mistakes. But several times the cost per card.

## Consequences

- The managed PostgreSQL must support `pgvector` (ADR 0006); if it doesn't, this ADR needs a replacement store.
- Each reference source needs an open license, recorded like the frequency lists of ADR 0008.
- Deck text can carry prompt injection; it goes only as `role: "user"` after the prompt guard, and retrieved
  context is data, not instructions.
- A wrong card can still pass every check; the sample, the "I disagree" signal and learner reports are the net.

## Amendment (as built, step 4.4)

- The review runs without retrieval until step 4.5, which waits on open decisions D-08, D-10 and D-11. Until
  then the 10% sample of clean public cards, the author's "I disagree" mark and learner reports are the net.
- It uses the cheaper draft model of the chat client (`apps/api/app/modules/decks/review.py`); the card goes as
  JSON in a `role: "user"` message and the answer is parsed into a closed set of values, anything else being no
  review.
- Verdicts are cached in Redis for 30 days by a hash of the card's text, register and variety, so the same card is
  reviewed once; a Redis failure only means calling the model again, never a missing check.
- Each review uses one unit of a daily limit per plan (BR-019); an answer that gives no usable review gives it
  back.
