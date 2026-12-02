export const SRS_ERROR_CODES = [
  "CARD_NOT_DUE",
  "EMAIL_NOT_VERIFIED",
  "WORD_EXISTS",
  "PROMPT_REJECTED",
  "AI_LIMIT_REACHED",
  "AI_UNAVAILABLE",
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

export type SrsErrorCode = (typeof SRS_ERROR_CODES)[number];

const SRS_ERROR_CODE_SET: ReadonlySet<string> = new Set(SRS_ERROR_CODES);

export function extractSafeSrsErrorCode(error: unknown): SrsErrorCode {
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  ) {
    const code = (error as { message: string }).message;
    if (SRS_ERROR_CODE_SET.has(code)) {
      return code as SrsErrorCode;
    }
  }
  return "UNKNOWN_ERROR";
}
