# Architecture Decision Records

An ADR records one technical decision that a reader of the code would otherwise question or undo: what was
observed, what was chosen, what was turned down and what it costs. Requirements live in
[docs/PRD.md](../PRD.md); rules for working on the code live in [AGENTS.md](../../AGENTS.md).

## When to write one

Write an ADR only when all three hold:

1. **Contested or counter-intuitive.** A reasonable person would try the other thing.
2. **Expensive or quiet to get wrong.** Undoing it costs a migration, a rewrite or user data, or the mistake
   would go unnoticed.
3. **Settled.** If it is still being argued, it is an open decision in docs/PRD.md, not an ADR.

A conventional choice with no real rejected alternative is a rule and goes in [AGENTS.md](../../AGENTS.md). A
product behavior is a requirement in docs/PRD.md. This bar exists so each scoped feature doesn't produce its own
ADR: most features need none, and the ones that touch an existing decision amend it.

## Shape

Copy [TEMPLATE.md](TEMPLATE.md). Every ADR has these sections, in this order, followed only by amendments:

- **Context:** what was observed, with evidence a reader can check, and why the obvious option fails here.
- **Decision:** in the imperative, naming the file or setting that carries it.
- **Alternatives** (optional): options that stay viable but are not chosen now; each names the concrete trigger
  that would make us switch and what switching costs.
- **Rejected alternatives:** at least one; options ruled out, each with why it was tempting, then what rules it
  out.
- **Consequences:** the cost, what it makes harder, and how it fails (loud or quiet, and in which direction).

An option with a trigger is an alternative; an option nothing would bring back is rejected. When a trigger fires,
the switch is an amendment.

## Amendments, not new ADRs

When a decision is revisited, extended or built differently, append an `## Amendment (<what prompted it>)`
section at the end of the same ADR. If the original claim turned out wrong, the amendment says so. The original
sections are not edited and the superseded reasoning is never deleted, so a reader sees what was believed and
why it changed.

## Index

| ADR | Decision |
| --- | --- |
| [0001](0001-monorepo-with-api-web-and-mobile.md) | One repository for API, web and, later, mobile; each app keeps its own dependencies. |
| [0002](0002-modular-monolith-no-join-across-modules.md) | One stateless FastAPI process split into modules; no module imports another's models or JOINs its tables. |
| [0003](0003-ai-behind-an-interface-one-provider-per-deployment.md) | Text AI behind one OpenAI-compatible client, one provider per deployment; voice through Amazon Polly, chosen apart. |
| [0004](0004-next-js-as-bff-private-python-api.md) | The browser talks only to Next.js (tRPC); the FastAPI API stays private. |
| [0005](0005-opaque-server-side-session-and-google-sign-in.md) | Opaque session id stored by hash in Redis; Google sign-in exchanged on the server and linked by `sub`. |
| [0006](0006-railway-with-managed-postgresql-and-redis.md) | Railway with managed PostgreSQL and Redis; no server to run. |
| [0007](0007-quota-resets-at-midnight-in-user-time-zone.md) | Audio quota resets at 00:00 in the user's time zone, counted on PostgreSQL under a per-user lock. |
| [0008](0008-curriculum-content-pipeline-and-personal-words.md) | The official deck comes from an AI-drafted, checked, sampled pipeline; learners add personal words and their own decks. |
| [0009](0009-sentry-for-web-errors-through-the-tunnel.md) | Web errors go to Sentry through the same-origin tunnel, scrubbed of personal data. |
| [0012](0012-ai-review-by-declared-register-with-retrieval.md) | Deck cards are reviewed by AI against the register the author declares, grounded by retrieval. |
| [0013](0013-moderation-before-content-goes-public.md) | Text shown to other users passes an external moderation model first, and fails closed. |
| [0014](0014-audio-in-a-private-railway-bucket.md) | Audio lives in a private bucket and plays through presigned URLs; SeaweedFS in dev. |
| [0016](0016-placement-test-in-level-blocks-from-the-official-deck.md) | A one-time placement test in blocks of 10 per level, from the official deck and graded on the server, sets the starting level. |

Folded: these numbers became amendments of another ADR and are never reused. A reference to one means the ADR it
was folded into.

- ADR 0010 (checked drafts and sampled admin review): amendment of ADR 0008.
- ADR 0011 (user decks and the official deck): amendment of ADR 0008.
- ADR 0015 (voice through Amazon Polly): amendment of ADR 0003, with its dev storage part in ADR 0014.
