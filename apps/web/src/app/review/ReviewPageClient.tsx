"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { AccountPausedNotice } from "@/components/features/AccountPausedNotice";
import { ReportCardDialog } from "@/components/features/ReportCardDialog";
import {
  StoryReviewDeck,
  type StoryGradeResult,
} from "@/components/features/StoryReviewDeck";
import { Toast } from "@/components/ui/Toast";
import {
  extractSafeSrsErrorCode,
  type SrsErrorCode,
} from "@/lib/srs-errors";
import type { Language } from "@/schema/curriculum";
import type { ReviewGrade } from "@/schema/srs";
import { useTRPC } from "@/server/trpc/client";

export function ReviewPageClient({ language }: { language: Language }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  const tReview = useTranslations("study.review");
  const tReport = useTranslations("study.report");
  const tErrors = useTranslations("study.errors");
  const tUi = useTranslations("ui");
  const tAudio = useTranslations("ui.audio");

  const [refreshingAfterDeck, setRefreshingAfterDeck] = useState(false);
  const [lastQuietNoticeCode, setLastQuietNoticeCode] =
    useState<SrsErrorCode | null>(null);
  const [pendingReportCardId, setPendingReportCardId] = useState<string | null>(
    null,
  );
  const [reportingCardId, setReportingCardId] = useState<string | null>(null);
  const [reportedCardIds, setReportedCardIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [reportErrorCode, setReportErrorCode] = useState<SrsErrorCode | null>(
    null,
  );
  const [pausedByMutation, setPausedByMutation] = useState(false);
  const [toast, setToast] = useState<{
    id: number;
    tone: "success" | "error" | "info";
    message: string;
  } | null>(null);

  const todayQuery = useQuery({
    ...trpc.srs.today.queryOptions({ language }),
    retry: false,
  });

  const reviewMutation = useMutation(trpc.srs.review.mutationOptions());
  const reportMutation = useMutation(trpc.curriculum.report.mutationOptions());

  useEffect(() => {
    if (!todayQuery.isError) return;
    if (extractSafeSrsErrorCode(todayQuery.error) === "UNAUTHORIZED") {
      queryClient.clear();
      router.replace("/login?next=/review");
    }
  }, [queryClient, router, todayQuery.error, todayQuery.isError]);

  async function handleGrade(
    cardId: string,
    grade: ReviewGrade,
  ): Promise<StoryGradeResult> {
    try {
      await reviewMutation.mutateAsync({ card_id: cardId, grade });
      setLastQuietNoticeCode(null);
      return { status: "ok" };
    } catch (error: unknown) {
      const code = extractSafeSrsErrorCode(error);
      if (code === "UNAUTHORIZED") {
        queryClient.clear();
        router.replace("/login?next=/review");
        return { status: "error", message: tErrors("UNAUTHORIZED") };
      }

      if (code === "ACCOUNT_PAUSED") {
        setPausedByMutation(true);
      }

      if (code === "CARD_NOT_DUE" || code === "NOT_FOUND") {
        setLastQuietNoticeCode(code);
        return { status: "quiet", message: tErrors(code) };
      }

      return { status: "error", message: tErrors(code) };
    }
  }

  function handleOpenReport(cardId: string) {
    if (reportedCardIds.has(cardId) || reportingCardId !== null) return;
    setReportErrorCode(null);
    setPendingReportCardId(cardId);
  }

  async function handleConfirmReport() {
    if (!pendingReportCardId || reportingCardId !== null) return;
    const cardId = pendingReportCardId;
    setReportingCardId(cardId);
    setReportErrorCode(null);

    try {
      await reportMutation.mutateAsync({ card_id: cardId });
      setReportedCardIds((prev) => {
        const next = new Set(prev);
        next.add(cardId);
        return next;
      });
      setPendingReportCardId(null);
      setToast({
        id: Date.now(),
        tone: "success",
        message: tReport("thankYou"),
      });
    } catch (error: unknown) {
      const code = extractSafeSrsErrorCode(error);
      if (code === "UNAUTHORIZED") {
        queryClient.clear();
        router.replace("/login?next=/review");
        return;
      }
      if (code === "ACCOUNT_PAUSED") {
        setPendingReportCardId(null);
        setPausedByMutation(true);
        return;
      }
      setReportErrorCode(code);
    } finally {
      setReportingCardId(null);
    }
  }

  function formatReportError(code: SrsErrorCode): string {
    if (code === "TOO_MANY_REQUESTS") return tReport("rateLimited");
    if (code === "NOT_FOUND") return tReport("notFound");
    return tErrors(code);
  }

  function handleDeckComplete() {
    setRefreshingAfterDeck(true);
    void todayQuery.refetch().finally(() => {
      setRefreshingAfterDeck(false);
    });
  }

  const cards = todayQuery.data?.reviews ?? [];
  const deckKey = cards.map((card) => card.card_id).join(",");
  const todayErrorCode = todayQuery.isError
    ? extractSafeSrsErrorCode(todayQuery.error)
    : null;
  const errorMessage = todayErrorCode ? tErrors(todayErrorCode) : null;
  const accountPaused =
    pausedByMutation || todayErrorCode === "ACCOUNT_PAUSED";

  return (
    <main className="min-h-dvh bg-background">
      <StoryReviewDeck
        key={deckKey}
        cards={cards}
        language={language}
        loading={todayQuery.isPending || refreshingAfterDeck}
        error={errorMessage}
        shortcutsDisabled={pendingReportCardId !== null}
        quietNotice={lastQuietNoticeCode ? tErrors(lastQuietNoticeCode) : null}
        reportedCardIds={reportedCardIds}
        reportingCardId={reportingCardId}
        closeHref="/feed"
        onGrade={handleGrade}
        onReport={handleOpenReport}
        onComplete={handleDeckComplete}
        onRetry={() => {
          void todayQuery.refetch();
        }}
        labels={{
          closeLabel: tReview("closeLabel"),
          levelPrefix: tUi("levelPrefix"),
          progressLabel: tReview("progressLabel"),
          tapToReveal: tReview("tapToReveal"),
          translationLabel: tReview("translationLabel"),
          usageNoteLabel: tReview("usageNoteLabel"),
          gradeAgain: tReview("gradeAgain"),
          gradeGood: tReview("gradeGood"),
          againHint: tReview("againHint"),
          goodHint: tReview("goodHint"),
          swipeHint: tReview("swipeHint"),
          submitting: tReview("submitting"),
          loadingTitle: tReview("loadingTitle"),
          emptyTitle: tReview("emptyTitle"),
          emptyDescription: tReview("emptyDescription"),
          backToFeed: tReview("backToFeed"),
          errorTitle: tReview("errorTitle"),
          retry: tReview("retry"),
          audioCaption: tReview("audioCaption"),
          reportAction: tReport("action"),
          reportedAction: tReport("reported"),
          reportingAction: tReport("submitting"),
          audio: {
            play: tAudio("play"),
            pause: tAudio("pause"),
            loading: tAudio("loading"),
            unavailable: tAudio("unavailable"),
            playbackError: tAudio("playbackError"),
            progress: tAudio("progress"),
          },
        }}
      />

      <ReportCardDialog
        open={pendingReportCardId !== null}
        submitting={reportingCardId !== null}
        error={reportErrorCode ? formatReportError(reportErrorCode) : null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingReportCardId(null);
            setReportErrorCode(null);
          }
        }}
        onConfirm={() => {
          void handleConfirmReport();
        }}
        labels={{
          title: tReport("confirmTitle"),
          description: tReport("confirmDescription"),
          cancel: tReport("cancel"),
          confirm: tReport("confirm"),
          submitting: tReport("submitting"),
          close: tUi("close"),
        }}
      />

      {toast || accountPaused ? (
        <div className="fixed bottom-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 flex-col gap-2">
          {accountPaused ? <AccountPausedNotice /> : null}
          {toast ? (
            <Toast
              key={toast.id}
              message={toast.message}
              tone={toast.tone}
              closeLabel={tUi("close")}
              onDismiss={() => setToast(null)}
            />
          ) : null}
        </div>
      ) : null}
    </main>
  );
}
