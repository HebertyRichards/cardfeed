"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, RefreshCw, UserRound } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { AddWordForm } from "@/components/features/AddWordForm";
import { AiUsageBadge } from "@/components/features/AiUsageBadge";
import { AccountPausedNotice } from "@/components/features/AccountPausedNotice";
import { AudioQuotaBadge } from "@/components/features/AudioQuotaBadge";
import { CardPost } from "@/components/features/CardPost";
import { DailyProgressHeader } from "@/components/features/DailyProgressHeader";
import { ReportCardDialog } from "@/components/features/ReportCardDialog";
import { TutorThreadDrawer } from "@/components/features/TutorThreadDrawer";
import { WhatsNewHeaderButton } from "@/components/features/WhatsNewHeaderButton";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/Toast";
import { formatApiTime } from "@/i18n/format";
import {
  extractSafeFeedErrorCode,
  type FeedErrorCode,
} from "@/lib/feed-errors";
import {
  extractSafeSrsErrorCode,
  type SrsErrorCode,
} from "@/lib/srs-errors";
import { useLocalTimeZone } from "@/lib/use-local-time-zone";
import { useTutorAudio } from "@/lib/use-tutor-audio";
import type { Language } from "@/schema/curriculum";
import type { ReviewGrade } from "@/schema/srs";
import { useTRPC } from "@/server/trpc/client";

