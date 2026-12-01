"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import { CardPost } from "@/components/features/CardPost";
import { DailyProgressHeader } from "@/components/features/DailyProgressHeader";
import { Button } from "@/components/ui/button";
import type { Messages } from "@/lib/i18n";
import { extractSafeSrsErrorCode } from "@/lib/srs-errors";
import type { Language } from "@/schema/curriculum";
import type { ReviewGrade } from "@/schema/srs";
import { useTRPC } from "@/server/trpc/client";

export function FeedPageClient({
  appName,
  language,
  messages,
  uiMessages,
}: {
  appName: string;
  language: Language;
  messages: Messages["study"];
  uiMessages: Messages["ui"];
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  const [submittingCardId, setSubmittingCardId] = useState<string | null>(null);
  const [cardNotices, setCardNotices] = useState<
    Record<string, { kind: "info" | "error"; text: string }>
  >({});

  const todayQuery = useQuery({
    ...trpc.srs.today.queryOptions({ language }),
    retry: false,
  });

  const reviewMutation = useMutation(trpc.srs.review.mutationOptions());

  useEffect(() => {
    if (!todayQuery.isError) return;
    if (extractSafeSrsErrorCode(todayQuery.error) === "UNAUTHORIZED") {
      queryClient.clear();
      router.replace("/login?next=/feed");
    }
  }, [queryClient, router, todayQuery.error, todayQuery.isError]);

  async function handleGradeCard(cardId: string, grade: ReviewGrade) {
    if (submittingCardId !== null) return;
    setSubmittingCardId(cardId);
    setCardNotices((prev) => {
      const next = { ...prev };
      delete next[cardId];
      return next;
    });

    try {
      await reviewMutation.mutateAsync({ card_id: cardId, grade });
      await todayQuery.refetch();
    } catch (error: unknown) {
      const code = extractSafeSrsErrorCode(error);
      if (code === "UNAUTHORIZED") {
        queryClient.clear();
        router.replace("/login?next=/feed");
        return;
      }

      const isQuietOutcome = code === "CARD_NOT_DUE" || code === "NOT_FOUND";
      setCardNotices((prev) => ({
        ...prev,
        [cardId]: {
          kind: isQuietOutcome ? "info" : "error",
          text: messages.errors[code],
        },
      }));
    } finally {
      setSubmittingCardId(null);
    }
  }

  const today = todayQuery.data;
  const errorMessage = todayQuery.isError
    ? messages.errors[extractSafeSrsErrorCode(todayQuery.error)]
    : null;

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 w-full max-w-xl items-center justify-between gap-3 px-4">
          <Link
            href="/"
            className="font-mono text-xs font-semibold uppercase tracking-widest text-primary hover:underline"
          >
            {appName}
          </Link>

          <nav aria-label={appName} className="flex items-center gap-1.5">
            <Link
              href="/feed"
              aria-current="page"
              className="rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold text-foreground"
            >
              {messages.nav.feed}
            </Link>
            <Link
              href="/review"
              className="rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              {messages.nav.review}
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6">
        <DailyProgressHeader
          level={today?.level}
          language={language}
          releasedToday={today?.released_today ?? 0}
          newLimit={today?.new_limit ?? 5}
          reviewsTotal={today?.reviews_total ?? 0}
          loading={todayQuery.isPending}
          error={errorMessage}
          onRetry={() => {
            void todayQuery.refetch();
          }}
          labels={{
            eyebrow: messages.progress.eyebrow,
            newCardsLabel: messages.progress.newCardsLabel,
            reviewsLabel: messages.progress.reviewsLabel,
            reviewsEmpty: messages.progress.reviewsEmpty,
            startReviews: messages.progress.startReviews,
            loading: messages.progress.loading,
            retry: messages.progress.retry,
            levelPrefix: uiMessages.levelPrefix,
          }}
        />

        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
            {messages.feed.heading}
          </h1>
          <p className="text-sm text-muted-foreground">
            {messages.feed.subheading}
          </p>
        </div>

        {todayQuery.isPending ? (
          <div
            aria-label={messages.feed.loadingLabel}
            aria-busy="true"
            className="space-y-4"
          >
            <CardPost loading />
            <CardPost loading />
          </div>
        ) : todayQuery.isError ? (
          <section
            role="alert"
            data-testid="feed-error"
            className="rounded-xl border border-destructive/40 bg-card p-6 text-center shadow-xs"
          >
            <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger-text">
              <AlertCircle className="size-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3 font-display text-lg font-semibold text-card-foreground">
              {messages.feed.errorTitle}
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {errorMessage}
            </p>
            <div className="mt-5">
              <Button
                type="button"
                onClick={() => {
                  void todayQuery.refetch();
                }}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                <span>{messages.feed.retry}</span>
              </Button>
            </div>
          </section>
        ) : today && today.new.length === 0 ? (
          <section
            data-testid="feed-empty"
            className="rounded-xl border border-border bg-card p-6 text-center shadow-xs sm:p-8"
          >
            <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-success-soft text-success-text">
              <CheckCircle2 className="size-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3 font-display text-xl font-semibold text-card-foreground">
              {messages.feed.emptyTitle}
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {today.reviews_total > 0
                ? messages.feed.emptyWithReviewsDescription
                : messages.feed.emptyDescription}
            </p>
            {today.reviews_total > 0 ? (
              <div className="mt-5">
                <Button asChild>
                  <Link href="/review">{messages.feed.goToReviews}</Link>
                </Button>
              </div>
            ) : null}
          </section>
        ) : today ? (
          <div className="space-y-4">
            {today.new.map((card, index) => (
              <CardPost
                key={card.card_id}
                card={card}
                language={language}
                positionLabel={`${index + 1}/${today.new.length}`}
                audioUrl={null}
                submitting={submittingCardId === card.card_id}
                disabled={
                  submittingCardId !== null && submittingCardId !== card.card_id
                }
                notice={cardNotices[card.card_id] ?? null}
                onGrade={(cardId, grade) => {
                  void handleGradeCard(cardId, grade);
                }}
                labels={{
                  newCardBadge: messages.feed.newCardBadge,
                  levelPrefix: uiMessages.levelPrefix,
                  showTranslation: uiMessages.textReveal.show,
                  hideTranslation: uiMessages.textReveal.hide,
                  exampleLabel: uiMessages.textReveal.exampleLabel,
                  loadingContent: uiMessages.textReveal.loading,
                  audioCaption: messages.feed.audioCaption,
                  gradeAgain: messages.feed.gradeAgain,
                  gradeGood: messages.feed.gradeGood,
                  submitting: messages.feed.submitting,
                  audio: uiMessages.audio,
                }}
              />
            ))}
          </div>
        ) : null}
      </main>
    </div>
  );
}
