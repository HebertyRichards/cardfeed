"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import {
  StoryReviewDeck,
  type StoryGradeResult,
} from "@/components/features/StoryReviewDeck";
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
  const tErrors = useTranslations("study.errors");
  const tUi = useTranslations("ui");
  const tAudio = useTranslations("ui.audio");

  const [refreshingAfterDeck, setRefreshingAfterDeck] = useState(false);
  const [lastQuietNoticeCode, setLastQuietNoticeCode] =
    useState<SrsErrorCode | null>(null);

  const todayQuery = useQuery({
    ...trpc.srs.today.queryOptions({ language }),
    retry: false,
  });

  const reviewMutation = useMutation(trpc.srs.review.mutationOptions());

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

      if (code === "CARD_NOT_DUE" || code === "NOT_FOUND") {
        setLastQuietNoticeCode(code);
        return { status: "quiet", message: tErrors(code) };
      }

      return { status: "error", message: tErrors(code) };
    }
  }

  function handleDeckComplete() {
    setRefreshingAfterDeck(true);
    void todayQuery.refetch().finally(() => {
      setRefreshingAfterDeck(false);
    });
  }

  const cards = todayQuery.data?.reviews ?? [];
  const deckKey = cards.map((card) => card.card_id).join(",");
  const errorMessage = todayQuery.isError
    ? tErrors(extractSafeSrsErrorCode(todayQuery.error))
    : null;

  return (
    <main className="min-h-dvh bg-background">
      <StoryReviewDeck
        key={deckKey}
        cards={cards}
        language={language}
        loading={todayQuery.isPending || refreshingAfterDeck}
        error={errorMessage}
        quietNotice={lastQuietNoticeCode ? tErrors(lastQuietNoticeCode) : null}
        closeHref="/feed"
        onGrade={handleGrade}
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
          exampleLabel: tReview("exampleLabel"),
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
    </main>
  );
}
