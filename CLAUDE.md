# CLAUDE.md

Instructions for Claude Code in this repo. Business rules: [CONTEXT.md](CONTEXT.md). Decisions:
[docs/adr/](docs/adr/). Steps: the release plan in [docs/PRD.md](docs/PRD.md); yours are the
steps for the modules below. Commands: [README.md](README.md).

## Your scope

You own the security and domain core of the backend: `auth`, `srs`, `exams`, `quota`, `billing`, `ai_audio`,
plus infra (`compose.yaml`, Dockerfiles, CI) and the security review of anything Antigravity ships in the backend
(`curriculum`, `feed`). The frontend (`apps/web`) belongs to Antigravity; write the task for it in
[GEMINI.md](GEMINI.md) instead of building screens yourself. If a task forces a change in a module you don't own,
make the smallest change and say why in the commit.

What must never break: exam grading and promotion (BR-005), quota limits (BR-008) and the pause lock (BR-010).
All three are decided only on the server and fail closed.

## API layout

- `apps/api/app/core/`: settings, DB, `redis/` (`session.py`, `utils.py`), errors, rate limit; no business rules.
- `apps/api/app/modules/<module>/`: one module per domain (ADR 0002): `models.py`, its own `schemas.py`
  (request and response DTOs), `service.py` and its own `router.py` (routes only, no DTOs). Only `service.py` is public; other modules
  never import its `models` or JOIN its tables.
- **Migrations are generated, never written or edited by hand:** change `models.py`, then
  `alembic revision --autogenerate -m "<module>: <change>"`, review the file and run `alembic check`. A wrong
  migration is fixed by a new generated one.
- Short-lived tokens (sessions, email links, OAuth state) live in Redis with a TTL, stored by hash; no tables
  for them (ADR 0005). Responses never include internal ids the screen doesn't need.

Commands are in the README table. Run `make check` from `apps/api` with the virtualenv active.

## Rules the code won't tell you

- Read CONTEXT.md before changing behavior it covers; update it in the same change when a rule changes. Don't
  undo a decision without a new ADR that replaces it.
- **The server decides.** Exam score and key, level, quota, plan, status, `due_at`, `role` and pause dates are
  computed on the server. Input DTOs use `extra="forbid"` with an explicit field list.
- **API docs:** every route has a `summary` and a `description` (a test fails otherwise). The API version stays `0.x` until the
  owner sets 1.0.
- **Errors:** every error id lives in `app/core/error_codes.py` with its status, type and message; services raise
  `AppError(ErrorCode.X)`, never a status or message written inline.
- **Redis:** the client and dependency are in `app/core/redis/session.py`, the fail-closed helpers (`put`, `get`,
  `take`, `delete`, `token_key`) in `app/core/redis/utils.py`; modules import those, never `redis` directly.
- **Comments** only where the code can't say why (a security reason, a spec, a non-obvious limit). No section
  banners, no comments that repeat the code.
- **Client IP** comes from the `X-Client-IP` header set by the BFF, trusted only because the API is private.
  The BFF takes the last `X-Forwarded-For` entry (the one the hosting proxy appends), never the first.
  Before the API gets a public entry point (mobile), replace this with a trusted-proxy check.
- **Auth dependencies:** other modules use `CurrentUser`, `VerifiedUser` (BR-013) and `AdminUser` from
  `modules/auth/service.py`.
- **CORS** stays off while the web goes through the BFF. Enable it only with explicit `CORS_ORIGINS`, never `*`.
- **Dates** come from the server clock in the profile time zone, never from the request.
- **Ownership:** every query on private data filters by the session user; another user's record returns 404.
- **Fail closed** on login, session, permission, CSRF, quota, pause, exam and prompt guard. Only cached catalog
  reads may fall back to PostgreSQL.
- **AI:** the client never sends a URL, model or provider. User text goes only as `role: "user"`, after the
  prompt guard. AI output is untrusted text. Every external call has a timeout, at most 2 retries with backoff,
  and a fallback that never grants access.
- **Forbidden:** `eval`, `exec`, `pickle`, `yaml.load`, fetching a URL sent by the client (audio is always by
  `audio_asset_id`), `SELECT *` into a response, queries inside loops.
- **Secrets** only in env vars. Never read, print, log or commit `.env`; each app's `.env.example` lists keys
  without values.
- **Docs in English, code in English.** Don't mention other projects or repositories in this repo's docs.

## Done when

- `make check` passes in `apps/api` (lint, types, tests, `pip-audit`) once it exists.
- New or changed rules are in CONTEXT.md; hard-to-undo choices have an ADR in `docs/adr/`.
- The step status in the docs/PRD.md release plan is updated in the same commit.
- One commit per step, Conventional Commits (`type(area): summary`), no `Co-Authored-By` line.
