import { describe, expect, it } from "vitest";
import { extractSafeExamErrorCode } from "./exam-errors";
import { formatCountdown, getRemainingMs } from "./exam-time";

describe("exam time helpers", () => {
  it("computes remaining ms from API expires_at and fails closed on past or invalid timestamps", () => {
    const now = Date.parse("2026-12-01T15:00:00Z");

    expect(getRemainingMs("2026-12-01T15:05:30Z", now)).toBe(330_000);
    expect(getRemainingMs("2026-12-01T15:00:00Z", now)).toBe(0);
    expect(getRemainingMs("2026-12-01T14:59:59Z", now)).toBe(0);
    expect(getRemainingMs("not-a-timestamp", now)).toBe(0);
  });

  it("formats countdown durations cleanly", () => {
    expect(formatCountdown(0)).toBe("00:00");
    expect(formatCountdown(-5000)).toBe("00:00");
    expect(formatCountdown(100)).toBe("00:01");
    expect(formatCountdown(65_000)).toBe("01:05");
    expect(formatCountdown(30 * 60 * 1000)).toBe("30:00");
    expect(formatCountdown(3_661_000)).toBe("01:01:01");
  });
});

describe("extractSafeExamErrorCode", () => {
  it("keeps allowlisted exam codes and falls back to UNKNOWN_ERROR", () => {
    expect(extractSafeExamErrorCode(new Error("EXAM_LOCKED"))).toBe(
      "EXAM_LOCKED",
    );
    expect(extractSafeExamErrorCode(new Error("EXAM_COOLDOWN"))).toBe(
      "EXAM_COOLDOWN",
    );
    expect(extractSafeExamErrorCode(new Error("EXAM_EXPIRED"))).toBe(
      "EXAM_EXPIRED",
    );
    expect(extractSafeExamErrorCode(new Error("EXAM_ALREADY_SUBMITTED"))).toBe(
      "EXAM_ALREADY_SUBMITTED",
    );
    expect(extractSafeExamErrorCode(new Error("NOT_FOUND"))).toBe("NOT_FOUND");
    expect(extractSafeExamErrorCode(new Error("Internal SQL error"))).toBe(
      "UNKNOWN_ERROR",
    );
    expect(extractSafeExamErrorCode(null)).toBe("UNKNOWN_ERROR");
  });
});
