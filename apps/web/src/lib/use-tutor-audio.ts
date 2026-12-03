"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { formatApiDateTime, formatApiTime } from "@/i18n/format";
import { extractSafeFeedErrorCode } from "@/lib/feed-errors";
import {
  isTutorReplyAudioPlayable,
  shouldAutoPlayTutorReply,
  type TutorReplyAudioState,
} from "@/lib/tutor-audio";
import { useLocalTimeZone } from "@/lib/use-local-time-zone";
import type { AudioQuotaOut } from "@/schema/quota";
import { useTRPC } from "@/server/trpc/client";
import { useAudioPlayerStore } from "@/stores/audio-player";

export function useTutorAudio({
  redirectNext,
  quota,
  onAccountPaused,
}: {
  redirectNext: string;
  quota: AudioQuotaOut | null;
  onAccountPaused?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpc = useTRPC();
  const format = useFormatter();
  const localTimeZone = useLocalTimeZone();
  const tTutor = useTranslations("study.tutor");
  const tErrors = useTranslations("study.errors");

  const playAudio = useAudioPlayerStore((state) => state.play);

  const [audioDisabled, setAudioDisabled] = useState(false);
  const [audioByMessage, setAudioByMessage] = useState<
    Record<string, TutorReplyAudioState>
  >({});
  const selectionTokenRef = useRef(0);

  useEffect(() => {
    return () => {
      selectionTokenRef.current += 1;
    };
  }, []);

  const { mutateAsync: requestTutorAudio } = useMutation(
    trpc.audio.tutorReply.mutationOptions(),
  );

  const formatQuotaReachedMessage = useCallback(
    (source: AudioQuotaOut | null): string => {
      if (source && typeof source.resets_at === "string") {
        if (source.period === "day") {
          const time = formatApiTime(format, source.resets_at, localTimeZone);
          if (time) return tTutor("audioQuotaReachedAtTime", { time });
        } else {
          const date = formatApiDateTime(
            format,
            source.resets_at,
            localTimeZone,
          );
          if (date) return tTutor("audioQuotaReachedAtDate", { date });
        }
      }
      return tErrors("AUDIO_QUOTA_REACHED");
    },
    [format, localTimeZone, tErrors, tTutor],
  );

  const handleListenReply = useCallback(
    async (messageId: string) => {
      if (audioDisabled) return;

      const existing = audioByMessage[messageId];
      if (existing?.status === "loading") return;

      if (isTutorReplyAudioPlayable(existing, Date.now())) {
        selectionTokenRef.current += 1;
        playAudio(`tutor-reply:${messageId}`);
        return;
      }

      const requestToken = selectionTokenRef.current + 1;
      selectionTokenRef.current = requestToken;
      const startPlaySequence = useAudioPlayerStore.getState().playSequence;

      setAudioByMessage((prev) => ({
        ...prev,
        [messageId]: { status: "loading" },
      }));

      try {
        const result = await requestTutorAudio({
          message_id: messageId,
        });
        const parsedExpiry = Date.parse(result.expires_at);
        setAudioByMessage((prev) => ({
          ...prev,
          [messageId]: {
            status: "ready",
            url: result.url,
            expiresAtMs: Number.isNaN(parsedExpiry) ? undefined : parsedExpiry,
          },
        }));
        if (
          shouldAutoPlayTutorReply({
            requestToken,
            currentToken: selectionTokenRef.current,
            startPlaySequence,
            currentPlaySequence: useAudioPlayerStore.getState().playSequence,
          })
        ) {
          playAudio(`tutor-reply:${messageId}`);
        }
        void queryClient.invalidateQueries({
          queryKey: trpc.quota.audio.queryKey(),
        });
      } catch (error: unknown) {
        const code = extractSafeFeedErrorCode(error);
        if (code === "UNAUTHORIZED") {
          queryClient.clear();
          router.replace(`/login?next=${encodeURIComponent(redirectNext)}`);
          return;
        }

        if (code === "AUDIO_DISABLED") {
          setAudioDisabled(true);
          setAudioByMessage((prev) => {
            const next = { ...prev };
            delete next[messageId];
            return next;
          });
          return;
        }

        if (code === "ACCOUNT_PAUSED") {
          onAccountPaused?.();
          setAudioByMessage((prev) => ({
            ...prev,
            [messageId]: {
              status: "error",
              error: tErrors("ACCOUNT_PAUSED"),
              canRetry: false,
            },
          }));
          return;
        }

        if (code === "AUDIO_QUOTA_REACHED") {
          let latestQuota = quota;
          if (!latestQuota) {
            latestQuota = await queryClient
              .fetchQuery(trpc.quota.audio.queryOptions())
              .catch(() => null);
          } else {
            void queryClient.invalidateQueries({
              queryKey: trpc.quota.audio.queryKey(),
            });
          }
          setAudioByMessage((prev) => ({
            ...prev,
            [messageId]: {
              status: "error",
              error: formatQuotaReachedMessage(latestQuota),
              canRetry: false,
            },
          }));
          return;
        }

        if (code === "AI_UNAVAILABLE") {
          void queryClient.invalidateQueries({
            queryKey: trpc.quota.audio.queryKey(),
          });
          setAudioByMessage((prev) => ({
            ...prev,
            [messageId]: {
              status: "error",
              error: tTutor("audioUnavailableRefunded"),
              canRetry: true,
            },
          }));
          return;
        }

        if (code === "EMAIL_NOT_VERIFIED") {
          setAudioByMessage((prev) => ({
            ...prev,
            [messageId]: {
              status: "error",
              error: tErrors("EMAIL_NOT_VERIFIED"),
              showVerifyEmailLink: true,
              canRetry: false,
            },
          }));
          return;
        }

        setAudioByMessage((prev) => ({
          ...prev,
          [messageId]: {
            status: "error",
            error: tErrors(code),
            canRetry: code !== "NOT_FOUND",
          },
        }));
      }
    },
    [
      audioByMessage,
      audioDisabled,
      formatQuotaReachedMessage,
      onAccountPaused,
      playAudio,
      queryClient,
      quota,
      redirectNext,
      router,
      tErrors,
      tTutor,
      trpc.quota.audio,
      requestTutorAudio,
    ],
  );

  return {
    audioDisabled,
    replyAudioByMessageId: audioByMessage,
    handleListenReply,
  };
}
