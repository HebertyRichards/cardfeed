"use client";

import { useEffect, useRef } from "react";
import { getNextReviewDelayMs } from "./next-review";

// Schedules a single refetch timer when next_review_at (BR-003) is in the future; never polls.
export function useNextReviewRefresh(
  nextReviewAt: string | null | undefined,
  onDue: () => void,
): void {
  const onDueRef = useRef(onDue);
  useEffect(() => {
    onDueRef.current = onDue;
  }, [onDue]);

  useEffect(() => {
    const delayMs = getNextReviewDelayMs(nextReviewAt, Date.now());
    if (delayMs === null) {
      return;
    }

    const timer = window.setTimeout(() => {
      onDueRef.current();
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [nextReviewAt]);
}
