import "server-only";
import { TRPCError, type TRPC_ERROR_CODE_KEY } from "@trpc/server";
import { ApiError } from "@/lib/api";
import type { AppErrorCode } from "@/lib/errors";
import type { ErrorCode } from "@/schema/errors";

export const FASTAPI_TO_TRPC: Record<
  ErrorCode,
  { trpcCode: TRPC_ERROR_CODE_KEY; appCode: AppErrorCode }
> = {
  BAD_REQUEST: { trpcCode: "BAD_REQUEST", appCode: "VALIDATION_ERROR" },
  VALIDATION_ERROR: {
    trpcCode: "UNPROCESSABLE_CONTENT",
    appCode: "VALIDATION_ERROR",
  },
  UNAUTHORIZED: { trpcCode: "UNAUTHORIZED", appCode: "UNAUTHORIZED" },
  FORBIDDEN: { trpcCode: "FORBIDDEN", appCode: "FORBIDDEN" },
  NOT_FOUND: { trpcCode: "NOT_FOUND", appCode: "NOT_FOUND" },
  METHOD_NOT_ALLOWED: {
    trpcCode: "METHOD_NOT_SUPPORTED",
    appCode: "METHOD_NOT_ALLOWED",
  },
  CONFLICT: { trpcCode: "CONFLICT", appCode: "CONFLICT" },
  TOO_MANY_REQUESTS: {
    trpcCode: "TOO_MANY_REQUESTS",
    appCode: "TOO_MANY_REQUESTS",
  },
  TEMPORARILY_UNAVAILABLE: {
    trpcCode: "SERVICE_UNAVAILABLE",
    appCode: "TEMPORARILY_UNAVAILABLE",
  },
  INTERNAL_ERROR: {
    trpcCode: "INTERNAL_SERVER_ERROR",
    appCode: "UNKNOWN_ERROR",
  },
  INVALID_CREDENTIALS: {
    trpcCode: "UNAUTHORIZED",
    appCode: "INVALID_CREDENTIALS",
  },
  WRONG_PASSWORD: { trpcCode: "FORBIDDEN", appCode: "WRONG_PASSWORD" },
  PASSWORD_NOT_SET: { trpcCode: "CONFLICT", appCode: "PASSWORD_NOT_SET" },
  EMAIL_IN_USE: { trpcCode: "CONFLICT", appCode: "EMAIL_IN_USE" },
  EMAIL_NOT_VERIFIED: { trpcCode: "FORBIDDEN", appCode: "EMAIL_NOT_VERIFIED" },
  INVALID_TIME_ZONE: {
    trpcCode: "UNPROCESSABLE_CONTENT",
    appCode: "INVALID_TIME_ZONE",
  },
  TIME_ZONE_CHANGE_LOCKED: {
    trpcCode: "CONFLICT",
    appCode: "TIME_ZONE_CHANGE_LOCKED",
  },
  INVALID_TOKEN: { trpcCode: "BAD_REQUEST", appCode: "INVALID_TOKEN" },
  INVALID_STATE: { trpcCode: "BAD_REQUEST", appCode: "INVALID_STATE" },
  ACCOUNT_EXISTS: { trpcCode: "CONFLICT", appCode: "ACCOUNT_EXISTS" },
  GOOGLE_LOGIN_DISABLED: {
    trpcCode: "SERVICE_UNAVAILABLE",
    appCode: "GOOGLE_LOGIN_DISABLED",
  },
  GOOGLE_LOGIN_FAILED: {
    trpcCode: "BAD_GATEWAY",
    appCode: "GOOGLE_LOGIN_FAILED",
  },
  CARD_NOT_DUE: { trpcCode: "CONFLICT", appCode: "CARD_NOT_DUE" },
  EXAM_LOCKED: { trpcCode: "CONFLICT", appCode: "EXAM_LOCKED" },
  EXAM_COOLDOWN: { trpcCode: "CONFLICT", appCode: "EXAM_COOLDOWN" },
  EXAM_EXPIRED: { trpcCode: "CONFLICT", appCode: "EXAM_EXPIRED" },
  EXAM_ALREADY_SUBMITTED: {
    trpcCode: "CONFLICT",
    appCode: "EXAM_ALREADY_SUBMITTED",
  },
  CARD_INCOMPLETE: { trpcCode: "CONFLICT", appCode: "CARD_INCOMPLETE" },
  LEVEL_BANDS_MISSING: {
    trpcCode: "CONFLICT",
    appCode: "LEVEL_BANDS_MISSING",
  },
  PROMPT_REJECTED: {
    trpcCode: "UNPROCESSABLE_CONTENT",
    appCode: "PROMPT_REJECTED",
  },
  AI_LIMIT_REACHED: {
    trpcCode: "TOO_MANY_REQUESTS",
    appCode: "AI_LIMIT_REACHED",
  },
  AI_UNAVAILABLE: {
    trpcCode: "SERVICE_UNAVAILABLE",
    appCode: "AI_UNAVAILABLE",
  },
  WORD_EXISTS: {
    trpcCode: "CONFLICT",
    appCode: "WORD_EXISTS",
  },
  STORAGE_UNAVAILABLE: {
    trpcCode: "SERVICE_UNAVAILABLE",
    appCode: "STORAGE_UNAVAILABLE",
  },
  ACCOUNT_PAUSED: { trpcCode: "FORBIDDEN", appCode: "ACCOUNT_PAUSED" },
  PAUSE_NOT_ALLOWED: { trpcCode: "FORBIDDEN", appCode: "PAUSE_NOT_ALLOWED" },
  ALREADY_PAUSED: { trpcCode: "CONFLICT", appCode: "ALREADY_PAUSED" },
  NOT_PAUSED: { trpcCode: "CONFLICT", appCode: "NOT_PAUSED" },
  PAUSE_MIN_DURATION_NOT_REACHED: {
    trpcCode: "CONFLICT",
    appCode: "PAUSE_MIN_DURATION_NOT_REACHED",
  },
  EXAM_ATTEMPT_OPEN: { trpcCode: "CONFLICT", appCode: "EXAM_ATTEMPT_OPEN" },
  PLAN_CHANGE_NOT_ALLOWED: {
    trpcCode: "CONFLICT",
    appCode: "PLAN_CHANGE_NOT_ALLOWED",
  },
  AUDIO_QUOTA_REACHED: {
    trpcCode: "TOO_MANY_REQUESTS",
    appCode: "AUDIO_QUOTA_REACHED",
  },
  AUDIO_DISABLED: {
    trpcCode: "SERVICE_UNAVAILABLE",
    appCode: "AUDIO_DISABLED",
  },
  DECK_LIMIT_REACHED: { trpcCode: "CONFLICT", appCode: "DECK_LIMIT_REACHED" },
  DECK_FULL: { trpcCode: "CONFLICT", appCode: "DECK_FULL" },
  DECK_LOCKED: { trpcCode: "CONFLICT", appCode: "DECK_LOCKED" },
  CARD_EXISTS: { trpcCode: "CONFLICT", appCode: "CARD_EXISTS" },
  CARD_CHECK_FAILED: {
    trpcCode: "UNPROCESSABLE_CONTENT",
    appCode: "CARD_CHECK_FAILED",
  },
  DECK_EMPTY: { trpcCode: "CONFLICT", appCode: "DECK_EMPTY" },
  APPEAL_NOT_ALLOWED: { trpcCode: "CONFLICT", appCode: "APPEAL_NOT_ALLOWED" },
};

