---
status: accepted
date: 2026-12-01
---

# ADR 0010: Checked AI drafts with sampled admin review

Replaces the "every card is reviewed by an admin" part of ADR 0008; the rest of ADR 0008 stands.

## Context

ADR 0008 has an admin review and publish every card. A track from A1 to C2 is 5,000 to 8,000 words per
target language, multiplied by each native language, so one person reviewing card by card is the bottleneck
that decides when learners get content. Cards also grew: the word now comes inside a translated sentence, with a
usage note when the word has a trap (to be, to have, false friends), which is more text to review per card.

Drafting is translation and short writing, not reasoning, so it does not need the main chat model.

## Decision

- Drafting and checking use `LLM_DRAFT_MODEL`, a cheaper model set per deployment (falls back to `LLM_MODEL`).
  The client never picks it.
- Each fill call drafts 50 pending cards, then a second call asks the same cheap model to review the drafts.
  If either call fails, nothing is saved and the cards stay pending.
- A draft is **flagged** for an admin when any of these hold, checked in this order:
  1. a server check fails: the example doesn't contain the word, or any text has a link or markup;
  2. the AI says the word is an inflected form of another headword (`was` → `be`);
  3. the reviewing model objects or gives no verdict;
  4. it falls in a random 10% sample of the clean drafts, to measure how good the checks are.
- The admin publishes a level's unflagged, complete drafts in bulk, and looks at the flagged ones one by one:
  edit, publish (clears the flag) or drop (the word stays, so a later import skips it).
- Learners can report a published card. The card stays published and gets a `reported` flag for the admin.
  The report takes no free text and is limited to 20 a day per user.

## Alternatives

- **Admin reviews every card (ADR 0008 as written):** best quality, but publishing waits on hours of review per
  level and language.
- **Publish whatever passes the server checks, no human:** fastest, but wrong translations reach learners
  until someone reports them, and nothing measures how often that happens.
- **Main model for drafting:** maybe fewer mistakes, at several times the cost per card, for a task the cheap
  model plus a review pass handles.

## Consequences

- Admin time scales with the flagged share, not the track size; the sample rate shows whether the checks can
  be trusted, and is a constant to tune.
- Two cheap AI calls per 50 cards instead of one expensive call per 25.
- A wrong card that passes every check can reach learners; the report button and the sample are the safety net.
- Grammar beyond a one-line usage note (full lessons with right and wrong examples) is not covered; it would be
  a new content type.
