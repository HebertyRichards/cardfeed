# GEMINI.md

Instructions for Antigravity in this repo. Business rules: [CONTEXT.md](CONTEXT.md). Decisions:
[docs/adr/](docs/adr/). Steps: the release plan in [docs/PRD.md](docs/PRD.md); yours are the
ones in the Tasks section below. Commands: [README.md](README.md).

## Your scope

You own the frontend (`apps/web`, later `apps/mobile`) and two backend modules: `curriculum` (with its seed) and
`feed`. Claude Code owns `auth`, `srs`, `exams`, `quota`, `billing`, `ai_audio` and infra, and reviews the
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
- i18n strings live in JSON files (`src/messages/<locale>.json`), loaded on the server; never TS objects bundled
  into the client.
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
- One commit per step, Conventional Commits, no `Co-Authored-By` line. Set the step to `done` in the docs/PRD.md
  release plan in the same commit.

## Tasks

Paste one block at a time into a new Antigravity conversation at the repo root.

### 0.4 Web skeleton (after 0.3)

```text
Read GEMINI.md, CONTEXT.md and ADR 0004.
Create apps/web with Next.js (App Router, src/ dir), TypeScript strict, pnpm, ESLint, Vitest.
1. Security headers in next.config: CSP with frame-ancestors 'none', X-Frame-Options DENY, nosniff, HSTS,
   Referrer-Policy; poweredByHeader false.
2. Server-only API client (src/lib/api.ts, import "server-only") that reads API_URL from env, sets a timeout and
   validates responses with Zod.
3. Home route as page.tsx + HomePageClient.tsx that shows the API /health/ready status.
4. apps/web/.env.example with API_URL (no value). Scripts: dev, build, lint, typecheck, test, and check (all).
5. Add the web commands to the README table.
Done when pnpm check passes and the release plan marks 0.4 done. Commit: feat(web): Next.js skeleton.
```

### 1.0 Visual identity and UI primitives (after 0.4)

```text
Read GEMINI.md and CONTEXT.md.
Language app that looks like a social network: cards as feed posts, reviews as stories.
1. Tokens (colors, type, spacing, radii) in apps/web/src/app/globals.css, light and dark, WCAG AA.
2. Primitives in src/components/ui/: Button, Avatar, Modal, ProgressBar, LevelBadge, QuotaBadge, TextReveal,
   AudioPlayer (receives a URL already resolved by the server).
3. A dev-only /design page showing every primitive and state (loading, error, disabled).
Done when pnpm check passes, /design works at 360px and desktop, release plan marks 1.0 done.
Commit: feat(web): visual identity and UI primitives.
```

### 1.2 Session BFF (after 1.1)

```text
Read GEMINI.md and ADR 0004, ADR 0005.
1. Route handlers in src/app/api/auth/ call the API server-side and store the session id in an HttpOnly, Secure,
   SameSite=Lax cookie. The browser never receives the id in JSON.
2. CSRF token on mutations and Origin check.
3. Server-only helper that reads the session for page.tsx; no session redirects to /login with next= only for
   internal paths.
4. New QueryClient per server request; queryClient.clear() on logout and on any 401; private query keys include
   the userId.
5. /login and /signup screens with the generic error "incorrect email or password" and a "Sign in with Google"
   button that starts the flow on the server.
Done when pnpm check passes, login/logout work against the local API, release plan marks 1.2 done.
```

### 1.3 Curriculum module, backend (after 1.1)

```text
Read GEMINI.md, CONTEXT.md (BR-001, BR-007) and ADR 0002.
Create apps/api/app/modules/curriculum/.
1. Table curriculum_cards (UUID id, language_code enum, cefr_level enum, sequence_order, front_text, back_text,
   example_text, nullable audio_asset_id), UNIQUE(language_code, cefr_level, sequence_order). Reviewed Alembic
   migration.
2. service.py with the public functions srs needs (list a level's cards in order, fetch by ids with WHERE id IN).
3. Read routes cached in Redis at catalog:{lang}:{level} (fall back to the DB if Redis fails); write routes
   admin-only.
4. en-US A1 and A2 seed (at least 20 cards each) as a script, never run at startup.
5. Tests: read, write denied for a regular user, cache falling back to the DB.
Done when make check passes in apps/api and release plan marks 1.3 done.
```

### 1.5 Daily feed and story review (after 1.0, 1.2, 1.4)

```text
Read GEMINI.md and CONTEXT.md (BR-002, BR-003; use the Language section terms).
1. /feed: page.tsx loads the day's new cards and review count on the server and renders them as posts
   (features/CardPost) with a collapsible translation and audio.
2. /review: full-screen StoryReviewDeck, one card at a time, gestures and keyboard; answers send only the card id
   and the answer; the server computes the next due_at.
3. Zustand store for the player: only one audio plays at a time app-wide.
4. DailyProgressHeader with new (x/5) and pending reviews, from the API.
5. Empty, error and loading states on every screen.
Done when pnpm check passes, flow tested at 360px and desktop, release plan marks 1.5 done.
```

### 1.7 Level exam screen (after 1.6)

```text
Read GEMINI.md and CONTEXT.md (BR-004 to BR-006).
features/LevelExamRunner and the /exam route.
1. Show the exam only if the API says it is unlocked; otherwise show what is missing.
2. Questions come from the attempt created by the API (no answer key); the screen keeps only the answers and
   submits once.
3. Result: score, pass or fail, cards to review and, on fail, when the next attempt opens (date from the API,
   shown in the user's time zone).
4. Attempt deadline visible; when it expires, warn and don't submit.
Done when pnpm check passes and release plan marks 1.7 done.
```

### 2.4 and 2.5 Comments and AI chat (after 2.2, 2.3; Claude reviews security before merge)

```text
Read GEMINI.md, CONTEXT.md (BR-008) and ADR 0003.
1. Backend in apps/api/app/modules/feed/: user comments go through the ai_audio service (prompt guard already
   exists there; don't reimplement it). Generating reply audio uses quota through the quota service.
2. Web: CommentDrawer on CardPost; QuotaBadge with remaining quota and next reset time from the API.
3. On 503 (AI down) or quota exhausted, show a clear message and keep studying working.
4. AI replies rendered as plain text.
Done when make check and pnpm check pass and release plan marks 2.4 and 2.5 done.
```

### 3.3 Pause screens (after 3.2)

```text
Read GEMINI.md and CONTEXT.md (BR-010).
1. PauseConfirmModal shows the rules (15-day minimum, auto-resume at 6 months, frozen account) and requires
   explicit acceptance before calling the API.
2. PausedAccountBanner shows preserved days, auto-resume date and a disabled "Resume subscription" button with a
   countdown to min_resume_at (from the API). On 409, show the same message.
3. While paused, study routes show only the banner and a link to the account panel.
Done when pnpm check passes and release plan marks 3.3 done.
```
