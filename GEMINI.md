# GEMINI.md

Instructions for Antigravity in this repo. Requirements: [docs/PRD.md](docs/PRD.md) (BR-xxx); vocabulary:
[CONTEXT.md](CONTEXT.md); decisions: [docs/adr/](docs/adr/); shared rules: [AGENTS.md](AGENTS.md). Steps: the
release plan in [docs/PRD.md](docs/PRD.md); the task for each step comes in the prompt. Commands: the table in
[AGENTS.md](AGENTS.md#commands); setup in [README.md](README.md).

## Your scope

You own the frontend (`apps/web` now, the mobile app later) and two backend modules: `curriculum` (with its
seed) and `feed`. Claude Code owns `auth`, `srs`, `exams`, `quota`, `billing`, `ai_audio`, `admin` and infra, and
reviews the security of your backend work. Don't change those modules; if a task needs a change there, stop and
describe it in your final message. Start a step only when every step it depends on is `done` in the release plan.

## Web layout

`apps/web/src`:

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
i18n/                     next-intl config (pt-BR, en, es) and locale action
messages/<locale>.json    next-intl strings (pt-BR, en, es), loaded on the server
proxy.ts                  nonce CSP
e2e/                      Playwright (apps/web/e2e)
```

- **Every route has `page.tsx` plus a client file named after the route:** `app/admin/page.tsx` +
  `app/admin/AdminPageClient.tsx`, `app/feed/page.tsx` + `app/feed/FeedPageClient.tsx`, and the home route
  `app/page.tsx` + `app/HomePageClient.tsx`.
- Data: tRPC on the Next.js server with TanStack Query in the browser. tRPC procedures call FastAPI with
  `src/lib/api.ts` (server-only) and forward the headers it needs (`Authorization: Bearer` from the session
  cookie, `X-Client-IP`). The browser never calls FastAPI and never sees its URL.
- Data stays on the server; Zod decides what leaves it. Every tRPC procedure has a Zod `.input()` and a Zod
  `.output()` listing only the fields the screen needs, so extra fields from FastAPI never reach the client.
- Tailwind CSS. The only stylesheet is `src/app/globals.css` (tokens for colors, fonts, radii, light and dark);
  no CSS modules or other `.css` files.
- `src/components/ui/`: shadcn/ui components. Use the registry component when it exists; build our own only when
  it doesn't, and reuse it everywhere.
- `src/components/features/`: domain compositions (`CardPost`, `StoryReviewDeck`, `LevelExamRunner`...).
- Every page exports `metadata` (or `generateMetadata`). The app has `robots.ts`, `sitemap.ts`, `not-found.tsx`,
  `error.tsx` and `global-error.tsx`. Every async section has a skeleton (`loading.tsx` or a `Skeleton`
  in `Suspense`).
- i18n uses `next-intl` with three locales (`pt-BR`, `en`, `es`) in `src/messages/<locale>.json`, loaded on the server
  (`getTranslations` in Server Components, `useTranslations` in Client Components with only the needed namespaces).
- **Schemas mirror the backend:** each FastAPI module has `src/schema/<module>.ts` with one Zod schema per DTO
  (`CardSchema`) and its type right below it (`export type Card = z.infer<typeof CardSchema>`). tRPC
  procedures, `lib/api.ts` and components import the schema or the type from there; no hand-written
  interfaces for API data and no schema defined inline in a procedure.
- Keep types light: infer from Zod schemas and component props; no interfaces or prop types that only forward
  values, and no prop drilling (fetch on the server where the data is used).
- Tests: Vitest for logic (`src/lib`, tRPC procedures, security headers), never markup tests of the
  `*PageClient.tsx` files; Storybook stories for every `components/ui` and `components/features` component
  (states: default, loading, error, empty, disabled); Playwright for user flows end to end (360px and desktop).

## Rules

- **The frontend only shows.** Score, quota, plan, level, dates and `due_at` come from the API; never compute or
  send them. Requests send ids and answers, nothing else.
- The browser talks only to the Next.js server (ADR 0004). The session id lives in an `HttpOnly` cookie; never in
  `localStorage`, JSON or a URL. Mutations carry a CSRF token.
- Zod validates every API response at the boundary. TypeScript `strict`, no `any`.
- AI output is plain text: never `dangerouslySetInnerHTML` or `innerHTML`.
- Redirects only to internal paths (start with `/`, not `//`).
- Mobile first: base CSS is the phone, media queries use `min-width`; check at 360px. Contrast WCAG AA. Avoid
  the generic AI-template look (purple gradients, identical cards, emoji as icons).
- Comments only where the code can't say why (a security reason, a spec, a non-obvious limit). No section
  banners, no comments that repeat the code.
- User-facing text goes through i18n (pt-BR first). Code, comments and docs in English. Don't mention other
  projects or repositories in this repo's docs.
- Backend modules you own follow ADR 0002: own tables, `models.py`, its own `schemas.py` (DTOs) and `router.py`
  (routes only), public `service.py`, no JOIN into other modules' tables. Migrations are generated with
  `alembic revision --autogenerate`, never written or edited by hand.
  Every route has a `summary` and a `description`, raises `AppError(ErrorCode.X)` with the id added to
  `app/core/error_codes.py`, uses Redis only through `app/core/redis/utils.py`, and passes
  `make check` in `apps/api`.

## Before you claim done

Treat this as the pre-merge gate. Run each line your change touches and report its output; name any line you
skipped. Web commands run from `apps/web`.

- Lint → `pnpm lint` (eslint; the web has no formatter script, so eslint is the only style gate)
- Types → `pnpm typecheck`
- Unit tests → `pnpm test`
- Build → `pnpm build`
- All four at once → `pnpm check`
- Stories compile → `pnpm build-storybook`
- User flows → `pnpm e2e`
- Docs, when any doc changed → `pnpm verify:docs` from the repo root.
- API gate, after **any** change to the repo, web-only changes included → `make check` from `apps/api` with the
  virtualenv active, and report its output.
- Backend modules you own (`curriculum`, `feed`), after a model change →
  `alembic revision --autogenerate -m "<module>: <change>"`, read the file, then `alembic check` against the compose
  PostgreSQL.

## Commands you will use

The full table is "Commands" in AGENTS.md. The ones you need most:

- `pnpm install`, then `pnpm dev` (http://127.0.0.1:3000).
- `pnpm storybook`: Storybook on port 6006.
- `pnpm check`, `pnpm build-storybook` and `pnpm e2e`: the web gates.
- `pnpm verify:docs` (repo root): the docs gate.
- `docker compose --env-file apps/api/.env up -d --wait` (repo root), then `make migrate` and `make run` in
  `apps/api`: a real API behind the web.

## Done when

- `pnpm check` passes in `apps/web` (lint, types, tests); `make check` passes in `apps/api` after any change to
  the repo.
- Every new `components/ui` and `components/features` component has its stories; user flows have a Playwright
  test at 360px and desktop.
- Docs follow "Contributing to the docs" in AGENTS.md: requirements in docs/PRD.md, terms in CONTEXT.md,
  decisions with a rejected alternative in `docs/adr/`, other rules in AGENTS.md; `pnpm verify:docs` passes.
- The step status in the docs/PRD.md release plan is updated.
