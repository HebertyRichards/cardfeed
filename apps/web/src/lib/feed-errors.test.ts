import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import ptBR from "@/messages/pt-BR.json";
import {
  extractSafeFeedErrorCode,
  FEED_ERROR_CODES,
} from "./feed-errors";
import { extractSafeSrsErrorCode, SRS_ERROR_CODES } from "./srs-errors";

const STUDY_ERRORS_BY_LOCALE = {
  "pt-BR": ptBR.study.errors,
  en: en.study.errors,
  es: es.study.errors,
} as const;

describe("feed and srs error extraction and message mapping", () => {
  it("extracts every known feed error code and maps unknown strings to UNKNOWN_ERROR", () => {
    for (const code of FEED_ERROR_CODES) {
      expect(extractSafeFeedErrorCode(new Error(code))).toBe(code);
    }

    expect(extractSafeFeedErrorCode(new Error("UNEXPECTED_INTERNAL"))).toBe(
      "UNKNOWN_ERROR",
    );
    expect(extractSafeFeedErrorCode(null)).toBe("UNKNOWN_ERROR");
    expect(extractSafeFeedErrorCode({})).toBe("UNKNOWN_ERROR");
  });

  it("extracts every known srs error code and maps unknown strings to UNKNOWN_ERROR", () => {
    for (const code of SRS_ERROR_CODES) {
      expect(extractSafeSrsErrorCode(new Error(code))).toBe(code);
    }

    expect(extractSafeSrsErrorCode(new Error("SECRET_DB_ERROR"))).toBe(
      "UNKNOWN_ERROR",
    );
    expect(extractSafeSrsErrorCode(undefined)).toBe("UNKNOWN_ERROR");
  });

  it("maps every tutor and personal words error code to a localized message in all locales", () => {
    const requiredCodes = [
      "EMAIL_NOT_VERIFIED",
      "NOT_FOUND",
      "PROMPT_REJECTED",
      "AI_LIMIT_REACHED",
      "AI_UNAVAILABLE",
      "WORD_EXISTS",
    ] as const;

    for (const [locale, messages] of Object.entries(STUDY_ERRORS_BY_LOCALE)) {
      for (const code of requiredCodes) {
        const text = messages[code];
        expect(typeof text, `${locale} missing ${code}`).toBe("string");
        expect(text.trim().length, `${locale} empty ${code}`).toBeGreaterThan(0);
      }

      for (const code of FEED_ERROR_CODES) {
        expect(messages[code]?.trim().length, `${locale} feed ${code}`).toBeGreaterThan(0);
      }

      for (const code of SRS_ERROR_CODES) {
        expect(messages[code]?.trim().length, `${locale} srs ${code}`).toBeGreaterThan(0);
      }
    }
  });
});
