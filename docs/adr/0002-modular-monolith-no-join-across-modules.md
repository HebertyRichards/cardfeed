---
status: accepted
date: 2026-11-30
---

# ADR 0002: Modular monolith, no JOIN across modules

## Context

The original spec asks for a modular, stateless backend that could split `ai_audio` into its own service later.
Today there is one user and no ops budget for several services.

## Decision

One stateless FastAPI process. Sessions, quota and the circuit breaker live in Redis. The code is split into
modules under `apps/api/app/modules/`: `auth`, `curriculum`, `srs`, `exams`, `feed`, `ai_audio`, `quota`,
`billing`.

- Each module owns its tables.
- A module never imports another module's models or JOINs its tables; it calls that module's `service.py`.

## Alternatives

- **Microservices, starting with `ai_audio` as its own service.** The original spec asks for a backend that could
  split `ai_audio` out. But today that means network calls, separate deploys and distributed tracing for a single
  user, with no ops budget for them. Revisit at 100 to 500 users: measure whether `ai_audio` should become its own
  service.

## Rejected alternatives

- **Plain monolith with free JOINs.** Simpler queries. But `ai_audio` could never be split out without a rewrite.

## Consequences

- Some queries become two round trips (`WHERE id IN (...)`) instead of one JOIN.
- `ai_audio` can move to its own service without touching the other modules.
