# GEMINI.md

Instructions for Antigravity in this repo. Business rules: [CONTEXT.md](CONTEXT.md). Decisions:
[docs/adr/](docs/adr/). Steps: the release plan in [docs/PRD.md](docs/PRD.md); the task for each
step comes in the prompt. Commands: [README.md](README.md).

## Your scope

You own the frontend (`apps/web`, later `apps/mobile`) and two backend modules: `curriculum` (with its seed) and
`feed`. Claude Code owns `auth`, `srs`, `exams`, `quota`, `billing`, `ai_audio`, `admin` and infra, and reviews the
security of your backend work. Don't change those modules; if a task needs a change there, stop and describe it
in your final message. Start a step only when every step it depends on is `done` in the release plan.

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
  `app/admin/AdminPageClient.tsx`, `app/rules/page.tsx` + `app/rules/RulesPageClient.tsx`, and the home route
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
- Tests: Vitest for logic (`src/lib`, tRPC procedures, security headers), never markup tests of the `*PageClient.tsx` files;
  Storybook stories for every `components/ui` and `components/features` component (states: default, loading,
  error, empty, disabled); Playwright for user flows end to end (360px and desktop).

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

## Done when

- `pnpm check` passes in `apps/web` (lint, types, tests); `make check` passes in `apps/api` for backend modules
  you own.
- Every new `components/ui` and `components/features` component has its stories; user flows have a Playwright
  test at 360px and desktop.
- New or changed rules are in CONTEXT.md; hard-to-undo choices have an ADR in `docs/adr/`.
- The step status in the docs/PRD.md release plan is updated.
