# DECISIONS

Decisions that are hard to undo, with what each one costs. To change one, add a new entry that replaces it
instead of editing the old one. Business rules live in [CONTEXT.md](CONTEXT.md).

## D-001: Monorepo with API, web and, later, mobile

- **Decision:** one repository: `apps/api` (FastAPI), `apps/web` (Next.js), `apps/mobile` (Expo, later). Each app
  has its own dependencies and lockfile and runs its commands from its own folder. Dev infra is the root
  `compose.yaml`.
- **Rejected:** one repo per app (a contract change becomes two synced PRs); Turborepo/Nx (another tool for two
  apps in different languages).
- **Cost:** CI must filter by folder; each Railway service points to its own root directory.

## D-002: Modular monolith, no JOIN across modules

- **Decision:** one stateless FastAPI process (sessions, quota and circuit breaker live in Redis), split into
  modules under `apps/api/app/modules/`: `auth`, `curriculum`, `srs`, `exams`, `feed`, `ai_audio`, `quota`,
  `billing`. Each module owns its tables. A module never imports another module's models or JOINs its tables; it
  calls that module's `service.py`.
- **Rejected:** microservices now (network, deploys and tracing for one user); a plain monolith with free JOINs
  (`ai_audio` could never be split out).
- **Cost:** some queries become two round trips (`WHERE id IN (...)`) instead of one JOIN.
- **Revisit:** at 100 to 500 users, measure whether `ai_audio` should become its own service.

## D-003: AI behind an interface, one provider per deployment

- **Decision:** `AI_PROVIDER` picks `groq`, `google` or `ollama`.
  - **Text:** one OpenAI-compatible client (`ChatModel` in `modules/ai_audio/`). URL, model and key come from env,
    with no defaults in code. Timeout, at most 2 retries with backoff and a circuit breaker.
  - **Speech:** `TTSProvider` and `STTProvider` interfaces, one implementation per provider.
  - **`ollama` mode:** no TTS, so dynamic audio is off and the app runs on catalog audio only.
  - The client never sends a provider URL or model.
- **Rejected:** a single hard-wired provider (lock-in, no local dev); a multi-provider router with fallback
  (more code and cost to reason about for an MVP).
- **Cost:** TTS/STT code per provider; behavior differs slightly between providers.

## D-004: Next.js as BFF, private Python API

- **Decision:** the browser only talks to the Next.js server, which holds the session in an `HttpOnly` cookie and
  calls the API over Railway's private network. Every route has `page.tsx` (Server Component: session and
  initial data) and `PageClient.tsx` (`"use client"`). The API is not exposed to the internet in this phase.
- **Rejected:** browser calling the API directly with a token (token in JS, CORS, larger attack surface).
- **Cost:** one extra hop per request; when mobile arrives, the API gets a public entry point (D-005).

## D-005: Opaque server-side session and Google sign-in on the server

- **Decision:** the session is a random 32-byte id; the DB stores only its hash. Web keeps it in an `HttpOnly`,
  `Secure`, `SameSite=Lax` cookie; mobile in `expo-secure-store`. Passwords use Argon2id. Google OAuth exchanges
  the code on the server and links the account by Google `sub`, never by email alone. Logout, password change or
  chargeback delete the sessions in the DB and Redis.
- **Rejected:** JWT (no real revocation without a denylist); a hosted auth provider (cost and data outside).
- **Cost:** one session lookup per request (cached in Redis).

## D-006: Railway with managed PostgreSQL and Redis

- **Decision:** production on Railway, one service per app built from its `Dockerfile`, plus managed PostgreSQL
  and Redis. Audio storage (S3-compatible) is chosen in step 2.1. Ollama runs only in dev. Dev uses the root
  `compose.yaml`, bound to `127.0.0.1`, with no local Nginx.
- **Rejected:** a VPS (cheaper and runs Ollama, but backups, TLS and patching fall on the owner); shared PHP
  hosting (can't run FastAPI or Redis).
- **Cost:** usage-based price that grows with users; no Ollama in production.
- **Revisit:** when Railway costs more per month than a managed VPS.

## D-007: Quota resets at 00:00 in the user's time zone

- **Decision:** VIP resets at 00:00 in the profile's IANA time zone; Free at 00:00 on `free_reset_weekday`. The
  counter lives in Redis with a per-period key (`quota:audio:daily:{user_id}:{YYYY-MM-DD}` or
  `quota:audio:weekly:{user_id}:{period_key}`), incremented by a Lua script with `EXPIREAT` at the next local
  00:00. Every generation is also written to `audio_usage_logs`. If Redis is down, the count runs on PostgreSQL;
  if both are down, deny (503).
- **Rejected:** rolling 24h window (unpredictable for the user); a single global UTC reset (resets mid-day for
  most users).
- **Cost:** a demand spike at local midnight; reset math depends on correct time zone data.
