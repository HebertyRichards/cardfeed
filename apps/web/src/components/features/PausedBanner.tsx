"use client";

import { CalendarClock, CirclePause } from "lucide-react";
import { useFormatter, useTimeZone, useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import { formatApiDateTime } from "@/i18n/format";
import { cn } from "@/lib/utils";

export function PausedBanner({
  maxResumeAt,
  loading = false,
  className,
}: {
  maxResumeAt: string | null;
  loading?: boolean;
  className?: string;
}) {
  const t = useTranslations("account.banner");
  const format = useFormatter();
  const timeZone = useTimeZone();

  if (loading) {
    return (
      <div
        aria-busy="true"
        data-testid="paused-banner-loading"
        className={cn(
          "flex items-start gap-3 rounded-xl border border-border bg-card p-4 shadow-xs",
          className,
        )}
      >
        <Skeleton className="size-9 shrink-0 rounded-full" />
        <div className="w-full space-y-2">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-36" />
        </div>
      </div>
    );
  }

  const formattedResumeAt = maxResumeAt
    ? formatApiDateTime(format, maxResumeAt, timeZone)
    : null;

  return (
    <section
      role="status"
      data-testid="paused-banner"
      className={cn(
        "flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-soft p-4 text-warning-text shadow-xs",
        className,
      )}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-background/60">
        <CirclePause className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 space-y-1">
        <h2 className="font-display text-base font-semibold">{t("title")}</h2>
        <p className="text-sm leading-relaxed opacity-90">{t("description")}</p>
        {formattedResumeAt && maxResumeAt ? (
          <p className="flex flex-wrap items-center gap-x-1.5 pt-1 text-sm">
            <CalendarClock className="size-4 shrink-0" aria-hidden="true" />
            <span>{t("autoResumeLabel")}</span>
            <time
              dateTime={maxResumeAt}
              data-testid="paused-banner-resume-at"
              className="font-mono font-semibold tabular-nums"
            >
              {formattedResumeAt}
            </time>
          </p>
        ) : null}
      </div>
    </section>
  );
}
