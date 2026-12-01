export const EXAM_ERROR_CODES = [
  "EXAM_LOCKED",
  "EXAM_COOLDOWN",
  "EXAM_EXPIRED",
  "EXAM_ALREADY_SUBMITTED",
  "ACCOUNT_PAUSED",
  "NOT_FOUND",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "TOO_MANY_REQUESTS",
  "TEMPORARILY_UNAVAILABLE",
  "VALIDATION_ERROR",
  "UNKNOWN_ERROR",
] as const;

export type ExamErrorCode = (typeof EXAM_ERROR_CODES)[number];

const EXAM_ERROR_CODE_SET: ReadonlySet<string> = new Set(EXAM_ERROR_CODES);

export function extractSafeExamErrorCode(error: unknown): ExamErrorCode {
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  ) {
    const code = (error as { message: string }).message;
    if (EXAM_ERROR_CODE_SET.has(code)) {
      return code as ExamErrorCode;
    }
  }
  return "UNKNOWN_ERROR";
}
