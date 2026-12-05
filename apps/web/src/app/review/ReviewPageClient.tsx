"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { AccountPausedNotice } from "@/components/features/AccountPausedNotice";
import { ReportCardDialog } from "@/components/features/ReportCardDialog";
import {
  StoryReviewDeck,
  type StoryGradeResult,
} from "@/components/features/StoryReviewDeck";
import { TutorThreadDrawer } from "@/components/features/TutorThreadDrawer";
import { Toast } from "@/components/ui/Toast";
import { formatApiRelativeTime, formatApiTime } from "@/i18n/format";
import {
  extractSafeFeedErrorCode,
  type FeedErrorCode,
} from "@/lib/feed-errors";
import {
  extractSafeSrsErrorCode,
  type SrsErrorCode,
} from "@/lib/srs-errors";
import { useCatalogAudio } from "@/lib/use-catalog-audio";
import { useLocalTimeZone } from "@/lib/use-local-time-zone";
import { useNextReviewRefresh } from "@/lib/use-next-review-refresh";
import { useTutorAudio } from "@/lib/use-tutor-audio";
import type { Language } from "@/schema/curriculum";
import type { ReviewGrade } from "@/schema/srs";
import { useTRPC } from "@/server/trpc/client";

export function ReviewPageClient({ language }: { language: Language }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  const format = useFormatter();
  const localTimeZone = useLocalTimeZone();
  const tStudy = useTranslations("study");
  const tRegisters = useTranslations("study.registers");
  const tTutor = useTranslations("study.tutor");
  const tFeed = useTranslations("study.feed");
  const tReview = useTranslations("study.review");
  const tReport = useTranslations("study.report");
  const tErrors = useTranslations("study.errors");
  const tUi = useTranslations("ui");
  const tAudio = useTranslations("ui.audio");

  const [refreshingAfterDeck, setRefreshingAfterDeck] = useState(false);
  const [lastQuietNoticeCode, setLastQuietNoticeCode] =
    useState<SrsErrorCode | null>(null);
  const [lastGradeNotice, setLastGradeNotice] = useState<string | null>(null);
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
  const [activeTutorCardId, setActiveTutorCardId] = useState<string | null>(
    null,
  );
  const [tutorSendErrorCode, setTutorSendErrorCode] =
    useState<FeedErrorCode | null>(null);
  const [pausedByMutation, setPausedByMutation] = useState(false);
  const [toast, setToast] = useState<{
    id: number;
    tone: "success" | "error" | "info";
    message: string;
  } | null>(null);

  const todayQuery = useQuery({
    ...trpc.srs.today.queryOptions({ language }),
    retry: false,
    refetchOnWindowFocus: "always",
  });

  useNextReviewRefresh(todayQuery.data?.next_review_at, () => {
    void todayQuery.refetch();
  });

  const cards = todayQuery.data?.reviews ?? [];
  const activeTutorCard =
    activeTutorCardId !== null
      ? (cards.find((c) => c.card_id === activeTutorCardId) ?? null)
      : null;

  const usageQuery = useQuery({
    ...trpc.feed.usage.queryOptions(),
    enabled: activeTutorCard !== null,
    retry: false,
  });

  const audioQuotaQuery = useQuery({
    ...trpc.quota.audio.queryOptions(),
    enabled: activeTutorCard !== null,
    retry: false,
  });

  const { audioDisabled, replyAudioByMessageId, handleListenReply } =
    useTutorAudio({
      redirectNext: "/review",
      quota: audioQuotaQuery.data ?? null,
      onAccountPaused: () => setPausedByMutation(true),
    });

  const { audioByAssetId: catalogAudioByAssetId, requestAudio } =
    useCatalogAudio({
      redirectNext: "/review",
      onAccountPaused: () => setPausedByMutation(true),
    });

  const threadQuery = useQuery({
    ...trpc.feed.messages.queryOptions({
      card_id: activeTutorCardId ?? "00000000-0000-4000-8000-000000000000",
    }),
    enabled: activeTutorCard !== null,
    retry: false,
  });

  const reviewMutation = useMutation(trpc.srs.review.mutationOptions());
  const reportMutation = useMutation(trpc.curriculum.report.mutationOptions());
  const sendMessageMutation = useMutation(
    trpc.feed.sendMessage.mutationOptions(),
  );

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
      const result = await reviewMutation.mutateAsync({
        card_id: cardId,
        grade,
      });
      const relativeDue = formatApiRelativeTime(format, result.due_at);
      const message = relativeDue
        ? tReview("cardReturnsIn", { when: relativeDue })
        : tReview("cardReturnsSoon");
      setLastQuietNoticeCode(null);
      setLastGradeNotice(message);
      return { status: "ok", message };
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
        setLastGradeNotice(null);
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

  function handleOpenTutor(cardId: string) {
    setTutorSendErrorCode(null);
    setActiveTutorCardId(cardId);
  }

  async function handleSendTutorMessage(messageText: string): Promise<boolean> {
    if (!activeTutorCard || sendMessageMutation.isPending) return false;
    setTutorSendErrorCode(null);

    try {
      const exchange = await sendMessageMutation.mutateAsync({
        card_id: activeTutorCard.card_id,
        text: messageText,
      });

      queryClient.setQueryData(
        trpc.feed.messages.queryKey({ card_id: activeTutorCard.card_id }),
        (prev) => ({
          messages: [
            ...(prev?.messages ?? []),
            exchange.question,
            exchange.reply,
          ],
        }),
      );
      void queryClient.invalidateQueries({
        queryKey: trpc.feed.usage.queryKey(),
      });
      return true;
    } catch (error: unknown) {
      const code = extractSafeFeedErrorCode(error);
      if (code === "UNAUTHORIZED") {
        queryClient.clear();
        router.replace("/login?next=/review");
        return false;
      }
      setTutorSendErrorCode(code);
      if (code === "AI_LIMIT_REACHED") {
        void queryClient.invalidateQueries({
          queryKey: trpc.feed.usage.queryKey(),
        });
      }
      return false;
    }
  }

  function formatReportError(code: SrsErrorCode): string {
    if (code === "TOO_MANY_REQUESTS") return tReport("rateLimited");
    if (code === "NOT_FOUND") return tReport("notFound");
    return tErrors(code);
  }

  function formatTutorSendError(code: FeedErrorCode): string {
    if (code === "AI_LIMIT_REACHED") {
      const resetTime = usageQuery.data
        ? formatApiTime(format, usageQuery.data.chat.resets_at, localTimeZone)
        : null;
      return resetTime
        ? tTutor("limitReachedWithReset", { time: resetTime })
        : tErrors("AI_LIMIT_REACHED");
    }
    if (code === "TEMPORARILY_UNAVAILABLE") {
      return tErrors("AI_UNAVAILABLE");
    }
    return tErrors(code);
  }

  function handleDeckComplete() {
    setRefreshingAfterDeck(true);
    void todayQuery.refetch().finally(() => {
      setRefreshingAfterDeck(false);
    });
  }

  const deckKey = cards.map((card) => card.card_id).join(",");
  const nextReviewRelative =
    todayQuery.data?.next_review_at && todayQuery.dataUpdatedAt > 0
      ? formatApiRelativeTime(
          format,
          todayQuery.data.next_review_at,
          todayQuery.dataUpdatedAt,
        )
      : null;
  const emptyDescription = nextReviewRelative
    ? tReview("emptyWithNextReviewDescription", { when: nextReviewRelative })
    : tReview("emptyDescription");
  const todayErrorCode = todayQuery.isError
    ? extractSafeSrsErrorCode(todayQuery.error)
    : null;
  const threadLoadError = threadQuery.isError
    ? tErrors(extractSafeFeedErrorCode(threadQuery.error))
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
        audioStates={catalogAudioByAssetId}
        onRequestAudio={(assetId, playerId) => {
          void requestAudio(assetId, playerId);
        }}
        loading={todayQuery.isPending || refreshingAfterDeck}
        error={errorMessage}
        shortcutsDisabled={
          pendingReportCardId !== null || activeTutorCard !== null
        }
        quietNotice={lastQuietNoticeCode ? tErrors(lastQuietNoticeCode) : null}
        statusNotice={lastGradeNotice}
        reportedCardIds={reportedCardIds}
        reportingCardId={reportingCardId}
        closeHref="/feed"
        onGrade={handleGrade}
        onOpenTutor={handleOpenTutor}
        onReport={handleOpenReport}
        onComplete={handleDeckComplete}
        onRetry={() => {
          void todayQuery.refetch();
        }}
        labels={{
          closeLabel: tReview("closeLabel"),
          levelPrefix: tUi("levelPrefix"),
          personalTag: tStudy("personalTag"),
          registers: {
            formal: tRegisters("formal"),
            neutral: tRegisters("neutral"),
            informal: tRegisters("informal"),
            slang: tRegisters("slang"),
            vulgar: tRegisters("vulgar"),
          },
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
          emptyDescription,
          backToFeed: tReview("backToFeed"),
          errorTitle: tReview("errorTitle"),
          retry: tReview("retry"),
          audioCaption: tReview("audioCaption"),
          playAudio: tFeed("playAudio"),
          retryAudio: tFeed("retryAudio"),
          tutorAction: tTutor("openAction"),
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

      <TutorThreadDrawer
        open={activeTutorCard !== null}
        card={activeTutorCard}
        language={language}
        messages={threadQuery.data?.messages ?? []}
        loading={threadQuery.isPending}
        error={threadLoadError}
        sending={sendMessageMutation.isPending}
        sendError={
          tutorSendErrorCode ? formatTutorSendError(tutorSendErrorCode) : null
        }
        showVerifyEmailLink={tutorSendErrorCode === "EMAIL_NOT_VERIFIED"}
        verifyEmailHref="/account"
        audioDisabled={audioDisabled}
        replyAudioByMessageId={replyAudioByMessageId}
        onOpenChange={(open) => {
          if (!open) {
            setActiveTutorCardId(null);
            setTutorSendErrorCode(null);
          }
        }}
        onRetry={() => {
          void threadQuery.refetch();
        }}
        onSend={handleSendTutorMessage}
        onClearSendError={() => setTutorSendErrorCode(null)}
        onListenReply={(messageId) => {
          void handleListenReply(messageId);
        }}
        labels={{
          title: tTutor("title"),
          subtitle: tTutor("subtitle"),
          close: tUi("close"),
          levelPrefix: tUi("levelPrefix"),
          personalTag: tStudy("personalTag"),
          loading: tTutor("loading"),
          errorTitle: tTutor("errorTitle"),
          retry: tTutor("retry"),
          emptyTitle: tTutor("emptyTitle"),
          emptyDescription: tTutor("emptyDescription"),
          roleLearner: tTutor("roleLearner"),
          roleTutor: tTutor("roleTutor"),
          inputLabel: tTutor("inputLabel"),
          inputPlaceholder: tTutor("inputPlaceholder"),
          send: tTutor("send"),
          sending: tTutor("sending"),
          verifyEmailLink: tTutor("verifyEmailLink"),
          listen: tTutor("listen"),
          listening: tTutor("listening"),
          listenCaption: tTutor("listenCaption"),
          audioRetry: tTutor("audioRetry"),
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
