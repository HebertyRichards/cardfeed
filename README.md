# cardfeed

Spaced-repetition language app that looks like a social network. CEFR curriculum cards show up as posts in a
feed, reviews run as stories, and a level exam moves the learner up.

## Scope

- **Curriculum:** cards per language and CEFR level, in a fixed order.
- **Daily study:** 5 new cards a day plus the spaced-repetition reviews that are due.
- **Level exam:** graded on the server; 75% or more moves the learner to the next level.
- **AI:** a private tutor thread on each card and personal words drafted by the AI, limited per plan and
  local day; audio replies later, limited by plan (Free 10 a week, VIP 10 a day, reset at midnight in the
  learner's time zone).
- **Accounts:** email and password or Google sign-in, verified email, password reset, password and email
  change, Free and VIP plans, pause from 15 days to 6 months.
- **Platforms:** web first, mobile app later.

Product details: [docs/PRD.md](docs/PRD.md). Business rules: [CONTEXT.md](CONTEXT.md). Decisions:
[docs/adr/](docs/adr/).

## Stack

- `apps/api`: Python 3.14, FastAPI, SQLAlchemy 2 async, Alembic, PostgreSQL, Redis.
- `apps/web`: Next.js (App Router) as BFF, strict TypeScript, tRPC + TanStack Query, Zod, Tailwind + shadcn/ui,
  Storybook, Vitest, Playwright.
- `apps/mobile`: Expo, later.
- AI: Groq, Google Gemini or local Ollama, one per deployment. Hosting: Railway.

## Running locally

Each app runs from its own folder. Local services need Docker.

| Task | Command |
|---|---|
| Start PostgreSQL and Redis | copy `.env.example` to `.env`, fill in the passwords, then `docker compose up -d --wait` |
| Same, with Ollama | `docker compose --profile local-ai up -d --wait` |
| API: set up | `cd apps/api`, `python -m venv .venv`, activate it, `make install`, copy `.env.example` to `.env` |
| API: run | `make migrate` then `make run` (http://127.0.0.1:8000/docs) |
| API: all checks | `make check` (ruff, mypy, pytest, pip-audit) |
| Curriculum content | as admin: `PUT /curriculum/languages`, `PUT /curriculum/{language}/bands`, `POST /curriculum/{language}/imports` (frequency list), `POST /curriculum/{language}/drafts/fill` (AI drafts and checks 50 cards, repeat), `GET .../cards?flagged=true` to review flagged ones, then `POST /curriculum/{language}/{level}/publish` (ADR 0008, ADR 0010) |
| Email | set `RESEND_API_KEY` and `EMAIL_FROM` (a sender on a domain verified in Resend); without a key, dev logs the message and other environments send nothing |
| Audio bucket | create a Railway bucket and reference its `BUCKET`, `ENDPOINT`, `REGION`, `ACCESS_KEY_ID` and `SECRET_ACCESS_KEY` in the API's `S3_*` variables (ADR 0011); without them audio is off |
| API: update locked deps | edit `requirements*.in`, then `make lock` |
| Web: set up | `cd apps/web`, `pnpm install`, copy `.env.example` to `.env.local` and set `API_URL` |
| Web: run | `pnpm dev` (http://127.0.0.1:3000) |
| Web: all checks | `pnpm check` (lint, typecheck, test, build) |
| CI | `.github/workflows/ci.yml` runs the API and web checks, plus Storybook build, e2e and `pnpm audit --prod`, on every pull request and push to `main` or `master` |

`compose.yaml` has not run on a machine with Docker yet; check it the first time.

## License

MIT; see [LICENSE](LICENSE). Imported word lists keep their own license, recorded with each source.
