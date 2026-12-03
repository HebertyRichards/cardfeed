import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api";
import { extractSafeErrorCode } from "@/lib/errors";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import ptBR from "@/messages/pt-BR.json";
import { FASTAPI_TO_TRPC, mapApiErrorToTRPCError } from "@/server/trpc/errors";
import {
  ApiErrorEnvelopeSchema,
  ErrorCodeSchema,
  ErrorTypeSchema,
  type ErrorCode,
} from "./errors";

function readApiErrorCodes(): string[] {
  const errorCodesPath = path.resolve(
    process.cwd(),
    "../api/app/core/error_codes.py",
  );
  const source = readFileSync(errorCodesPath, "utf8");
  const lines = source.split(/\r?\n/);

  let inEnum = false;
  const codes: string[] = [];

  for (const line of lines) {
    if (!inEnum) {
      if (/^class\s+ErrorCode\b/.test(line)) {
        inEnum = true;
      }
      continue;
    }

    if (line.length > 0 && !/^\s/.test(line)) {
      break;
    }

    const match = /^\s+([A-Z][A-Z0-9_]*)\s*=\s*"([A-Z][A-Z0-9_]*)"/.exec(line);
    if (match) {
      expect(match[1]).toBe(match[2]);
      codes.push(match[1]!);
    }
  }

  return codes;
}

const ERROR_MESSAGES_BY_LOCALE = {
  "pt-BR": ptBR.errors,
  en: en.errors,
  es: es.errors,
} as const;

