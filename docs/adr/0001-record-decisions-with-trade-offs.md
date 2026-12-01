---
status: accepted
date: 2026-11-30
type: process
---

# 1. Record decisions with their trade-offs

## Context

Decisions that are hard to reverse get forgotten, and the next person or agent "fixes" them without knowing why they were made. Writing down every small choice buries the few that matter.

## Decision

A decision gets a record in `docs/adr/NNNN-short-slug.md` only when all three are true:

1. **Hard to reverse:** changing it later costs real time or money.
2. **Surprising without context:** someone reading the code would ask "why was it done this way?".
3. **A real trade-off:** there were real alternatives, and one was chosen for specific reasons.

This covers software decisions (database, hosting, authentication, integrations, deliberate deviations from the usual approach) and business-rule decisions (refund window, pricing model, who may see what). Style preferences, libraries that are cheap to swap and anything a linter enforces are not recorded.

Every record uses the sections of this file: Context, Decision, Alternatives, Trade-offs, Consequences. One or two lines per section is enough. An accepted record is not edited; a new record replaces it, and the old one gets `status: superseded by ADR-NNNN`.

## Alternatives

- **No records:** costs nothing now, but the reasons leave with the people who knew them.
- **Record everything:** complete, but the decisions that matter get lost among trivial ones.

## Trade-offs

- **We gain:** the reason behind each hard-to-reverse choice survives, for people and for agents.
- **We pay:** a few minutes per decision, and the discipline to skip trivial ones.
- **The rejected options would cost:** repeated debates and accidental reversals (no records), or noise nobody reads (record everything).

## Consequences

Agents read `docs/adr/` before changing something a record covers (see `AGENTS.md`). Revisit this record if the folder grows to dozens of records nobody reads.
