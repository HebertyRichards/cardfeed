import { describe, expect, it } from "vitest";
import {
  getNextReviewDelayMs,
  MAX_NEXT_REVIEW_DELAY_MS,
  NEXT_REVIEW_BUFFER_MS,
} from "./next-review";

describe("getNextReviewDelayMs", () => {
  const NOW = Date.parse("2026-12-05T14:00:00.000Z");

  it("returns exact remaining delay plus buffer when next_review_at is in the future", () => {
    expect(getNextReviewDelayMs("2026-12-05T14:10:00.000Z", NOW)).toBe(
      10 * 60 * 1000 + NEXT_REVIEW_BUFFER_MS,
    );
  });

  it("returns null when next_review_at is null, empty, invalid, or not in the future", () => {
    expect(getNextReviewDelayMs(null, NOW)).toBeNull();
    expect(getNextReviewDelayMs(undefined, NOW)).toBeNull();
    expect(getNextReviewDelayMs("not-a-date", NOW)).toBeNull();
    expect(getNextReviewDelayMs("2026-12-05T14:00:00.000Z", NOW)).toBeNull();
    expect(getNextReviewDelayMs("2026-12-05T13:59:59.000Z", NOW)).toBeNull();
  });

  it("returns null when delay would overflow 32-bit setTimeout", () => {
    const tooFar = new Date(NOW + MAX_NEXT_REVIEW_DELAY_MS + 1000).toISOString();
    expect(getNextReviewDelayMs(tooFar, NOW)).toBeNull();
  });
});
