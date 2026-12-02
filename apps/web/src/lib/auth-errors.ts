export const AUTH_ERROR_CODES = [
  "INVALID_CREDENTIALS",
  "WRONG_PASSWORD",
  "PASSWORD_NOT_SET",
  "EMAIL_IN_USE",
  "EMAIL_NOT_VERIFIED",
  "INVALID_TIME_ZONE",
  "TIME_ZONE_CHANGE_LOCKED",
  "INVALID_TOKEN",
  "INVALID_STATE",
  "ACCOUNT_EXISTS",
  "TOO_MANY_REQUESTS",
  "GOOGLE_LOGIN_DISABLED",
  "GOOGLE_LOGIN_FAILED",
  "TEMPORARILY_UNAVAILABLE",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "VALIDATION_ERROR",
  "UNKNOWN_ERROR",
] as const;

export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[number];

const AUTH_ERROR_CODE_SET: ReadonlySet<string> = new Set(AUTH_ERROR_CODES);

export function extractSafeAuthErrorCode(error: unknown): AuthErrorCode {
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  ) {
    const code = (error as { message: string }).message;
    if (AUTH_ERROR_CODE_SET.has(code)) {
      return code as AuthErrorCode;
    }
  }
  return "UNKNOWN_ERROR";
}

export const GOOGLE_CALLBACK_ERROR_CODES = [
  "cancelled",
  "invalid_state",
  "account_exists",
  "rate_limited",
  "google_disabled",
  "google_failed",
  "unavailable",
] as const;

export type GoogleCallbackErrorCode =
  (typeof GOOGLE_CALLBACK_ERROR_CODES)[number];

const GOOGLE_CALLBACK_ERROR_SET: ReadonlySet<string> = new Set(
  GOOGLE_CALLBACK_ERROR_CODES,
);

export function parseGoogleCallbackError(
  value: string | null | undefined,
): GoogleCallbackErrorCode | null {
  if (!value) {
    return null;
  }
  return GOOGLE_CALLBACK_ERROR_SET.has(value)
    ? (value as GoogleCallbackErrorCode)
    : null;
}

export const LOGIN_NOTICE_CODES = [
  "password_reset",
  "email_changed",
] as const;

export type LoginNoticeCode = (typeof LOGIN_NOTICE_CODES)[number];

const LOGIN_NOTICE_SET: ReadonlySet<string> = new Set(LOGIN_NOTICE_CODES);

export function parseLoginNotice(
  value: string | null | undefined,
): LoginNoticeCode | null {
  if (!value) {
    return null;
  }
  return LOGIN_NOTICE_SET.has(value) ? (value as LoginNoticeCode) : null;
}
