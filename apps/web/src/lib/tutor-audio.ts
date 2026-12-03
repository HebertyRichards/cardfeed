export const TUTOR_AUDIO_EXPIRY_BUFFER_MS = 30_000;

export type TutorReplyAudioState = {
  status: "loading" | "ready" | "error";
  url?: string;
  expiresAtMs?: number;
  error?: string;
  canRetry?: boolean;
  showVerifyEmailLink?: boolean;
};

export function isTutorReplyAudioPlayable(
  audio: TutorReplyAudioState | undefined,
  nowMs: number,
): audio is TutorReplyAudioState & { status: "ready"; url: string } {
  return (
    audio?.status === "ready" &&
    Boolean(audio.url) &&
    (audio.expiresAtMs === undefined ||
      nowMs < audio.expiresAtMs - TUTOR_AUDIO_EXPIRY_BUFFER_MS)
  );
}

export function shouldAutoPlayTutorReply({
  requestToken,
  currentToken,
  startPlaySequence,
  currentPlaySequence,
}: {
  requestToken: number;
  currentToken: number;
  startPlaySequence: number;
  currentPlaySequence: number;
}): boolean {
  return (
    currentToken === requestToken && currentPlaySequence === startPlaySequence
  );
}
