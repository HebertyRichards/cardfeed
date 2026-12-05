"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { CatalogAudioState } from "@/lib/catalog-audio";
import { extractSafeFeedErrorCode } from "@/lib/feed-errors";
import { shouldAutoPlayTutorReply } from "@/lib/tutor-audio";
import { useTRPC } from "@/server/trpc/client";
import { useAudioPlayerStore } from "@/stores/audio-player";

const PRESIGNED_CACHE_MS = 5 * 60_000;

export function useCatalogAudio({
  redirectNext,
  onAccountPaused,
}: {
  redirectNext: string;
  onAccountPaused?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();
  const tErrors = useTranslations("study.errors");

  const playAudio = useAudioPlayerStore((state) => state.play);

  const [audioByAssetId, setAudioByAssetId] = useState<
    Record<string, CatalogAudioState>
  >({});
  const selectionTokenRef = useRef(0);

  useEffect(() => {
    return () => {
      selectionTokenRef.current += 1;
    };
  }, []);

  const requestAudio = useCallback(
    async (assetId: string, playerId: string) => {
      const existing = audioByAssetId[assetId];
      if (existing?.status === "loading") return;

      if (existing?.status === "ready") {
        selectionTokenRef.current += 1;
        playAudio(playerId);
        return;
      }

      const requestToken = selectionTokenRef.current + 1;
      selectionTokenRef.current = requestToken;
      const startPlaySequence = useAudioPlayerStore.getState().playSequence;

      setAudioByAssetId((prev) => ({
        ...prev,
        [assetId]: { status: "loading" },
      }));

      try {
        const result = await queryClient.fetchQuery({
          ...trpc.audio.url.queryOptions({ audio_asset_id: assetId }),
          staleTime: PRESIGNED_CACHE_MS,
          retry: false,
        });

        setAudioByAssetId((prev) => ({
          ...prev,
          [assetId]: { status: "ready", url: result.url },
        }));

        if (
          shouldAutoPlayTutorReply({
            requestToken,
            currentToken: selectionTokenRef.current,
            startPlaySequence,
            currentPlaySequence: useAudioPlayerStore.getState().playSequence,
          })
        ) {
          playAudio(playerId);
        }
      } catch (error: unknown) {
        const code = extractSafeFeedErrorCode(error);
        if (code === "UNAUTHORIZED") {
          queryClient.clear();
          router.replace(`/login?next=${encodeURIComponent(redirectNext)}`);
          return;
        }

        if (code === "ACCOUNT_PAUSED") {
          onAccountPaused?.();
        }

        setAudioByAssetId((prev) => ({
          ...prev,
          [assetId]: {
            status: "error",
            error: tErrors(code),
          },
        }));
      }
    },
    [
      audioByAssetId,
      onAccountPaused,
      playAudio,
      queryClient,
      redirectNext,
      router,
      tErrors,
      trpc.audio.url,
    ],
  );

  return {
    audioByAssetId,
    requestAudio,
  };
}