// Never forward FastAPI's message or request_id; expose only fixed error codes for i18n lookup.
export function mapApiErrorToTRPCError(error: unknown): TRPCError {
  if (error instanceof TRPCError) {
    return error;
  }

  if (error instanceof ApiError) {
    if (error.code === "http_error") {
      if (error.apiCode) {
        const mapped = FASTAPI_TO_TRPC[error.apiCode];
        return new TRPCError({
          code: mapped.trpcCode,
          message: mapped.appCode,
        });
      }

      if (error.status === 429) {
        return new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "TOO_MANY_REQUESTS",
        });
      }
      if (error.status === 401) {
        return new TRPCError({
          code: "UNAUTHORIZED",
          message: "UNAUTHORIZED",
        });
      }
      if (error.status === 404) {
        return new TRPCError({
          code: "NOT_FOUND",
          message: "NOT_FOUND",
        });
      }
      if (error.status === 503) {
        return new TRPCError({
          code: "SERVICE_UNAVAILABLE",
          message: "TEMPORARILY_UNAVAILABLE",
        });
      }

      return new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "UNKNOWN_ERROR",
      });
    }

    if (
      error.code === "timeout" ||
      error.code === "network" ||
      error.code === "missing_config"
    ) {
      return new TRPCError({
        code: "SERVICE_UNAVAILABLE",
        message: "TEMPORARILY_UNAVAILABLE",
      });
    }

    return new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "UNKNOWN_ERROR",
    });
  }

  return new TRPCError({
    code: "INTERNAL_SERVER_ERROR",
    message: "UNKNOWN_ERROR",
  });
}
