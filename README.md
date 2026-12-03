# cardfeed

Spaced-repetition language app that looks like a social network. Cards from the official CEFR deck and the
learner's own decks show up as posts in a feed, reviews run as stories, and a level exam moves the learner up.

## Scope

- **Official deck:** cards per language and CEFR level (A1 to C2), in a fixed order, written by admins.
- **User decks:** private or public decks written by learners; an AI review checks each card against its
  declared register, and public decks pass moderation first.
- **Daily study:** 5 new cards a day plus the spaced-repetition reviews that are due.
- **Level exam:** graded on the server; 75% or more moves the learner to the next level.
- **AI:** a private tutor thread on each card and personal words drafted by the AI, limited per plan and
  local day; audio replies later, limited by plan (Free 10 a week, VIP 10 a day, reset at midnight in the
  learner's time zone).
- **Accounts:** email and password or Google sign-in, verified email, password reset, password and email
  change, Free and VIP plans, pause from 15 days to 6 months.
- **Platforms:** web first, mobile app later.

Product details and requirements: [docs/PRD.md](docs/PRD.md). Vocabulary: [CONTEXT.md](CONTEXT.md).
Decisions: [docs/adr/](docs/adr/).

## Stack

- `apps/api`: Python 3.14, FastAPI, SQLAlchemy 2 async, Alembic, PostgreSQL, Redis.
- `apps/web`: Next.js (App Router) as BFF, strict TypeScript, tRPC + TanStack Query, Zod, Tailwind + shadcn/ui,
  Storybook, Vitest, Playwright.
- `apps/mobile` (todo): Expo, later.
- AI: Groq, Google Gemini or local Ollama for text, one per deployment; Amazon Polly for voice. Hosting: Railway.

## Running locally

Each app runs from its own folder. Local services need Docker.

| Task | Command |
|---|---|
| Start PostgreSQL, Redis and the local audio storage (SeaweedFS) | set up `apps/api/.env` (below), fill in the passwords, then `docker compose --env-file apps/api/.env up -d --wait` from the repo root |
| Same, with Ollama | `docker compose --env-file apps/api/.env --profile local-ai up -d --wait` |
| API: set up | `cd apps/api`, `python -m venv .venv`, activate it, `make install`, copy `.env.example` to `.env` |
| API: run | `make migrate` then `make run` (http://127.0.0.1:8000/docs) |
| API: all checks | `make check` (ruff, mypy, pytest, pip-audit) |
| API: PostgreSQL-only tests | `TEST_DATABASE_URL=<throwaway db> pytest tests/test_postgres.py` after `alembic upgrade head` on that database; skipped without the variable, run by CI |
| API: daily job | `python -m app.modules.billing.job` once a day (pause auto-resume and notices, BR-010); on Railway it runs as a cron service with the API image and the same `DATABASE_URL`, `REDIS_URL`, `RESEND_API_KEY` and `EMAIL_FROM` |
| Curriculum content | as admin: `PUT /curriculum/languages`, `PUT /curriculum/{language}/bands`, `POST /curriculum/{language}/imports` (frequency list), `POST /curriculum/{language}/drafts/fill` (AI drafts and checks 50 cards, repeat), `GET .../cards?flagged=true` to review flagged ones, then `POST /curriculum/{language}/{level}/publish` (ADR 0008) |
| Email | set `RESEND_API_KEY` and `EMAIL_FROM` (a sender on a domain verified in Resend); without a key, dev logs the message and other environments send nothing |
| Audio bucket | locally, the `storage` service of `compose.yaml` (see the `S3_*` notes in `.env.example`); on Railway, create a bucket and reference its `BUCKET`, `ENDPOINT`, `REGION`, `ACCESS_KEY_ID` and `SECRET_ACCESS_KEY` in the API's `S3_*` variables (ADR 0014); without them audio is off |
| Voice | `TTS_PROVIDER=polly` with `POLLY_REGION`, `POLLY_ACCESS_KEY_ID` and `POLLY_SECRET_ACCESS_KEY` of an IAM user allowed only `polly:SynthesizeSpeech` (ADR 0003); `none` turns voice off. Catalog audio: as admin, `POST /audio/catalog/{language}/{level}/fill` until `remaining` is 0 |
| API: update locked deps | edit `requirements*.in`, then `make lock` |
| Web: set up | `cd apps/web`, `pnpm install`, copy `.env.example` to `.env.local` and set `API_URL` |
| Web: run | `pnpm dev` (http://127.0.0.1:3000) |
| Web: all checks | `pnpm check` (lint, typecheck, test, build) |
| Docs: check | `pnpm verify:docs` from the repo root (Node 22.18 or later, nothing to install) |
| API: image | from `apps/api`: `docker build -t cardfeed-api .` |
| Web: image | from `apps/web`: `docker build --build-arg SITE_URL=https://... -t cardfeed-web .`; at runtime set `API_URL` (`docker run -p 3000:3000 -e API_URL=... cardfeed-web`) |
| CI | `.github/workflows/ci.yml` runs the API, web and docs checks, plus Storybook build, e2e and `pnpm audit --prod`, on every pull request and push to `main` or `master`; it also applies every migration to a throwaway PostgreSQL and runs `alembic check`, but never touches a real database |
| Migrations on a real database | `make migrate` (`alembic upgrade head`) by hand, or as the pre-deploy command of the API service on Railway |

`compose.yaml` needs Docker Compose v2 (`docker compose`); the old `docker-compose` 1.x cannot read it. It has not
run end to end yet; check it the first time.

## License

MIT; see [LICENSE](LICENSE). Imported word lists keep their own license, recorded with each source.
