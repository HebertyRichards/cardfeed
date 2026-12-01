---
status: accepted
date: 2026-11-30
---

# ADR 0001: Monorepo with API, web and, later, mobile

## Context

The product has a Python API, a Next.js frontend and, later, a mobile app. Two AI agents work on the code at the
same time (Claude Code on the backend core, Antigravity on the frontend and parts of the backend), and an API
contract change usually touches both sides.

## Decision

One repository:

- `apps/api`: FastAPI;
- `apps/web`: Next.js;
- `apps/mobile`: Expo, added when mobile starts.

Each app has its own dependencies and lockfile and runs its commands from its own folder. Dev infra is the root
`compose.yaml`.

## Alternatives

- **One repo per app:** separate deploys and history, but a contract change becomes two synced PRs and each agent
  sees half the system.
- **Turborepo or Nx:** build cache across apps; for two apps in different languages it is one more tool for little
  gain.

## Consequences

- Contract and implementation change in the same commit; both agents read the same rules.
- CI must filter by folder, and each Railway service points to its own root directory.
- Revisit if mobile gets its own team or release cycle.
