"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  StoryReviewDeck,
  type StoryGradeResult,
} from "@/components/features/StoryReviewDeck";
import type { Messages } from "@/lib/i18n";
import { extractSafeSrsErrorCode } from "@/lib/srs-errors";
import type { Language } from "@/schema/curriculum";
import type { ReviewGrade } from "@/schema/srs";
import { useTRPC } from "@/server/trpc/client";

export function ReviewPageClient({
  language,
  messages,
  uiMessages,
}: {
  language: Language;
  messages: Messages["study"];
  uiMessages: Messages["ui"];
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();

  const [refreshingAfterDeck, setRefreshingAfterDeck] = useState(false);
  const [lastQuietNotice, setLastQuietNotice] = useState<string | null>(null);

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
      setLastQuietNotice(null);
      return { status: "ok" };
    } catch (error: unknown) {
      const code = extractSafeSrsErrorCode(error);
      if (code === "UNAUTHORIZED") {
        queryClient.clear();
        router.replace("/login?next=/review");
        return { status: "error", message: messages.errors.UNAUTHORIZED };
      }

      if (code === "CARD_NOT_DUE" || code === "NOT_FOUND") {
        const message = messages.errors[code];
        setLastQuietNotice(message);
        return { status: "quiet", message };
      }

      return { status: "error", message: messages.errors[code] };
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
    ? messages.errors[extractSafeSrsErrorCode(todayQuery.error)]
    : null;

  return (
    <main className="min-h-dvh bg-background">
      <StoryReviewDeck
        key={deckKey}
        cards={cards}
        language={language}
        loading={todayQuery.isPending || refreshingAfterDeck}
        error={errorMessage}
        quietNotice={lastQuietNotice}
        closeHref="/feed"
        onGrade={handleGrade}
        onComplete={handleDeckComplete}
        onRetry={() => {
          void todayQuery.refetch();
        }}
        labels={{
          closeLabel: messages.review.closeLabel,
          levelPrefix: uiMessages.levelPrefix,
          progressLabel: messages.review.progressLabel,
          tapToReveal: messages.review.tapToReveal,
          translationLabel: messages.review.translationLabel,
          exampleLabel: messages.review.exampleLabel,
          gradeAgain: messages.review.gradeAgain,
          gradeGood: messages.review.gradeGood,
          againHint: messages.review.againHint,
          goodHint: messages.review.goodHint,
          swipeHint: messages.review.swipeHint,
          submitting: messages.review.submitting,
          loadingTitle: messages.review.loadingTitle,
          emptyTitle: messages.review.emptyTitle,
          emptyDescription: messages.review.emptyDescription,
          backToFeed: messages.review.backToFeed,
          errorTitle: messages.review.errorTitle,
          retry: messages.review.retry,
          audioCaption: messages.review.audioCaption,
          audio: uiMessages.audio,
        }}
      />
    </main>
  );
}
