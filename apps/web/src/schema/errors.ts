import { z } from "zod";

export const ErrorTypeSchema = z.enum([
  "validation",
  "authentication",
  "permission",
  "not_found",
  "conflict",
  "rate_limit",
  "unavailable",
  "upstream",
  "internal",
]);
export type ErrorType = z.infer<typeof ErrorTypeSchema>;

export const ErrorCodeSchema = z.enum([
  "BAD_REQUEST",
  "VALIDATION_ERROR",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "METHOD_NOT_ALLOWED",
  "CONFLICT",
  "TOO_MANY_REQUESTS",
  "TEMPORARILY_UNAVAILABLE",
  "INTERNAL_ERROR",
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
  "GOOGLE_LOGIN_DISABLED",
  "GOOGLE_LOGIN_FAILED",
  "CARD_NOT_DUE",
  "EXAM_LOCKED",
  "EXAM_COOLDOWN",
  "EXAM_EXPIRED",
  "EXAM_ALREADY_SUBMITTED",
  "CARD_INCOMPLETE",
  "LEVEL_BANDS_MISSING",
  "PROMPT_REJECTED",
  "AI_LIMIT_REACHED",
  "AI_UNAVAILABLE",
  "WORD_EXISTS",
  "STORAGE_UNAVAILABLE",
  "ACCOUNT_PAUSED",
  "PAUSE_NOT_ALLOWED",
  "ALREADY_PAUSED",
  "NOT_PAUSED",
  "PAUSE_MIN_DURATION_NOT_REACHED",
  "EXAM_ATTEMPT_OPEN",
  "PLAN_CHANGE_NOT_ALLOWED",
  "AUDIO_QUOTA_REACHED",
  "AUDIO_DISABLED",
  "DECK_LIMIT_REACHED",
  "DECK_FULL",
  "DECK_LOCKED",
  "CARD_EXISTS",
  "CARD_CHECK_FAILED",
  "DECK_EMPTY",
  "APPEAL_NOT_ALLOWED",
]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ApiErrorBodySchema = z.object({
  code: ErrorCodeSchema,
  type: ErrorTypeSchema,
  message: z.string(),
  request_id: z.string(),
});
export type ApiErrorBody = z.infer<typeof ApiErrorBodySchema>;

export const ApiErrorEnvelopeSchema = z.object({
  error: ApiErrorBodySchema,
});
export type ApiErrorEnvelope = z.infer<typeof ApiErrorEnvelopeSchema>;
