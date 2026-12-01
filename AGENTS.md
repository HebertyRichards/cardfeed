# AGENTS.md

Rules for any AI agent working in this repo. Business rules: [CONTEXT.md](CONTEXT.md). Decisions:
[docs/adr/](docs/adr/). Steps: the release plan in [docs/PRD.md](docs/PRD.md). Commands:
[README.md](README.md).

## Repo layout

- `apps/api`: FastAPI (Python 3.14), PostgreSQL, Redis. Private; only the Next.js server calls it.
- `apps/web`: Next.js App Router as BFF (ADR 0004). The browser talks only to this server.
- `apps/mobile`: Expo, later.

## API pattern (`apps/api/app`)

```text
core/                     settings, DB, errors, rate limit; no business rules
  error_codes.py          every error id with its status, type and message
  redis/session.py        Redis client and dependency
  redis/utils.py          fail-closed helpers used by the modules
modules/<module>/
  models.py               SQLAlchemy tables owned by this module
  schemas.py              request and response DTOs of this module (Pydantic, extra="forbid" on input)
  service.py              business logic; the only file other modules may import
  router.py               this module's routes only; no DTOs, no business logic
alembic/versions/         generated migrations
tests/test_<module>.py
```

- Each module has its own `schemas.py` and its own `router.py`. Modules never import another module's `models`
  or JOIN its tables (ADR 0002).
- Every route has a `summary` and a `description`.
- Errors: every error id lives in `app/core/error_codes.py` with its status, type and message; services raise
  `AppError(ErrorCode.X)`, never a status or message written inline.
- Redis: the client and dependency are in `app/core/redis/session.py`, the fail-closed helpers (`put`, `get`,
  `take`, `delete`, `token_key`) in `app/core/redis/utils.py`; modules import those, never `redis` directly.
- **Migrations are generated, never written or edited by hand:** change `models.py`, run
  `alembic revision --autogenerate -m "<module> <change>"`, read the result and run `alembic check`. Fix a wrong
  migration with a new generated one.
- Short-lived tokens (sessions, email links, OAuth state) live in Redis with a TTL, keyed by their hash.
- Done when `make check` passes in `apps/api`.

## Web pattern (`apps/web/src`)

```text
app/
  layout.tsx              html, fonts, providers (TanStack Query + tRPC), root metadata
  globals.css             the only stylesheet: Tailwind + tokens (light and dark)
  not-found.tsx  error.tsx  global-error.tsx  robots.ts  sitemap.ts
  <route>/
    page.tsx              Server Component: metadata, session, initial data
    <Route>PageClient.tsx "use client": the interactive part (admin -> AdminPageClient.tsx)
    loading.tsx           skeleton
  api/trpc/[trpc]/route.ts
server/trpc/              tRPC init, root router, one router per backend module
schema/<module>.ts        Zod schemas mirroring that backend module's schemas.py, plus their z.infer types
lib/api.ts                server-only FastAPI client (timeout, Zod on every response)
components/ui/            shadcn/ui components (+ our own when the registry has none), with *.stories.tsx
components/features/      domain compositions (CardPost, StoryReviewDeck...), with *.stories.tsx
messages/<locale>.json    i18n strings, loaded on the server
proxy.ts                  nonce CSP
e2e/                      Playwright (apps/web/e2e)
```

- **Every route has `page.tsx` plus a client file named after the route:** `app/admin/page.tsx` +
  `app/admin/AdminPageClient.tsx`, `app/rules/page.tsx` + `app/rules/RulesPageClient.tsx`, and the home route
  `app/page.tsx` + `app/HomePageClient.tsx`.
- **Data path:** browser → TanStack Query → tRPC on the Next.js server → `lib/api.ts` → FastAPI. The tRPC
  procedure forwards `Authorization: Bearer` (from the `HttpOnly` session cookie) and `X-Client-IP`. The browser
  never calls FastAPI and never sees its URL.
- **Data stays on the server; Zod decides what leaves it.** Every tRPC procedure has a Zod `.input()` and a Zod
  `.output()`. The output schema lists only the fields the screen needs, so anything else FastAPI returns is
  stripped on the server and never reaches the client.
- Tailwind only; no CSS modules. Use the shadcn/ui component when it exists.
- Every page has `metadata`; every async section has a skeleton.
- **Schemas mirror the backend:** each FastAPI module has `src/schema/<module>.ts` with one Zod schema per DTO
  (`CardSchema`) and its type right below it (`export type Card = z.infer<typeof CardSchema>`). tRPC
  procedures, `lib/api.ts` and components import the schema or the type from there; no hand-written
  interfaces for API data and no schema defined inline in a procedure.
- No interfaces that only forward props, no prop drilling.
- Tests: Vitest for logic, Storybook for components, Playwright for flows. No markup tests of the `*PageClient.tsx` files.
- Done when `pnpm check` and `pnpm e2e` pass in `apps/web`.

## Rules for everyone

- Comments only where the code can't say why (a security reason, a spec, a non-obvious limit). No section
  banners, no comments that repeat the code.
- The server decides score, level, quota, plan, role, dates and `due_at`; clients send ids and answers only.
- Never read, print or commit `.env`. Secrets only in env vars.
- Fail closed on login, session, permission, CSRF, quota, pause and exam checks.
- Docs and code in English. Don't mention other projects or repositories in this repo's docs.
- One commit per step, Conventional Commits, no `Co-Authored-By` line; stage only your own files, never
  `git add -A`. Update the step status in the docs/PRD.md release plan in the same commit.
