"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, BookmarkPlus, RefreshCw } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { AddWordForm } from "@/components/features/AddWordForm";
import { AiUsageBadge } from "@/components/features/AiUsageBadge";
import { AudioQuotaBadge } from "@/components/features/AudioQuotaBadge";
import { DeleteWordDialog } from "@/components/features/DeleteWordDialog";
import { PersonalWordCard } from "@/components/features/PersonalWordCard";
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
import type { StudyCardOut } from "@/schema/srs";
import { useTRPC } from "@/server/trpc/client";

export function WordsPageClient({ language }: { language: Language }) {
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
  const tErrors = useTranslations("study.errors");
  const tUi = useTranslations("ui");
  const tReveal = useTranslations("ui.textReveal");
  const tAudio = useTranslations("ui.audio");

  const [addWordErrorCode, setAddWordErrorCode] = useState<SrsErrorCode | null>(
    null,
  );
  const [pendingDeleteCard, setPendingDeleteCard] =
    useState<StudyCardOut | null>(null);
  const [deletingCardId, setDeletingCardId] = useState<string | null>(null);
  const [deleteErrorCode, setDeleteErrorCode] = useState<SrsErrorCode | null>(
    null,
  );
  const [activeTutorCardId, setActiveTutorCardId] = useState<string | null>(
    null,
  );
  const [tutorSendErrorCode, setTutorSendErrorCode] =
    useState<FeedErrorCode | null>(null);
  const [toast, setToast] = useState<{
    id: number;
    tone: "success" | "error" | "info";
    message: string;
  } | null>(null);

  const wordsQuery = useQuery({
    ...trpc.srs.words.queryOptions({ language }),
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
      redirectNext: "/words",
      quota: audioQuotaQuery.data ?? null,
    });

  const words = wordsQuery.data?.words ?? [];
  const activeTutorCard =
    activeTutorCardId !== null
      ? (words.find((w) => w.card_id === activeTutorCardId) ?? null)
      : null;

  const threadQuery = useQuery({
    ...trpc.feed.messages.queryOptions({
      card_id: activeTutorCardId ?? "00000000-0000-4000-8000-000000000000",
    }),
    enabled: activeTutorCard !== null,
    retry: false,
  });

  const addWordMutation = useMutation(trpc.srs.addWord.mutationOptions());
  const deleteWordMutation = useMutation(trpc.srs.deleteWord.mutationOptions());
  const sendMessageMutation = useMutation(
    trpc.feed.sendMessage.mutationOptions(),
  );

  useEffect(() => {
    if (!wordsQuery.isError) return;
    if (extractSafeSrsErrorCode(wordsQuery.error) === "UNAUTHORIZED") {
      queryClient.clear();
      router.replace("/login?next=/words");
    }
  }, [queryClient, router, wordsQuery.error, wordsQuery.isError]);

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
        wordsQuery.refetch(),
        queryClient.invalidateQueries({
          queryKey: trpc.srs.today.queryKey({ language }),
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
        router.replace("/login?next=/words");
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

  async function handleConfirmDelete() {
    if (!pendingDeleteCard || deletingCardId !== null) return;
    const cardId = pendingDeleteCard.card_id;
    setDeletingCardId(cardId);
    setDeleteErrorCode(null);

    try {
      await deleteWordMutation.mutateAsync({ card_id: cardId });
      setPendingDeleteCard(null);
      setToast({
        id: Date.now(),
        tone: "success",
        message: tWords("deletedToast"),
      });
      await Promise.all([
        wordsQuery.refetch(),
        queryClient.invalidateQueries({
          queryKey: trpc.srs.today.queryKey({ language }),
        }),
      ]);
    } catch (error: unknown) {
      const code = extractSafeSrsErrorCode(error);
      if (code === "UNAUTHORIZED") {
        queryClient.clear();
        router.replace("/login?next=/words");
        return;
      }
      setDeleteErrorCode(code);
      if (code === "NOT_FOUND") {
        void wordsQuery.refetch();
      }
    } finally {
      setDeletingCardId(null);
    }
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
        router.replace("/login?next=/words");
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

  const listErrorMessage = wordsQuery.isError
    ? tErrors(extractSafeSrsErrorCode(wordsQuery.error))
    : null;
  const threadLoadError = threadQuery.isError
    ? tErrors(extractSafeFeedErrorCode(threadQuery.error))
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
              aria-current="page"
              className="shrink-0 rounded-full bg-secondary px-2.5 py-1.5 text-xs font-semibold text-foreground sm:px-3"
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
              className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:px-3"
            >
              {tNav("account")}
            </Link>
            <WhatsNewHeaderButton />
          </nav>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6">
        <div className="space-y-1">
          <p className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest text-primary">
            {tWords("eyebrow")}
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">
            {tWords("heading")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {tWords("subheading")}
          </p>
        </div>

        <div className="space-y-2.5">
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
            verifyEmailLink: tTutor("verifyEmailLink"),
          }}
        />

        {wordsQuery.isPending ? (
          <div
            aria-label={tWords("loadingLabel")}
            aria-busy="true"
            className="space-y-4"
          >
            <PersonalWordCard loading />
            <PersonalWordCard loading />
          </div>
        ) : wordsQuery.isError ? (
          <section
            role="alert"
            data-testid="words-error"
            className="rounded-xl border border-destructive/40 bg-card p-6 text-center shadow-xs"
          >
            <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger-text">
              <AlertCircle className="size-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3 font-display text-lg font-semibold text-card-foreground">
              {tWords("errorTitle")}
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {listErrorMessage}
            </p>
            <div className="mt-5">
              <Button
                type="button"
                className="min-h-12"
                onClick={() => {
                  void wordsQuery.refetch();
                }}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                <span>{tWords("retry")}</span>
              </Button>
            </div>
          </section>
        ) : words.length === 0 ? (
          <section
            data-testid="words-empty"
            className="rounded-xl border border-border bg-card p-6 text-center shadow-xs sm:p-8"
          >
            <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <BookmarkPlus className="size-5" aria-hidden="true" />
            </div>
            <h2 className="mt-3 font-display text-xl font-semibold text-card-foreground">
              {tWords("emptyTitle")}
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {tWords("emptyDescription")}
            </p>
          </section>
        ) : (
          <div data-testid="words-list" className="space-y-4">
            {words.map((card) => (
              <PersonalWordCard
                key={card.card_id}
                card={card}
                language={language}
                deleting={deletingCardId === card.card_id}
                onOpenTutor={(cardId) => {
                  setTutorSendErrorCode(null);
                  setActiveTutorCardId(cardId);
                }}
                onDelete={(target) => {
                  setDeleteErrorCode(null);
                  setPendingDeleteCard(target);
                }}
                labels={{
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
                  tutorAction: tTutor("openAction"),
                  deleteAction: tWords("deleteAction"),
                }}
              />
            ))}
          </div>
        )}
      </main>

      <DeleteWordDialog
        open={pendingDeleteCard !== null}
        submitting={deletingCardId !== null}
        error={deleteErrorCode ? tErrors(deleteErrorCode) : null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingDeleteCard(null);
            setDeleteErrorCode(null);
          }
        }}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
        labels={{
          title: pendingDeleteCard
            ? tWords("deleteConfirmTitle", { word: pendingDeleteCard.front })
            : tWords("deleteConfirm"),
          description: tWords("deleteConfirmDescription"),
          cancel: tWords("deleteCancel"),
          confirm: tWords("deleteConfirm"),
          submitting: tWords("deleting"),
          close: tUi("close"),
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

      {toast ? (
        <div className="fixed bottom-4 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2">
          <Toast
            key={toast.id}
            message={toast.message}
            tone={toast.tone}
            closeLabel={tUi("close")}
            onDismiss={() => setToast(null)}
          />
        </div>
      ) : null}
    </div>
  );
}
