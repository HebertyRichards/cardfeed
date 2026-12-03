"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CirclePause,
  CirclePlay,
  Crown,
  RefreshCw,
  UserRound,
} from "lucide-react";
import { useFormatter, useTimeZone, useTranslations } from "next-intl";
import { PauseDialog } from "@/components/features/PauseDialog";
import { PausedBanner } from "@/components/features/PausedBanner";
import { WhatsNewHeaderButton } from "@/components/features/WhatsNewHeaderButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Toast } from "@/components/ui/Toast";
import { formatApiDateTime } from "@/i18n/format";
import {
  extractSafeBillingErrorCode,
  type BillingErrorCode,
} from "@/lib/billing-errors";
import { useTRPC } from "@/server/trpc/client";

const ACCOUNT_LOGIN_PATH = "/login?next=/account";

export function AccountPageClient() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  const format = useFormatter();
  const timeZone = useTimeZone();
  const tApp = useTranslations("app");
  const tNav = useTranslations("study.nav");
  const tAccount = useTranslations("account");
  const tPause = useTranslations("account.pause");
  const tPaused = useTranslations("account.paused");
  const tSuccess = useTranslations("account.success");
  const tErrors = useTranslations("account.errors");
  const tUi = useTranslations("ui");

  const [pauseDialogOpen, setPauseDialogOpen] = useState(false);
  const [pauseErrorCode, setPauseErrorCode] = useState<BillingErrorCode | null>(
    null,
  );
  const [resumeErrorCode, setResumeErrorCode] =
    useState<BillingErrorCode | null>(null);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(
    null,
  );

  const statusQuery = useQuery({
    ...trpc.billing.status.queryOptions(),
    retry: false,
  });

  const pauseMutation = useMutation(trpc.billing.pause.mutationOptions());
  const resumeMutation = useMutation(trpc.billing.resume.mutationOptions());

  useEffect(() => {
    if (!statusQuery.isError) return;
    if (extractSafeBillingErrorCode(statusQuery.error) === "UNAUTHORIZED") {
      queryClient.clear();
      router.replace(ACCOUNT_LOGIN_PATH);
    }
  }, [queryClient, router, statusQuery.error, statusQuery.isError]);

  function handleOpenPauseDialog() {
    if (pauseMutation.isPending) return;
    setPauseErrorCode(null);
    setPauseDialogOpen(true);
  }

  async function handleConfirmPause() {
    if (pauseMutation.isPending) return;
    setPauseErrorCode(null);

    try {
      const nextStatus = await pauseMutation.mutateAsync({
        accept_terms: true,
      });
      queryClient.setQueryData(trpc.billing.status.queryKey(), nextStatus);
      setPauseDialogOpen(false);
      setResumeErrorCode(null);
      setToast({ id: Date.now(), message: tSuccess("paused") });
    } catch (error: unknown) {
      const code = extractSafeBillingErrorCode(error);
      if (code === "UNAUTHORIZED") {
        queryClient.clear();
        router.replace(ACCOUNT_LOGIN_PATH);
        return;
      }
      setPauseErrorCode(code);
      if (
        code === "ALREADY_PAUSED" ||
        code === "PAUSE_NOT_ALLOWED" ||
        code === "EMAIL_NOT_VERIFIED"
      ) {
        void statusQuery.refetch();
      }
    }
  }

  async function handleResume() {
    if (resumeMutation.isPending) return;
    setResumeErrorCode(null);

    try {
      const nextStatus = await resumeMutation.mutateAsync();
      queryClient.setQueryData(trpc.billing.status.queryKey(), nextStatus);
      setToast({ id: Date.now(), message: tSuccess("resumed") });
    } catch (error: unknown) {
      const code = extractSafeBillingErrorCode(error);
      if (code === "UNAUTHORIZED") {
        queryClient.clear();
        router.replace(ACCOUNT_LOGIN_PATH);
        return;
      }
      setResumeErrorCode(code);
      if (code === "NOT_PAUSED" || code === "PAUSE_MIN_DURATION_NOT_REACHED") {
        void statusQuery.refetch();
      }
    }
  }

  function formatDate(iso: string | null): string | null {
    return iso ? formatApiDateTime(format, iso, timeZone) : null;
  }

  const status = statusQuery.data;
  const isPaused = status?.status === "paused";
  const pausedDates = status
    ? [
        {
          key: "paused-at",
          label: tPaused("pausedSinceLabel"),
          iso: status.paused_at,
        },
        {
          key: "min-resume-at",
          label: tPaused("minResumeLabel"),
          iso: status.min_resume_at,
        },
        {
          key: "max-resume-at",
          label: tPaused("maxResumeLabel"),
          iso: status.max_resume_at,
        },
      ].flatMap((entry) => {
        const formatted = formatDate(entry.iso);
        return entry.iso && formatted
          ? [{ ...entry, iso: entry.iso, formatted }]
          : [];
      })
    : [];

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur-xs">
        <div className="mx-auto flex min-h-14 w-full max-w-xl flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 py-1.5 sm:flex-nowrap sm:py-0">
          <Link
            href="/"
            className="shrink-0 font-mono text-xs font-semibold uppercase tracking-widest text-primary hover:underline"
          >
            {tApp("name")}
          </Link>

          <nav
            aria-label={tApp("name")}
            className="flex flex-wrap items-center gap-0.5 sm:flex-nowrap sm:gap-1"
          >
            <Link
              href="/feed"
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              {tNav("feed")}
            </Link>
            <Link
              href="/review"
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              {tNav("review")}
            </Link>
            <Link
              href="/decks"
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              {tNav("decks")}
            </Link>
            <Link
              href="/exam"
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              {tNav("exam")}
            </Link>
            <Link
              href="/account"
              aria-current="page"
              className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1.5 text-xs font-semibold text-foreground sm:px-3"
            >
              <UserRound className="size-4 sm:hidden" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">{tNav("account")}</span>
            </Link>
            <WhatsNewHeaderButton />
          </nav>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6">
        {status && isPaused ? (
          <PausedBanner maxResumeAt={status.max_resume_at} />
        ) : null}

        <div className="space-y-1">
          <p className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest text-primary">
            {tAccount("eyebrow")}
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
            {tAccount("heading")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {tAccount("subheading")}
          </p>
          <Link
            href="/account/security"
            data-testid="account-security-link"
            className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {tAccount("securityLink")}
          </Link>
        </div>

        {statusQuery.isPending ? (
          <section
            aria-label={tAccount("loadingLabel")}
            aria-busy="true"
            data-testid="account-status-loading"
            className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-xs"
          >
            <div className="flex items-center gap-3">
              <Skeleton className="h-7 w-20 rounded-full" />
              <Skeleton className="h-7 w-20 rounded-full" />
            </div>
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-11 w-full rounded-md" />
          </section>
        ) : statusQuery.isError ? (
          <section
            role="alert"
            data-testid="account-status-error"
            className="rounded-xl border border-destructive/40 bg-card p-6 text-center shadow-xs"
          >
            <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger-text">
              <AlertCircle className="size-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3 font-display text-lg font-semibold text-card-foreground">
              {tAccount("errorTitle")}
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {tErrors(extractSafeBillingErrorCode(statusQuery.error))}
            </p>
            <div className="mt-5">
              <Button
                type="button"
                loading={statusQuery.isFetching}
                onClick={() => {
                  void statusQuery.refetch();
                }}
              >
                {!statusQuery.isFetching ? (
                  <RefreshCw className="size-4" aria-hidden="true" />
                ) : null}
                <span>{tAccount("retry")}</span>
              </Button>
            </div>
          </section>
        ) : status ? (
          <>
            <section
              data-testid="account-plan"
              className="rounded-xl border border-border bg-card p-6 shadow-xs"
            >
              <dl className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <dt className="text-xs font-medium text-muted-foreground">
                    {tAccount("planLabel")}
                  </dt>
                  <dd>
                    <Badge
                      data-testid="account-plan-badge"
                      variant={status.plan === "vip" ? "default" : "secondary"}
                    >
                      {status.plan === "vip" ? (
                        <Crown aria-hidden="true" />
                      ) : null}
                      {status.plan === "vip"
                        ? tAccount("planVip")
                        : tAccount("planFree")}
                    </Badge>
                  </dd>
                </div>
                <div className="space-y-1.5">
                  <dt className="text-xs font-medium text-muted-foreground">
                    {tAccount("statusLabel")}
                  </dt>
                  <dd>
                    <Badge
                      data-testid="account-status-badge"
                      variant={isPaused ? "warning" : "success"}
                    >
                      {isPaused
                        ? tAccount("statusPaused")
                        : tAccount("statusActive")}
                    </Badge>
                  </dd>
                </div>
              </dl>
            </section>

            {isPaused ? (
              <section
                data-testid="account-paused"
                className="flex flex-col gap-5 rounded-xl border border-border bg-card p-6 shadow-xs"
              >
                <h2 className="font-display text-xl font-semibold text-card-foreground">
                  {tPaused("title")}
                </h2>

                {pausedDates.length > 0 ? (
                  <dl className="space-y-3 rounded-xl border border-border bg-background/60 p-4">
                    {pausedDates.map((entry) => (
                      <div
                        key={entry.key}
                        className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3"
                      >
                        <dt className="text-xs font-medium text-muted-foreground">
                          {entry.label}
                        </dt>
                        <dd>
                          <time
                            dateTime={entry.iso}
                            data-testid={`account-${entry.key}`}
                            className="font-mono text-sm font-semibold text-foreground tabular-nums"
                          >
                            {entry.formatted}
                          </time>
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : null}

                {!status.can_resume ? (
                  <p
                    data-testid="account-resume-locked"
                    className="text-sm leading-relaxed text-muted-foreground"
                  >
                    {tPaused("resumeLockedHint")}
                  </p>
                ) : null}

                {resumeErrorCode ? (
                  <p
                    role="alert"
                    data-testid="account-resume-error"
                    className="rounded-lg border border-destructive/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
                  >
                    {tErrors(resumeErrorCode)}
                  </p>
                ) : null}

                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  data-testid="account-resume-button"
                  loading={resumeMutation.isPending}
                  disabled={!status.can_resume}
                  onClick={() => {
                    void handleResume();
                  }}
                >
                  {!resumeMutation.isPending ? (
                    <CirclePlay className="size-4" aria-hidden="true" />
                  ) : null}
                  <span>
                    {resumeMutation.isPending
                      ? tPaused("resumingButton")
                      : tPaused("resumeButton")}
                  </span>
                </Button>
              </section>
            ) : (
              <section
                data-testid="account-pause"
                className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6 shadow-xs"
              >
                <div className="space-y-1.5">
                  <h2 className="font-display text-xl font-semibold text-card-foreground">
                    {tPause("title")}
                  </h2>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {tPause("description")}
                  </p>
                </div>

                {status.can_pause ? (
                  <Button
                    type="button"
                    size="lg"
                    variant="outline"
                    className="w-full"
                    data-testid="account-pause-button"
                    disabled={pauseMutation.isPending}
                    onClick={handleOpenPauseDialog}
                  >
                    <CirclePause className="size-4" aria-hidden="true" />
                    <span>{tPause("button")}</span>
                  </Button>
                ) : (
                  <p
                    data-testid="account-pause-unavailable"
                    className="rounded-lg border border-border bg-background/60 px-3.5 py-2.5 text-sm text-muted-foreground"
                  >
                    {status.plan === "free"
                      ? tPause("vipOnly")
                      : tPause("unavailable")}
                  </p>
                )}
              </section>
            )}
          </>
        ) : null}
      </main>

      <PauseDialog
        open={pauseDialogOpen}
        minResumeAt={status?.min_resume_at ?? null}
        maxResumeAt={status?.max_resume_at ?? null}
        submitting={pauseMutation.isPending}
        error={pauseErrorCode ? tErrors(pauseErrorCode) : null}
        onOpenChange={(open) => {
          setPauseDialogOpen(open);
          if (!open) setPauseErrorCode(null);
        }}
        onConfirm={() => {
          void handleConfirmPause();
        }}
      />

      {toast ? (
        <div className="fixed bottom-4 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2">
          <Toast
            key={toast.id}
            message={toast.message}
            tone="success"
            closeLabel={tUi("close")}
            onDismiss={() => setToast(null)}
          />
        </div>
      ) : null}
    </div>
  );
}
