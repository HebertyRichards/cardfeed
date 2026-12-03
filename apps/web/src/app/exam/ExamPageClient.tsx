"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Lock,
  Play,
  RefreshCw,
  UserRound,
} from "lucide-react";
import { useFormatter, useTimeZone, useTranslations } from "next-intl";
import { AccountPausedNotice } from "@/components/features/AccountPausedNotice";
import { LevelExamResult } from "@/components/features/LevelExamResult";
import { LevelExamRunner } from "@/components/features/LevelExamRunner";
import { WhatsNewHeaderButton } from "@/components/features/WhatsNewHeaderButton";
import { Button } from "@/components/ui/button";
import { LevelBadge } from "@/components/ui/LevelBadge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { formatApiDateTime } from "@/i18n/format";
import {
  extractSafeExamErrorCode,
  type ExamErrorCode,
} from "@/lib/exam-errors";
import type { Language } from "@/schema/curriculum";
import type { AnswerIn, AttemptOut, ResultOut } from "@/schema/exams";
import { useTRPC } from "@/server/trpc/client";

export function ExamPageClient({ language }: { language: Language }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  const format = useFormatter();
  const intlTimeZone = useTimeZone();
  const tApp = useTranslations("app");
  const tNav = useTranslations("study.nav");
  const tExam = useTranslations("exam");
  const tStatus = useTranslations("exam.status");
  const tRunner = useTranslations("exam.runner");
  const tResult = useTranslations("exam.result");
  const tErrors = useTranslations("exam.errors");
  const tUi = useTranslations("ui");

  const [activeAttempt, setActiveAttempt] = useState<AttemptOut | null>(null);
  const [result, setResult] = useState<ResultOut | null>(null);
  const [startErrorCode, setStartErrorCode] = useState<ExamErrorCode | null>(
    null,
  );
  const [submitErrorCode, setSubmitErrorCode] = useState<ExamErrorCode | null>(
    null,
  );
  const [pausedByMutation, setPausedByMutation] = useState(false);

  const statusQuery = useQuery({
    ...trpc.exams.status.queryOptions({ language }),
    retry: false,
  });

  const startMutation = useMutation(trpc.exams.start.mutationOptions());
  const submitMutation = useMutation(trpc.exams.submit.mutationOptions());

  useEffect(() => {
    if (!statusQuery.isError) return;
    if (extractSafeExamErrorCode(statusQuery.error) === "UNAUTHORIZED") {
      queryClient.clear();
      router.replace("/login?next=/exam");
    }
  }, [queryClient, router, statusQuery.error, statusQuery.isError]);

  async function handleStartExam() {
    if (startMutation.isPending) return;
    setStartErrorCode(null);
    setSubmitErrorCode(null);

    try {
      const attempt = await startMutation.mutateAsync({ language });
      setActiveAttempt(attempt);
      setResult(null);
    } catch (error: unknown) {
      const code = extractSafeExamErrorCode(error);
      if (code === "UNAUTHORIZED") {
        queryClient.clear();
        router.replace("/login?next=/exam");
        return;
      }
      if (code === "ACCOUNT_PAUSED") {
        setPausedByMutation(true);
      }
      setStartErrorCode(code);
      if (code === "EXAM_LOCKED" || code === "EXAM_COOLDOWN") {
        void statusQuery.refetch();
      }
    }
  }

  async function handleSubmitExam(answers: AnswerIn[]) {
    if (!activeAttempt || submitMutation.isPending) return;
    setSubmitErrorCode(null);

    try {
      const submissionResult = await submitMutation.mutateAsync({
        exam_attempt_id: activeAttempt.exam_attempt_id,
        answers,
      });
      setResult(submissionResult);
      setActiveAttempt(null);
      void queryClient.invalidateQueries({
        queryKey: trpc.exams.status.queryKey({ language }),
      });
      void queryClient.invalidateQueries({
        queryKey: trpc.srs.today.queryKey({ language }),
      });
    } catch (error: unknown) {
      const code = extractSafeExamErrorCode(error);
      if (code === "UNAUTHORIZED") {
        queryClient.clear();
        router.replace("/login?next=/exam");
        return;
      }
      if (code === "ACCOUNT_PAUSED") {
        setPausedByMutation(true);
      }
      setSubmitErrorCode(code);
      if (
        code === "EXAM_EXPIRED" ||
        code === "EXAM_ALREADY_SUBMITTED" ||
        code === "NOT_FOUND"
      ) {
        void statusQuery.refetch();
      }
    }
  }

  function handleBackToStatus() {
    setActiveAttempt(null);
    setResult(null);
    setStartErrorCode(null);
    setSubmitErrorCode(null);
    void statusQuery.refetch();
  }

  const status = statusQuery.data;
  const statusErrorCode = statusQuery.isError
    ? extractSafeExamErrorCode(statusQuery.error)
    : null;
  const statusErrorMessage = statusErrorCode ? tErrors(statusErrorCode) : null;
  const accountPaused =
    pausedByMutation || statusErrorCode === "ACCOUNT_PAUSED";
  const formattedCooldownRetryAt =
    status?.retry_at
      ? formatApiDateTime(format, status.retry_at, intlTimeZone ?? "UTC")
      : null;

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
              href="/words"
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              {tNav("words")}
            </Link>
            <Link
              href="/decks"
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              {tNav("decks")}
            </Link>
            <Link
              href="/exam"
              aria-current="page"
              className="shrink-0 rounded-full bg-secondary px-2.5 py-1.5 text-xs font-semibold text-foreground sm:px-3"
            >
              {tNav("exam")}
            </Link>
            <Link
              href="/account"
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              <UserRound className="size-4 sm:hidden" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">{tNav("account")}</span>
            </Link>
            <WhatsNewHeaderButton />
          </nav>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6">
        <div className="space-y-1">
          <p className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest text-primary">
            {tExam("eyebrow")}
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
            {tExam("heading")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {tExam("subheading")}
          </p>
        </div>

        {result ? (
          <LevelExamResult
            result={result}
            language={language}
            timeZone={intlTimeZone ?? "UTC"}
            feedHref="/feed"
            reviewHref="/review"
            onBackToExam={handleBackToStatus}
            labels={{
              levelPrefix: tUi("levelPrefix"),
              scoreLabel: tResult("scoreLabel"),
              passedBadge: tResult("passedBadge"),
              passedTitle: tResult("passedTitle"),
              passedDescription: tResult("passedDescription"),
              newLevelLabel: tResult("newLevelLabel"),
              failedBadge: tResult("failedBadge"),
              failedTitle: tResult("failedTitle"),
              failedDescription: tResult("failedDescription"),
              currentLevelLabel: tResult("currentLevelLabel"),
              cardsToReviewTitle: tResult("cardsToReviewTitle"),
              cardsToReviewDescription: tResult("cardsToReviewDescription"),
              retryAtLabel: tResult("retryAtLabel"),
              goToFeed: tResult("goToFeed"),
              goToReviews: tResult("goToReviews"),
              backToExam: tResult("backToExam"),
              loadingTitle: tResult("loadingTitle"),
              errorTitle: tResult("errorTitle"),
              retry: tExam("retry"),
            }}
          />
        ) : activeAttempt ? (
          <LevelExamRunner
            key={activeAttempt.exam_attempt_id}
            attempt={activeAttempt}
            language={language}
            submitError={submitErrorCode ? tErrors(submitErrorCode) : null}
            onSubmit={handleSubmitExam}
            onBackToStatus={handleBackToStatus}
            formatAnsweredCounter={(answered, total) =>
              tRunner("answeredCounter", {
                answered: format.number(answered),
                total: format.number(total),
              })
            }
            formatQuestionJumpLabel={(number) =>
              tRunner("questionJumpLabel", { number: format.number(number) })
            }
            formatConfirmDescription={(unanswered) =>
              tRunner("confirmDescription", { unanswered })
            }
            labels={{
              levelPrefix: tUi("levelPrefix"),
              progressLabel: tRunner("progressLabel"),
              timeRemainingLabel: tRunner("timeRemainingLabel"),
              timeExpiredLabel: tRunner("timeExpiredLabel"),
              kindMeaning: tRunner("kindMeaning"),
              kindReverse: tRunner("kindReverse"),
              kindCloze: tRunner("kindCloze"),
              optionsGroupLabel: tRunner("optionsGroupLabel"),
              previousQuestion: tRunner("previousQuestion"),
              nextQuestion: tRunner("nextQuestion"),
              questionNavLabel: tRunner("questionNavLabel"),
              submitButton: tRunner("submitButton"),
              submittingButton: tRunner("submittingButton"),
              confirmTitle: tRunner("confirmTitle"),
              confirmCancel: tRunner("confirmCancel"),
              confirmSubmit: tRunner("confirmSubmit"),
              expiredTitle: tRunner("expiredTitle"),
              expiredDescription: tRunner("expiredDescription"),
              emptyTitle: tRunner("emptyTitle"),
              emptyDescription: tRunner("emptyDescription"),
              loadingTitle: tRunner("loadingTitle"),
              errorTitle: tRunner("errorTitle"),
              backToStatus: tExam("backToStatus"),
              retry: tExam("retry"),
              closeLabel: tUi("close"),
            }}
          />
        ) : statusQuery.isPending ? (
          <section
            aria-label={tExam("loadingLabel")}
            aria-busy="true"
            data-testid="exam-status-loading"
            className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-xs"
          >
            <div className="flex items-center gap-3">
              <Skeleton className="h-7 w-20 rounded-full" />
              <Skeleton className="h-7 w-20 rounded-full" />
            </div>
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-2.5 w-full rounded-full" />
            <Skeleton className="h-11 w-full rounded-md" />
          </section>
        ) : statusQuery.isError ? (
          <section
            role="alert"
            data-testid="exam-status-error"
            className="rounded-xl border border-destructive/40 bg-card p-6 text-center shadow-xs"
          >
            <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger-text">
              <AlertCircle className="size-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3 font-display text-lg font-semibold text-card-foreground">
              {tExam("errorTitle")}
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {statusErrorMessage}
            </p>
            <div className="mt-5">
              <Button
                type="button"
                onClick={() => {
                  void statusQuery.refetch();
                }}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                <span>{tExam("retry")}</span>
              </Button>
            </div>
          </section>
        ) : status ? (
          status.next_level === null ? (
            <section
              data-testid="exam-status-completed"
              className="flex flex-col items-center gap-4 rounded-xl border border-border bg-card p-6 text-center shadow-xs sm:p-8"
            >
              <div className="flex size-12 items-center justify-center rounded-full bg-success-soft text-success-text">
                <Award className="size-6" aria-hidden="true" />
              </div>
              <LevelBadge
                level={status.level}
                language={language}
                levelPrefix={tUi("levelPrefix")}
              />
              <div className="space-y-1.5">
                <h2 className="font-display text-xl font-semibold text-card-foreground">
                  {tStatus("completedTitle")}
                </h2>
                <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
                  {tStatus("completedDescription")}
                </p>
              </div>
              <div className="flex w-full flex-col gap-2 pt-2 sm:flex-row sm:justify-center">
                <Button asChild>
                  <Link href="/review">{tExam("goToReviews")}</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/feed">{tExam("backToFeed")}</Link>
                </Button>
              </div>
            </section>
          ) : !status.unlocked ? (
            <section
              data-testid="exam-status-locked"
              className="flex flex-col gap-5 rounded-xl border border-border bg-card p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <LevelBadge
                    level={status.level}
                    language={language}
                    levelPrefix={tUi("levelPrefix")}
                  />
                  <ArrowRight
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <LevelBadge
                    level={status.next_level}
                    levelPrefix={tUi("levelPrefix")}
                    disabled
                  />
                </div>
                <span className="flex size-9 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                  <Lock className="size-4" aria-hidden="true" />
                </span>
              </div>

              <div className="space-y-1.5">
                <h2 className="font-display text-xl font-semibold text-card-foreground">
                  {tStatus("lockedTitle")}
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {tStatus("lockedDescription")}
                </p>
              </div>

              <div className="space-y-2 rounded-xl border border-border bg-background/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-foreground">
                    {tStatus("progressLabel")}
                  </span>
                  <span
                    data-testid="exam-locked-progress"
                    className="font-mono font-semibold text-foreground tabular-nums"
                  >
                    {format.number(status.cards_reviewed)} /{" "}
                    {format.number(status.cards_total)}
                  </span>
                </div>
                <Progress
                  value={
                    status.cards_total > 0
                      ? Math.min(
                          (status.cards_reviewed / status.cards_total) * 100,
                          100,
                        )
                      : 0
                  }
                  aria-label={tStatus("progressLabel")}
                  className="h-2.5"
                />
                <p className="text-xs text-muted-foreground">
                  {tStatus("cardsReviewedSummary", {
                    reviewed: format.number(status.cards_reviewed),
                    total: format.number(status.cards_total),
                  })}
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <Button asChild className="flex-1">
                  <Link href="/review" data-testid="exam-locked-review-link">
                    <span>{tExam("goToReviews")}</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="outline" className="flex-1">
                  <Link href="/feed">{tExam("backToFeed")}</Link>
                </Button>
              </div>
            </section>
          ) : status.retry_at !== null && status.open_attempt_id === null ? (
            <section
              data-testid="exam-status-cooldown"
              className="flex flex-col gap-5 rounded-xl border border-border bg-card p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <LevelBadge
                    level={status.level}
                    language={language}
                    levelPrefix={tUi("levelPrefix")}
                  />
                  <ArrowRight
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <LevelBadge
                    level={status.next_level}
                    levelPrefix={tUi("levelPrefix")}
                  />
                </div>
                <span className="flex size-9 items-center justify-center rounded-full bg-warning-soft text-warning-text">
                  <Clock className="size-4" aria-hidden="true" />
                </span>
              </div>

              <div className="space-y-1.5">
                <h2 className="font-display text-xl font-semibold text-card-foreground">
                  {tStatus("cooldownTitle")}
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {tStatus("cooldownDescription")}
                </p>
              </div>

              {formattedCooldownRetryAt ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-soft p-4 text-sm text-warning-text">
                  <Clock
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide opacity-90">
                      {tStatus("nextAttemptOpensLabel")}
                    </p>
                    <time
                      dateTime={status.retry_at}
                      data-testid="exam-cooldown-retry-at"
                      className="mt-0.5 block font-mono text-sm font-semibold tabular-nums"
                    >
                      {formattedCooldownRetryAt}
                    </time>
                  </div>
                </div>
              ) : null}

              <div className="flex flex-col gap-2 sm:flex-row">
                <Button asChild className="flex-1">
                  <Link href="/review">
                    <span>{tExam("goToReviews")}</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="outline" className="flex-1">
                  <Link href="/feed">{tExam("backToFeed")}</Link>
                </Button>
              </div>
            </section>
          ) : (
            <section
              data-testid="exam-status-ready"
              className="flex flex-col gap-5 rounded-xl border border-border bg-card p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <LevelBadge
                    level={status.level}
                    language={language}
                    levelPrefix={tUi("levelPrefix")}
                  />
                  <ArrowRight
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <LevelBadge
                    level={status.next_level}
                    levelPrefix={tUi("levelPrefix")}
                  />
                </div>
                <span className="flex size-9 items-center justify-center rounded-full bg-success-soft text-success-text">
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                </span>
              </div>

              <div className="space-y-1.5">
                <h2 className="font-display text-xl font-semibold text-card-foreground">
                  {status.open_attempt_id
                    ? tStatus("openAttemptTitle")
                    : tStatus("readyTitle")}
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {status.open_attempt_id
                    ? tStatus("openAttemptDescription")
                    : tStatus("readyDescription")}
                </p>
              </div>

              <ul className="space-y-2 rounded-xl border border-border bg-background/60 p-4 text-xs leading-relaxed text-muted-foreground">
                <li>{tStatus("rulePassCutoff")}</li>
                <li>{tStatus("ruleDeadline")}</li>
                <li>{tStatus("ruleSingleSubmission")}</li>
              </ul>

              {startErrorCode ? (
                <p
                  role="alert"
                  data-testid="exam-start-error"
                  className="rounded-lg border border-destructive/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
                >
                  {tErrors(startErrorCode)}
                </p>
              ) : null}

              <Button
                type="button"
                size="lg"
                className="w-full"
                loading={startMutation.isPending}
                onClick={() => {
                  void handleStartExam();
                }}
                data-testid="exam-start-button"
              >
                {!startMutation.isPending ? (
                  <Play className="size-4" aria-hidden="true" />
                ) : null}
                <span>
                  {status.open_attempt_id
                    ? startMutation.isPending
                      ? tStatus("resumingButton")
                      : tStatus("resumeButton")
                    : startMutation.isPending
                      ? tStatus("startingButton")
                      : tStatus("startButton")}
                </span>
              </Button>
            </section>
          )
        ) : null}
      </main>

      {accountPaused ? (
        <div className="fixed bottom-4 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2">
          <AccountPausedNotice />
        </div>
      ) : null}
    </div>
  );
}
