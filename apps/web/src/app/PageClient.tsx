"use client";

import type { HealthState } from "@/lib/api";
import { messages } from "@/lib/i18n";

export interface PageClientProps {
  health: HealthState;
}

export function PageClient({ health }: PageClientProps) {
  const isReady = health.state === "ready";
  const databaseStatus =
    health.state === "unreachable" ? "unknown" : health.data.checks.database;
  const redisStatus =
    health.state === "unreachable" ? "unknown" : health.data.checks.redis;

  return (
    <main className="health-page">
      <section className="health-card" aria-labelledby="health-heading">
        <p className="health-brand">{messages.app.name}</p>
        <h1 id="health-heading" className="health-title">
          {messages.health.heading}
        </h1>
        <p className="health-subtitle">{messages.health.subheading}</p>

        <ul className="health-list">
          <li className="health-row">
            <span>{messages.health.statusLabel}</span>
            <span
              className={`health-pill ${isReady ? "health-pill--ok" : "health-pill--fail"}`}
              data-testid="health-overall"
            >
              {messages.health.states[health.state]}
            </span>
          </li>
          <li className="health-row">
            <span>{messages.health.databaseLabel}</span>
            <span
              className={`health-pill ${databaseStatus === "ok" ? "health-pill--ok" : "health-pill--fail"}`}
              data-testid="health-database"
            >
              {messages.health.checkStates[databaseStatus]}
            </span>
          </li>
          <li className="health-row">
            <span>{messages.health.redisLabel}</span>
            <span
              className={`health-pill ${redisStatus === "ok" ? "health-pill--ok" : "health-pill--fail"}`}
              data-testid="health-redis"
            >
              {messages.health.checkStates[redisStatus]}
            </span>
          </li>
        </ul>

        {health.state === "unreachable" ? (
          <p className="health-reason" role="status">
            {messages.health.reasons[health.reason]}
          </p>
        ) : null}
      </section>
    </main>
  );
}
