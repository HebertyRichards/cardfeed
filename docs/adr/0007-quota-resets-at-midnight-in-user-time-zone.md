---
status: accepted
date: 2026-11-30
---

# ADR 0007: Quota resets at 00:00 in the user's time zone

## Context

Dynamic audio has a quota (BR-008): VIP 10 per day, Free 10 per week. The reset has to be predictable for the
user, atomic under concurrent requests, and impossible to game by changing plan or time zone.

## Decision

- **VIP:** resets at 00:00 in the profile's IANA time zone.
- **Free:** resets at 00:00 on `free_reset_weekday`, the weekday the account was created.
- **Counter:** in Redis, with a per-period key (`quota:audio:daily:{user_id}:{YYYY-MM-DD}` or
  `quota:audio:weekly:{user_id}:{period_key}`), incremented by a Lua script with `EXPIREAT` at the next local
  00:00.
- **Log:** every generation is also written to `audio_usage_logs` in PostgreSQL.
- **Failure:** if Redis is down, the count runs on PostgreSQL; if both are down, deny (503).

## Rejected alternatives

- **Rolling 24h window.** Smooth load. But the user can't tell when quota comes back, and the reset has to be
  predictable.
- **One global UTC reset.** Simple. But it resets mid-day for most users.

## Consequences

- A demand spike around local midnight, spread across time zones.
- Reset math depends on correct time zone data on the server.

## Amendment (as built, step 2.2)

Each unit increments both the day and the week counter whatever the plan, so a plan change never hands out a fresh
quota (BR-012). Sessions also live in Redis (ADR 0005), so a full Redis outage already stops every request; the
PostgreSQL count covers a failed script.
