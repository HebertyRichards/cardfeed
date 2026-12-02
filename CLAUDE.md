# CLAUDE.md

Instructions for Claude Code in this repo. The contract shared by every agent is [AGENTS.md](AGENTS.md),
imported below; this file adds only what is specific to Claude Code.

## Before you claim done

Treat this as the pre-merge gate. Run each line your change touches and report its output; name any line you
skipped. API commands run from `apps/api` with the virtualenv active.

- Lint → `ruff check .`
- Formatting → `ruff format --check .` (`make format` fixes it)
- Types (mypy strict) → `mypy app`
- Tests → `pytest -q`
- Known vulnerabilities → `make audit` (pip-audit on the locked requirements)
- All five at once → `make check`. Run it after **any** change to the repo, whatever the change touched (code,
  docs, config, infra), and report its output.
- Migrations, after a model change → `alembic revision --autogenerate -m "<module>: <change>"`, read the
  generated file, then `alembic check` against the compose PostgreSQL; `make check` does not run it.
- Docs, when any doc changed → `pnpm verify:docs` from the repo root.
- The API contract the web consumes, when a route, DTO or error id changed → also `pnpm check` in `apps/web`.

A green `make check` does not cover: PostgreSQL row locks, enums and time zones in stored dates (the tests run on
SQLite and fakeredis; `tests/test_postgres.py` covers enums and the daily release race only with
`TEST_DATABASE_URL` set), the migrations themselves (only CI's `alembic check` proves them), the Docker images,
`compose.yaml` end to end, and the daily billing job against real services. Say which of these your change touches
instead of reporting it as verified.

## Commands you will use

The full table is "Commands" in AGENTS.md. The ones you need most:

- `docker compose --env-file apps/api/.env up -d --wait` (repo root): PostgreSQL, Redis and SeaweedFS.
- `make check`: the API gate; `make format` fixes formatting.
- `make migrate`, then `make run`: apply migrations and start the API.
- `alembic revision --autogenerate -m "<module>: <change>"`, then `alembic check`.
- `pnpm verify:docs` (repo root): the docs gate.
- `pnpm check` (`apps/web`): the web gate, when the API contract changes.

@AGENTS.md

## Your scope

You own the security and domain core of the backend: `auth`, `srs`, `exams`, `quota`, `billing`, `ai_audio`,
`admin`, plus infra (`compose.yaml`, Dockerfiles, CI) and the security review of anything Antigravity ships in the
backend (`curriculum`, `feed`). The frontend (`apps/web`) belongs to Antigravity; write the task for it in
[GEMINI.md](GEMINI.md) instead of building screens yourself. If a task forces a change in a module you don't own,
make the smallest change and say why.

What must never break: exam grading and promotion (BR-005), quota limits (BR-008) and the pause lock (BR-010).
Where each is enforced and tested is in "What must never break" in AGENTS.md.

## Done when

- Everything in "Done when" in AGENTS.md holds.
- Any change Antigravity made in `curriculum` or `feed` that this work touches or depends on has had a security
  review against the rules in AGENTS.md, and its findings are reported.
