import { ErrorCodeSchema, type ErrorCode } from "@/schema/errors";

export const APP_ERROR_CODES = [
  ...ErrorCodeSchema.options,
  "UNKNOWN_ERROR",
] as const;

export type AppErrorCode = ErrorCode | "UNKNOWN_ERROR";

const APP_ERROR_CODE_SET: ReadonlySet<string> = new Set(APP_ERROR_CODES);

export function extractSafeErrorCode(error: unknown): AppErrorCode {
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  ) {
    const code = (error as { message: string }).message;
    if (APP_ERROR_CODE_SET.has(code)) {
      return code as AppErrorCode;
    }
  }
  return "UNKNOWN_ERROR";
}
