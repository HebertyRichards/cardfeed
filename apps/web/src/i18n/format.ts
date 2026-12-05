import type { DateTimeFormatOptions, useFormatter } from "next-intl";

type IntlFormatter = ReturnType<typeof useFormatter>;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseApiDate(isoDate: string): Date | null {
  const match = ISO_DATE_RE.exec(isoDate.trim());
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }

  return parsed;
}

export function parseApiDateTime(isoDateTime: string): Date | null {
  const trimmed = isoDateTime.trim();
  if (!trimmed) {
    return null;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function resolveSafeTimeZone(
  timeZone: string | null | undefined,
): string {
  const trimmed = timeZone?.trim();
  if (!trimmed) {
    return "UTC";
  }

  try {
    Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return trimmed;
  } catch {
    return "UTC";
  }
}

export function formatApiDate(
  formatter: Pick<IntlFormatter, "dateTime">,
  isoDate: string,
  options?: DateTimeFormatOptions,
): string | null {
  const parsed = parseApiDate(isoDate);
  if (!parsed) {
    return null;
  }

  // API calendar dates (YYYY-MM-DD) are already resolved in the user's time zone.
  return formatter.dateTime(parsed, {
    dateStyle: "medium",
    ...options,
    timeZone: "UTC",
  });
}

export function formatApiDateTime(
  formatter: Pick<IntlFormatter, "dateTime">,
  isoDateTime: string,
  timeZone?: string | null,
  options?: DateTimeFormatOptions,
): string | null {
  const parsed = parseApiDateTime(isoDateTime);
  if (!parsed) {
    return null;
  }

  return formatter.dateTime(parsed, {
    dateStyle: "medium",
    timeStyle: "short",
    ...options,
    timeZone: resolveSafeTimeZone(timeZone),
  });
}

export function formatApiTime(
  formatter: Pick<IntlFormatter, "dateTime">,
  isoDateTime: string,
  timeZone?: string | null,
  options?: DateTimeFormatOptions,
): string | null {
  const parsed = parseApiDateTime(isoDateTime);
  if (!parsed) {
    return null;
  }

  return formatter.dateTime(parsed, {
    timeStyle: "short",
    ...options,
    timeZone: resolveSafeTimeZone(timeZone),
  });
}

const MIN_FUTURE_RELATIVE_MS = 500;

export function formatApiRelativeTime(
  formatter: Pick<IntlFormatter, "relativeTime">,
  isoDateTime: string,
  now: Date | number = Date.now(),
): string | null {
  const parsed = parseApiDateTime(isoDateTime);
  if (!parsed) {
    return null;
  }

  const nowMs = typeof now === "number" ? now : now.getTime();
  if (parsed.getTime() - nowMs < MIN_FUTURE_RELATIVE_MS) {
    return null;
  }

  return formatter.relativeTime(parsed, { now: nowMs });
}
