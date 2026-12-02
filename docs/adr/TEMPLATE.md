---
status: proposed
date: YYYY-MM-DD
---

# ADR NNNN: The decision as a short sentence

<!-- The title names the decision ("Quota resets at 00:00 in the user's time zone"), not the topic ("Quota").
`status` is `proposed` until the code ships, then `accepted`. Read README.md for the bar before writing one. -->

## Context

What was observed, with evidence a reader can check: a file path, a step number in docs/PRD.md, a measured number.
Name the obvious option and say why it fails here.

## Decision

In the imperative. Name the file, setting or table that carries the decision, so a reader can find it in the code.

## Alternatives

Optional; delete the section when there is none. Options that stay viable but are not chosen now. For each, say
what it offers, then the concrete trigger that would make us switch and what switching costs.

- **Name.** What it offers. Switch when (a measurable trigger); switching costs (a settings change, a migration).

## Rejected alternatives

At least one. Options ruled out. For each, say why it was tempting, honestly, then what rules it out here.

- **Name.** Why it was tempting. What rules it out here.

## Consequences

- What it costs, and what it makes harder later.
- How it fails: loudly or quietly, and in which direction (grants access or denies it, loses data or keeps it).
- For a quiet failure, how you would notice it (a metric, a log line, a test, a complaint).

<!-- When the decision is revisited, don't edit the sections above and don't write a new ADR. Append:

## Amendment (<what prompted it>)

What changed and why. If the original claim was wrong, say so here; the reasoning above stays.
-->
