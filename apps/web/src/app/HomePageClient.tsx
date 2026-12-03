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
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  extractSafeAuthErrorCode,
  type AuthErrorCode,
} from "@/lib/auth-errors";
import type { AuthUserOutput } from "@/schema/auth";
import { useTRPC } from "@/server/trpc/client";

type ResendFeedback =
  | { kind: "success" }
  | { kind: "error"; code: AuthErrorCode };

export function HomePageClient({
  session,
}: {
  session: {
    signedIn: boolean;
    user: AuthUserOutput | null;
  };
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  const tApp = useTranslations("app");
  const tHealth = useTranslations("health");
  const tAccount = useTranslations("auth.account");
  const tAuthErrors = useTranslations("auth.errors");
  const tStudyNav = useTranslations("study.nav");

  const [resendFeedback, setResendFeedback] = useState<ResendFeedback | null>(
    null,
  );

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
        setResendFeedback({ kind: "success" });
      },
      onError: (error) => {
        setResendFeedback({
          kind: "error",
          code: extractSafeAuthErrorCode(error),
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
        aria-label={tAccount("sessionActive")}
        className="rounded-xl border border-border bg-card p-5 shadow-xs"
      >
        {session.signedIn ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-medium text-muted-foreground">
                  {session.user
                    ? tAccount("signedInAs")
                    : tAccount("sessionActive")}
                </p>
                {session.user ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-card-foreground">
                      {session.user.email}
                    </p>
                    <Badge
                      variant={
                        session.user.plan === "vip" ? "default" : "secondary"
                      }
                    >
                      {session.user.plan === "vip"
                        ? tAccount("planVip")
                        : tAccount("planFree")}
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
                    ? tAccount("signingOut")
                    : tAccount("signOut")}
                </span>
              </Button>
            </div>

            {session.user && !session.user.email_verified ? (
              <div className="rounded-lg border border-warning/30 bg-warning-soft p-3 text-xs text-warning-text">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                    {tAccount("emailUnverified")}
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
                      ? tAccount("resendingVerification")
                      : tAccount("resendVerification")}
                  </Button>
                </div>
                {resendFeedback ? (
                  <p
                    role={resendFeedback.kind === "error" ? "alert" : "status"}
                    className="mt-2 font-medium"
                  >
                    {resendFeedback.kind === "success"
                      ? tAccount("verificationResent")
                      : tAuthErrors(resendFeedback.code)}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <Button asChild size="sm">
                <Link href="/feed">{tStudyNav("feed")}</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/review">{tStudyNav("review")}</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/words">{tStudyNav("words")}</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/decks">{tStudyNav("decks")}</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/exam">{tStudyNav("exam")}</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/account">{tStudyNav("account")}</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">
              {tApp("name")}
            </p>
            <div className="flex items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href="/login">{tAccount("signIn")}</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/signup">{tAccount("signUp")}</Link>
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
              {tApp("name")}
            </p>
            <h1
              id="health-heading"
              className="font-display text-2xl font-semibold tracking-tight text-card-foreground"
            >
              {tHealth("heading")}
            </h1>
            <p className="text-sm text-muted-foreground">
              {tHealth("subheading")}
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
            <span>
              {isFetching ? tHealth("refreshing") : tHealth("refresh")}
            </span>
          </Button>
        </div>

        <ul className="mt-6 divide-y divide-border rounded-lg border border-border bg-background/60">
          <li className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <span className="font-medium text-foreground">
              {tHealth("statusLabel")}
            </span>
            <Badge
              variant={isReady ? "success" : "destructive"}
              data-testid="health-overall"
            >
              {tHealth(`states.${health.state}`)}
            </Badge>
          </li>
          <li className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <span className="font-medium text-foreground">
              {tHealth("databaseLabel")}
            </span>
            <Badge
              variant={databaseStatus === "ok" ? "success" : "destructive"}
              data-testid="health-database"
            >
              {tHealth(`checkStates.${databaseStatus}`)}
            </Badge>
          </li>
          <li className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <span className="font-medium text-foreground">
              {tHealth("redisLabel")}
            </span>
            <Badge
              variant={redisStatus === "ok" ? "success" : "destructive"}
              data-testid="health-redis"
            >
              {tHealth(`checkStates.${redisStatus}`)}
            </Badge>
          </li>
        </ul>

        {health.state === "unreachable" ? (
          <p
            role="status"
            className="mt-4 rounded-lg border border-destructive/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
          >
            {tHealth(`reasons.${health.reason}`)}
          </p>
        ) : null}
      </section>
    </main>
  );
}
