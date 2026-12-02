---
status: accepted
date: 2026-11-30
---

# ADR 0006: Railway with managed PostgreSQL and Redis

## Context

The API needs PostgreSQL (locked transactions for exams and billing), Redis (atomic quotas, rate limits, circuit
breaker, sessions) and S3-compatible storage for audio. The owner doesn't want to run a server in this phase.

## Decision

- **Production:** Railway, one service per app (`apps/api`, `apps/web`) built from its `Dockerfile`, plus managed
  PostgreSQL and Redis.
- **Audio storage:** S3-compatible; a private Railway bucket in production (ADR 0014, step 2.1) and SeaweedFS in
  `compose.yaml` for dev (ADR 0014).
- **Ollama:** dev only, on the owner's machine.
- **Dev:** the root `compose.yaml` runs PostgreSQL and Redis and, with the `local-ai` profile, Ollama, all bound
  to `127.0.0.1`. No local Nginx.

## Alternatives

- **VPS.** A fixed price, and it runs Ollama. But backups, TLS, patching and server security fall on the owner, who
  doesn't want to run a server in this phase. Revisit when Railway costs more per month than a VPS with managed
  operations, or if Ollama must run in production.

## Rejected alternatives

- **Shared PHP hosting.** It can't run FastAPI or Redis.

## Consequences

- Managed DB, Redis, TLS and deploys; no server to patch.
- Usage-based price that grows with users; no Ollama in production.