export function FeedPageClient({ language }: { language: Language }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  const format = useFormatter();
  const localTimeZone = useLocalTimeZone();
  const tApp = useTranslations("app");
  const tNav = useTranslations("study.nav");
  const tStudy = useTranslations("study");
  const tRegisters = useTranslations("study.registers");
  const tUsage = useTranslations("study.usage");
  const tAudioQuota = useTranslations("study.audioQuota");
  const tTutor = useTranslations("study.tutor");
  const tWords = useTranslations("study.words");
  const tProgress = useTranslations("study.progress");
  const tFeed = useTranslations("study.feed");
  const tReport = useTranslations("study.report");
  const tErrors = useTranslations("study.errors");
  const tUi = useTranslations("ui");
  const tReveal = useTranslations("ui.textReveal");
  const tAudio = useTranslations("ui.audio");

  const [submittingCardId, setSubmittingCardId] = useState<string | null>(null);
  const [cardNotices, setCardNotices] = useState<
    Record<string, { kind: "info" | "error"; code: SrsErrorCode }>
  >({});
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
  const [addWordErrorCode, setAddWordErrorCode] = useState<SrsErrorCode | null>(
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

  const usageQuery = useQuery({
    ...trpc.feed.usage.queryOptions(),
    retry: false,
  });

  const audioQuotaQuery = useQuery({
    ...trpc.quota.audio.queryOptions(),
    retry: false,
  });

  const { audioDisabled, replyAudioByMessageId, handleListenReply } =
    useTutorAudio({
      redirectNext: "/feed",
      quota: audioQuotaQuery.data ?? null,
      onAccountPaused: () => setPausedByMutation(true),
    });

  const activeTutorCard =
    activeTutorCardId !== null
      ? (todayQuery.data?.new.find((c) => c.card_id === activeTutorCardId) ??
        null)
      : null;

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
  const addWordMutation = useMutation(trpc.srs.addWord.mutationOptions());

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

      if (code === "ACCOUNT_PAUSED") {
        setPausedByMutation(true);
      }

      const isQuietOutcome = code === "CARD_NOT_DUE" || code === "NOT_FOUND";
      setCardNotices((prev) => ({
        ...prev,
        [cardId]: {
          kind: isQuietOutcome ? "info" : "error",
          code,
        },
      }));
    } finally {
      setSubmittingCardId(null);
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
        router.replace("/login?next=/feed");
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
        router.replace("/login?next=/feed");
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

  async function handleAddWord(word: string): Promise<boolean> {
    if (addWordMutation.isPending) return false;
    setAddWordErrorCode(null);

    try {
      await addWordMutation.mutateAsync({ language, word });
      setToast({
        id: Date.now(),
        tone: "success",
        message: tWords("addedToast"),
      });
      await Promise.all([
        todayQuery.refetch(),
        queryClient.invalidateQueries({
          queryKey: trpc.srs.words.queryKey({ language }),
        }),
        queryClient.invalidateQueries({
          queryKey: trpc.feed.usage.queryKey(),
        }),
      ]);
      return true;
    } catch (error: unknown) {
      const code = extractSafeSrsErrorCode(error);
      if (code === "UNAUTHORIZED") {
        queryClient.clear();
        router.replace("/login?next=/feed");
        return false;
      }
      setAddWordErrorCode(code);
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

  function formatAddWordError(code: SrsErrorCode): string {
    if (code === "AI_LIMIT_REACHED") {
      const resetTime = usageQuery.data
        ? formatApiTime(format, usageQuery.data.words.resets_at, localTimeZone)
        : null;
      return resetTime
        ? tWords("limitReachedWithReset", { time: resetTime })
        : tErrors("AI_LIMIT_REACHED");
    }
    if (code === "TEMPORARILY_UNAVAILABLE") {
      return tErrors("AI_UNAVAILABLE");
    }
    return tErrors(code);
  }

  const today = todayQuery.data;
  const todayErrorCode = todayQuery.isError
    ? extractSafeSrsErrorCode(todayQuery.error)
    : null;
  const threadLoadError = threadQuery.isError
    ? tErrors(extractSafeFeedErrorCode(threadQuery.error))
    : null;
  const errorMessage = todayErrorCode ? tErrors(todayErrorCode) : null;
  const accountPaused =
    pausedByMutation || todayErrorCode === "ACCOUNT_PAUSED";

  const audioLabels = {
    play: tAudio("play"),
    pause: tAudio("pause"),
    loading: tAudio("loading"),
    unavailable: tAudio("unavailable"),
    playbackError: tAudio("playbackError"),
    progress: tAudio("progress"),
  };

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
              aria-current="page"
              className="shrink-0 rounded-full bg-secondary px-2.5 py-1.5 text-xs font-semibold text-foreground sm:px-3"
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
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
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
        <div className="space-y-2.5">
          <DailyProgressHeader
            date={today?.date}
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
              eyebrow: tProgress("eyebrow"),
              newCardsLabel: tProgress("newCardsLabel"),
              reviewsLabel: tProgress("reviewsLabel"),
              reviewsEmpty: tProgress("reviewsEmpty"),
              startReviews: tProgress("startReviews"),
              loading: tProgress("loading"),
              retry: tProgress("retry"),
              levelPrefix: tUi("levelPrefix"),
            }}
          />

          <AiUsageBadge
            usage={usageQuery.data ?? null}
            loading={usageQuery.isPending}
            unavailable={usageQuery.isError}
            labels={{
              label: tUsage("label"),
              loading: tUsage("loading"),
              unavailable: tUsage("unavailable"),
              formatChatLeft: (remaining, limit) =>
                tUsage("chatLeft", { remaining, limit }),
              formatWordsLeft: (remaining, limit) =>
                tUsage("wordsLeft", { remaining, limit }),
              formatResetsAt: (time) => tUsage("resetsAt", { time }),
            }}
          />

          <AudioQuotaBadge
            quota={audioQuotaQuery.data ?? null}
            loading={audioQuotaQuery.isPending}
            unavailable={audioQuotaQuery.isError}
            labels={{
              label: tAudioQuota("label"),
              loading: tAudioQuota("loading"),
              unavailable: tAudioQuota("unavailable"),
              paused: tAudioQuota("paused"),
              formatLeftDay: (remaining, limit) =>
                tAudioQuota("leftDay", { remaining, limit }),
              formatLeftWeek: (remaining, limit) =>
                tAudioQuota("leftWeek", { remaining, limit }),
              formatResetsAtTime: (time) =>
                tAudioQuota("resetsAtTime", { time }),
              formatResetsAtDate: (date) =>
                tAudioQuota("resetsAtDate", { date }),
              formatPromoCredits: (credits) =>
                tAudioQuota("promoCredits", { credits }),
              formatPromoExpires: (date) =>
                tAudioQuota("promoExpires", { date }),
            }}
          />
        </div>

        <AddWordForm
          submitting={addWordMutation.isPending}
          error={addWordErrorCode ? formatAddWordError(addWordErrorCode) : null}
          showVerifyEmailLink={addWordErrorCode === "EMAIL_NOT_VERIFIED"}
          verifyEmailHref="/account"
          viewAllHref="/words"
          onAdd={handleAddWord}
          onClearError={() => setAddWordErrorCode(null)}
          labels={{
            title: tWords("addTitle"),
            description: tWords("addDescription"),
            inputLabel: tWords("inputLabel"),
            inputPlaceholder: tWords("inputPlaceholder"),
            submit: tWords("submit"),
            submitting: tWords("submitting"),
            wordRequired: tWords("wordRequired"),
            wordTooLong: tWords("wordTooLong"),
            viewAllLink: tWords("viewAllLink"),
            verifyEmailLink: tTutor("verifyEmailLink"),
          }}
        />

        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
            {tFeed("heading")}
          </h1>
          <p className="text-sm text-muted-foreground">{tFeed("subheading")}</p>
        </div>

        {todayQuery.isPending ? (
          <div
            aria-label={tFeed("loadingLabel")}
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
              {tFeed("errorTitle")}
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {errorMessage}
            </p>
            <div className="mt-5">
              <Button
                type="button"
                className="min-h-12"
                onClick={() => {
                  void todayQuery.refetch();
                }}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                <span>{tFeed("retry")}</span>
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
              {tFeed("emptyTitle")}
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {today.reviews_total > 0
                ? tFeed("emptyWithReviewsDescription")
                : tFeed("emptyDescription")}
            </p>
            {today.reviews_total > 0 ? (
              <div className="mt-5">
                <Button asChild className="min-h-12">
                  <Link href="/review">{tFeed("goToReviews")}</Link>
                </Button>
              </div>
            ) : null}
          </section>
        ) : today ? (
          <div className="space-y-4">
            {today.new.map((card, index) => {
              const cardNotice = cardNotices[card.card_id];
              return (
                <CardPost
                  key={card.card_id}
                  card={card}
                  language={language}
                  positionLabel={`${format.number(index + 1)}/${format.number(today.new.length)}`}
                  audioUrl={null}
                  submitting={submittingCardId === card.card_id}
                  reported={reportedCardIds.has(card.card_id)}
                  reporting={reportingCardId === card.card_id}
                  disabled={
                    submittingCardId !== null &&
                    submittingCardId !== card.card_id
                  }
                  notice={
                    cardNotice
                      ? {
                          kind: cardNotice.kind,
                          text: tErrors(cardNotice.code),
                        }
                      : null
                  }
                  onGrade={(cardId, grade) => {
                    void handleGradeCard(cardId, grade);
                  }}
                  onOpenTutor={handleOpenTutor}
                  onReport={handleOpenReport}
                  labels={{
                    newCardBadge: tFeed("newCardBadge"),
                    personalTag: tStudy("personalTag"),
                    levelPrefix: tUi("levelPrefix"),
                    registers: {
                      formal: tRegisters("formal"),
                      neutral: tRegisters("neutral"),
                      informal: tRegisters("informal"),
                      slang: tRegisters("slang"),
                      vulgar: tRegisters("vulgar"),
                    },
                    showTranslation: tReveal("show"),
                    hideTranslation: tReveal("hide"),
                    usageNoteLabel: tReveal("usageNoteLabel"),
                    loadingContent: tReveal("loading"),
                    audioCaption: tFeed("audioCaption"),
                    gradeAgain: tFeed("gradeAgain"),
                    gradeGood: tFeed("gradeGood"),
                    submitting: tFeed("submitting"),
                    tutorAction: tTutor("openAction"),
                    reportAction: tReport("action"),
                    reportedAction: tReport("reported"),
                    reportingAction: tReport("submitting"),
                    audio: audioLabels,
                  }}
                />
              );
            })}
          </div>
        ) : null}
      </main>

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
          audio: audioLabels,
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
    </div>
  );
}
