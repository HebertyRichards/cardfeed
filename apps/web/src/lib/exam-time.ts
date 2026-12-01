import { parseApiDateTime } from "@/i18n/format";

export function getRemainingMs(expiresAt: string, nowMs: number): number {
  const deadline = parseApiDateTime(expiresAt);
  if (!deadline) {
    return 0;
  }
  return Math.max(0, deadline.getTime() - nowMs);
}

export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.ceil(Math.max(0, remainingMs) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}
