"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { LogOut, Mail, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { extractSafeAuthErrorCode } from "@/lib/auth-errors";
import type { Messages } from "@/lib/i18n";
import { useTRPC } from "@/server/trpc/client";
import type { AuthUserOutput } from "@/schema/auth";

export function HomePageClient({
  appName,
  messages,
  authMessages,
  studyNavMessages,
  session,
}: {
  appName: string;
  messages: Messages["health"];
  authMessages: Messages["auth"];
  studyNavMessages: Messages["study"]["nav"];
  session: {
    signedIn: boolean;
    user: AuthUserOutput | null;
  };
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  const [resendFeedback, setResendFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  const { data: health, refetch, isFetching } = useSuspenseQuery(
    trpc.health.ready.queryOptions(),
  );

  const logoutMutation = useMutation(
    trpc.auth.logout.mutationOptions({
      onSuccess: () => {
        queryClient.clear();
        router.refresh();
      },
      onError: () => {
        queryClient.clear();
        router.refresh();
      },
    }),
  );

  const resendMutation = useMutation(
    trpc.auth.resendVerification.mutationOptions({
      onSuccess: () => {
        setResendFeedback({
          kind: "success",
          text: authMessages.account.verificationResent,
        });
      },
      onError: (error) => {
        const code = extractSafeAuthErrorCode(error);
        setResendFeedback({
          kind: "error",
          text: authMessages.errors[code],
        });
      },
    }),
  );

  const isReady = health.state === "ready";
  const databaseStatus =
    health.state === "unreachable" ? "unknown" : health.checks.database;
  const redisStatus =
    health.state === "unreachable" ? "unknown" : health.checks.redis;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center gap-4 px-4 py-10">
      <section
        aria-label={authMessages.account.sessionActive}
        className="rounded-xl border border-border bg-card p-5 shadow-xs"
      >
        {session.signedIn ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-medium text-muted-foreground">
                  {session.user
                    ? authMessages.account.signedInAs
                    : authMessages.account.sessionActive}
                </p>
                {session.user ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-card-foreground">
                      {session.user.email}
                    </p>
                    <Badge variant={session.user.plan === "vip" ? "default" : "secondary"}>
                      {session.user.plan === "vip"
                        ? authMessages.account.planVip
                        : authMessages.account.planFree}
                    </Badge>
                  </div>
                ) : null}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={logoutMutation.isPending}
                onClick={() => logoutMutation.mutate()}
              >
                {!logoutMutation.isPending ? (
                  <LogOut className="size-3.5" aria-hidden="true" />
                ) : null}
                <span>
                  {logoutMutation.isPending
                    ? authMessages.account.signingOut
                    : authMessages.account.signOut}
                </span>
              </Button>
            </div>

            {session.user && !session.user.email_verified ? (
              <div className="rounded-lg border border-warning/30 bg-warning-soft p-3 text-xs text-warning-text">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                    {authMessages.account.emailUnverified}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={resendMutation.isPending}
                    onClick={() => {
                      setResendFeedback(null);
                      resendMutation.mutate();
                    }}
                  >
                    {resendMutation.isPending
                      ? authMessages.account.resendingVerification
                      : authMessages.account.resendVerification}
                  </Button>
                </div>
                {resendFeedback ? (
                  <p
                    role={resendFeedback.kind === "error" ? "alert" : "status"}
                    className="mt-2 font-medium"
                  >
                    {resendFeedback.text}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <Button asChild size="sm">
                <Link href="/feed">{studyNavMessages.feed}</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/review">{studyNavMessages.review}</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">
              {appName}
            </p>
            <div className="flex items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href="/login">{authMessages.account.signIn}</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/signup">{authMessages.account.signUp}</Link>
              </Button>
            </div>
          </div>
        )}
      </section>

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
