---
status: accepted
date: 2026-12-01
---

# ADR 0013: Moderation through an external model before content goes public

## Context

Public decks (ADR 0008, step 4.1 amendment), and later posts, comments and profiles, put one learner's text in
front of others. The app must keep insults, harassment and hate out. It is also a language app: a slang deck
legitimately teaches profanity, so a block list of words would remove valid study content and still miss insults
written without a listed word.

## Decision

- **Every text shown to other users** passes a moderation model before it is visible: public deck title,
  description and cards now; posts, comments, usernames and bios when they exist.
- **Always blocked:** insults, harassment, hate, threats, sexual content, personal data and spam.
- **Profanity depends on the case:** allowed only as the word being studied, in a card whose declared register is
  `slang` or `vulgar` (ADR 0012), and never aimed at a person.
- **Fail closed:** if the provider times out or errors, the text stays `pending` and is not published. Every call
  has a timeout and at most 2 retries with backoff.
- **Provider behind an interface** (`moderation` module), chosen per deployment like ADR 0003: a dedicated
  moderation API or a safety classifier model. The provider must handle English and Portuguese.
- **Privacy:** only the content text is sent, never the email, name or user id. The terms list the provider.
- **Feedback:** a blocked text shows the category, not the score, so the threshold can't be probed. The author
  can appeal once; the appeal goes to the admin queue.

## Rejected alternatives

- **Word block list.** Free and fast. But it blocks slang decks and misses insults without listed words.
- **The chat model with a moderation prompt.** No extra provider. But it is not trained for it, and the text being
  judged can talk the model out of a block.
- **Human review before publishing.** The most accurate. But it doesn't scale and delays every public deck.
- **Publish first, moderate on reports.** No delay. But harmful text is visible until someone reports it.

## Consequences

- One more external dependency and its cost per public text; editing re-runs moderation on what changed.
- An outage delays public content but never publishes unchecked text.
- Posts and comments can reuse the module when the social features enter the PRD.