describe("error schemas", () => {
  it("strips extra fields from the FastAPI error envelope", () => {
    const parsed = ApiErrorEnvelopeSchema.parse({
      error: {
        code: "INVALID_CREDENTIALS",
        type: "authentication",
        message: "Incorrect email or password",
        request_id: "req-123",
        stack: "internal stack trace",
      },
      debug_meta: { host: "api-1" },
    });

    expect(parsed).toEqual({
      error: {
        code: "INVALID_CREDENTIALS",
        type: "authentication",
        message: "Incorrect email or password",
        request_id: "req-123",
      },
    });
    expect("debug_meta" in parsed).toBe(false);
    expect("stack" in parsed.error).toBe(false);
  });

  it("rejects unknown or over-long error codes and types", () => {
    expect(ErrorCodeSchema.safeParse("E".repeat(200)).success).toBe(false);
    expect(ErrorTypeSchema.safeParse("t".repeat(200)).success).toBe(false);

    expect(
      ApiErrorEnvelopeSchema.safeParse({
        error: {
          code: "UNKNOWN_CODE_" + "X".repeat(200),
          type: "authentication",
          message: "fail",
          request_id: "req-1",
        },
      }).success,
    ).toBe(false);

    expect(
      ApiErrorEnvelopeSchema.safeParse({
        error: {
          code: "INTERNAL_ERROR",
          type: "unknown_" + "y".repeat(200),
          message: "fail",
          request_id: "req-1",
        },
      }).success,
    ).toBe(false);
  });

  it("matches every ErrorCode in apps/api/app/core/error_codes.py with tRPC mapping and i18n messages", () => {
    const apiCodes = readApiErrorCodes();
    expect(apiCodes.length).toBeGreaterThan(20);

    const webCodeSet = new Set<string>(ErrorCodeSchema.options);
    const missingFromWeb = apiCodes.filter((code) => !webCodeSet.has(code));
    expect(missingFromWeb, "API error codes missing from ErrorCodeSchema").toEqual(
      [],
    );

    const apiCodeSet = new Set(apiCodes);
    const extraInWeb = ErrorCodeSchema.options.filter(
      (code) => !apiCodeSet.has(code),
    );
    expect(extraInWeb, "Stale error codes in ErrorCodeSchema").toEqual([]);

    for (const code of apiCodes as ErrorCode[]) {
      const mapping = FASTAPI_TO_TRPC[code];
      expect(mapping, `Missing FASTAPI_TO_TRPC mapping for ${code}`).toBeDefined();

      const mapped = mapApiErrorToTRPCError(
        new ApiError("http_error", `API error ${code}`, {
          status: 400,
          apiCode: code,
        }),
      );
      expect(mapped.code).toBe(mapping.trpcCode);
      expect(mapped.message).toBe(mapping.appCode);

      if (code !== "INTERNAL_ERROR") {
        expect(
          mapped.message,
          `Error code ${code} must not silently fall back to UNKNOWN_ERROR`,
        ).not.toBe("UNKNOWN_ERROR");
      }

      for (const [locale, messages] of Object.entries(ERROR_MESSAGES_BY_LOCALE)) {
        const text = messages[code];
        expect(typeof text, `${locale} missing errors.${code}`).toBe("string");
        expect(text.trim().length, `${locale} empty errors.${code}`).toBeGreaterThan(0);
      }
    }

    for (const [locale, messages] of Object.entries(ERROR_MESSAGES_BY_LOCALE)) {
      expect(messages.UNKNOWN_ERROR.trim().length, `${locale} UNKNOWN_ERROR`).toBeGreaterThan(
        0,
      );
    }
  });

  it("maps newly added and previously generic codes to specific tRPC and app error codes", () => {
    const cases: Array<{
      apiCode: ErrorCode;
      trpcCode: string;
      appCode: string;
    }> = [
      {
        apiCode: "PLAN_CHANGE_NOT_ALLOWED",
        trpcCode: "CONFLICT",
        appCode: "PLAN_CHANGE_NOT_ALLOWED",
      },
      { apiCode: "CONFLICT", trpcCode: "CONFLICT", appCode: "CONFLICT" },
      {
        apiCode: "METHOD_NOT_ALLOWED",
        trpcCode: "METHOD_NOT_SUPPORTED",
        appCode: "METHOD_NOT_ALLOWED",
      },
      {
        apiCode: "TIME_ZONE_CHANGE_LOCKED",
        trpcCode: "CONFLICT",
        appCode: "TIME_ZONE_CHANGE_LOCKED",
      },
      {
        apiCode: "CARD_INCOMPLETE",
        trpcCode: "CONFLICT",
        appCode: "CARD_INCOMPLETE",
      },
      {
        apiCode: "LEVEL_BANDS_MISSING",
        trpcCode: "CONFLICT",
        appCode: "LEVEL_BANDS_MISSING",
      },
      {
        apiCode: "STORAGE_UNAVAILABLE",
        trpcCode: "SERVICE_UNAVAILABLE",
        appCode: "STORAGE_UNAVAILABLE",
      },
      {
        apiCode: "AUDIO_QUOTA_REACHED",
        trpcCode: "TOO_MANY_REQUESTS",
        appCode: "AUDIO_QUOTA_REACHED",
      },
      {
        apiCode: "AUDIO_DISABLED",
        trpcCode: "SERVICE_UNAVAILABLE",
        appCode: "AUDIO_DISABLED",
      },
      {
        apiCode: "DECK_LIMIT_REACHED",
        trpcCode: "CONFLICT",
        appCode: "DECK_LIMIT_REACHED",
      },
      {
        apiCode: "DECK_FULL",
        trpcCode: "CONFLICT",
        appCode: "DECK_FULL",
      },
      {
        apiCode: "DECK_LOCKED",
        trpcCode: "CONFLICT",
        appCode: "DECK_LOCKED",
      },
      {
        apiCode: "CARD_EXISTS",
        trpcCode: "CONFLICT",
        appCode: "CARD_EXISTS",
      },
      {
        apiCode: "CARD_CHECK_FAILED",
        trpcCode: "UNPROCESSABLE_CONTENT",
        appCode: "CARD_CHECK_FAILED",
      },
      {
        apiCode: "DECK_EMPTY",
        trpcCode: "CONFLICT",
        appCode: "DECK_EMPTY",
      },
      {
        apiCode: "APPEAL_NOT_ALLOWED",
        trpcCode: "CONFLICT",
        appCode: "APPEAL_NOT_ALLOWED",
      },
    ];

    for (const entry of cases) {
      const mapped = mapApiErrorToTRPCError(
        new ApiError("http_error", "API error", {
          status: 409,
          apiCode: entry.apiCode,
        }),
      );
      expect(mapped.code).toBe(entry.trpcCode);
      expect(mapped.message).toBe(entry.appCode);
      expect(extractSafeErrorCode(mapped)).toBe(entry.appCode);
    }

    expect(extractSafeErrorCode(new Error("SECRET_SQL_ERROR"))).toBe(
      "UNKNOWN_ERROR",
    );
    expect(extractSafeErrorCode(null)).toBe("UNKNOWN_ERROR");
  });
});
