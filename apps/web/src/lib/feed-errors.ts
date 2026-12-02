export const FEED_ERROR_CODES = [
  "EMAIL_NOT_VERIFIED",
  "PROMPT_REJECTED",
  "AI_LIMIT_REACHED",
  "AI_UNAVAILABLE",
  "AUDIO_QUOTA_REACHED",
  "AUDIO_DISABLED",
  "STORAGE_UNAVAILABLE",
  "ACCOUNT_PAUSED",
  "NOT_FOUND",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "TOO_MANY_REQUESTS",
  "TEMPORARILY_UNAVAILABLE",
  "VALIDATION_ERROR",
  "UNKNOWN_ERROR",
] as const;

export type FeedErrorCode = (typeof FEED_ERROR_CODES)[number];

const FEED_ERROR_CODE_SET: ReadonlySet<string> = new Set(FEED_ERROR_CODES);

export function extractSafeFeedErrorCode(error: unknown): FeedErrorCode {
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  ) {
    const code = (error as { message: string }).message;
    if (FEED_ERROR_CODE_SET.has(code)) {
      return code as FeedErrorCode;
    }
  }
  return "UNKNOWN_ERROR";
}
