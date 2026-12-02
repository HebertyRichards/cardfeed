export const BILLING_ERROR_CODES = [
  "PAUSE_NOT_ALLOWED",
  "ALREADY_PAUSED",
  "NOT_PAUSED",
  "PAUSE_MIN_DURATION_NOT_REACHED",
  "EXAM_ATTEMPT_OPEN",
  "PLAN_CHANGE_NOT_ALLOWED",
  "EMAIL_NOT_VERIFIED",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "TOO_MANY_REQUESTS",
  "TEMPORARILY_UNAVAILABLE",
  "VALIDATION_ERROR",
  "UNKNOWN_ERROR",
] as const;

export type BillingErrorCode = (typeof BILLING_ERROR_CODES)[number];

const BILLING_ERROR_CODE_SET: ReadonlySet<string> = new Set(
  BILLING_ERROR_CODES,
);

export function extractSafeBillingErrorCode(error: unknown): BillingErrorCode {
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  ) {
    const code = (error as { message: string }).message;
    if (BILLING_ERROR_CODE_SET.has(code)) {
      return code as BillingErrorCode;
    }
  }
  return "UNKNOWN_ERROR";
}
