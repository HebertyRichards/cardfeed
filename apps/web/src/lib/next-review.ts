import { parseApiDateTime } from "@/i18n/format";

// 32-bit signed max delay for browser setTimeout; longer delays would overflow and fire immediately.
export const MAX_NEXT_REVIEW_DELAY_MS = 2_147_483_647;
// Small safety margin so the single refetch lands after the server clock passes next_review_at.
export const NEXT_REVIEW_BUFFER_MS = 250;

export function getNextReviewDelayMs(
  nextReviewAt: string | null | undefined,
  nowMs: number,
): number | null {
  if (!nextReviewAt) {
    return null;
  }

  const parsed = parseApiDateTime(nextReviewAt);
  if (!parsed) {
    return null;
  }

  const rawDelay = parsed.getTime() - nowMs;
  if (rawDelay <= 0) {
    return null;
  }

  const delayWithBuffer = rawDelay + NEXT_REVIEW_BUFFER_MS;
  if (delayWithBuffer > MAX_NEXT_REVIEW_DELAY_MS) {
    return null;
  }

  return delayWithBuffer;
}
