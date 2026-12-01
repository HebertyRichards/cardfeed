"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Messages } from "@/lib/i18n";
import { useTRPC } from "@/server/trpc/client";

export function HomePageClient({
  appName,
  messages,
}: {
  appName: string;
  messages: Messages["health"];
}) {
  const trpc = useTRPC();
  const { data: health, refetch, isFetching } = useSuspenseQuery(
    trpc.health.ready.queryOptions(),
  );

  const isReady = health.state === "ready";
  const databaseStatus =
    health.state === "unreachable" ? "unknown" : health.checks.database;
  const redisStatus =
    health.state === "unreachable" ? "unknown" : health.checks.redis;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center px-4 py-10">
      <section
        aria-labelledby="health-heading"
        className="rounded-xl border border-border bg-card p-6 shadow-xs"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">
              {appName}
            </p>
            <h1
              id="health-heading"
              className="font-display text-2xl font-semibold tracking-tight text-card-foreground"
            >
              {messages.heading}
            </h1>
            <p className="text-sm text-muted-foreground">
              {messages.subheading}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={isFetching}
            onClick={() => {
              void refetch();
            }}
          >
            {!isFetching ? (
              <RefreshCw className="size-3.5" aria-hidden="true" />
            ) : null}
            <span>{isFetching ? messages.refreshing : messages.refresh}</span>
          </Button>
        </div>

        <ul className="mt-6 divide-y divide-border rounded-lg border border-border bg-background/60">
          <li className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <span className="font-medium text-foreground">
              {messages.statusLabel}
            </span>
            <Badge
              variant={isReady ? "success" : "destructive"}
              data-testid="health-overall"
            >
              {messages.states[health.state]}
            </Badge>
          </li>
          <li className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <span className="font-medium text-foreground">
              {messages.databaseLabel}
            </span>
            <Badge
              variant={databaseStatus === "ok" ? "success" : "destructive"}
              data-testid="health-database"
            >
              {messages.checkStates[databaseStatus]}
            </Badge>
          </li>
          <li className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <span className="font-medium text-foreground">
              {messages.redisLabel}
            </span>
            <Badge
              variant={redisStatus === "ok" ? "success" : "destructive"}
              data-testid="health-redis"
            >
              {messages.checkStates[redisStatus]}
            </Badge>
          </li>
        </ul>

        {health.state === "unreachable" ? (
          <p
            role="status"
            className="mt-4 rounded-lg border border-destructive/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
          >
            {messages.reasons[health.reason]}
          </p>
        ) : null}
      </section>
    </main>
  );
}
