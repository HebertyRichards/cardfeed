"use client";

import Link from "next/link";
import { AlertCircle, ArrowRight, Layers, RefreshCw } from "lucide-react";
import { useFormatter } from "next-intl";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { LevelBadge } from "@/components/ui/LevelBadge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { formatApiDate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import type { Language, Level } from "@/schema/curriculum";

const DEFAULT_LABELS = {
  eyebrow: "Progresso de hoje",
  newCardsLabel: "Novos cards",
  reviewsLabel: "Revisões pendentes",
  reviewsEmpty: "Em dia",
  startReviews: "Abrir stories",
  loading: "Carregando progresso diário...",
  retry: "Tentar novamente",
  levelPrefix: "Nível",
};

export function DailyProgressHeader({
  date,
  level,
  language = "en-US",
  releasedToday,
  newLimit,
  reviewsTotal,
  reviewHref = "/review",
  loading = false,
  error = null,
  disabled = false,
  onRetry,
  labels,
  className,
}: {
  /** Calendar date (YYYY-MM-DD) from the API in the user's time zone. */
  date?: string;
  level?: Level;
  language?: Language;
  releasedToday: number;
  newLimit: number;
  reviewsTotal: number;
  reviewHref?: string;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  onRetry?: () => void;
  labels?: Partial<typeof DEFAULT_LABELS>;
  className?: string;
}) {
  const format = useFormatter();
  const text = { ...DEFAULT_LABELS, ...labels };

  if (loading) {
    return (
      <section
        aria-label={text.loading}
        aria-busy="true"
        className={cn(
          "rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5",
          className,
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-7 w-24 rounded-full" />
          </div>
          <Skeleton className="size-12 rounded-full" />
        </div>
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-3.5 w-10" />
          </div>
          <Skeleton className="h-2.5 w-full rounded-full" />
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section
        role="alert"
        className={cn(
          "flex flex-col gap-3 rounded-xl border border-destructive/40 bg-danger-soft p-4 text-sm text-danger-text sm:flex-row sm:items-center sm:justify-between",
          className,
        )}
      >
        <div className="flex items-start gap-2.5">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
        {onRetry ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRetry}
            disabled={disabled}
            className="self-start sm:self-auto"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            <span>{text.retry}</span>
          </Button>
        ) : null}
      </section>
    );
  }

  const clampedLimit = Math.max(newLimit, 0);
  const progressPercent =
    clampedLimit > 0 ? Math.min((releasedToday / clampedLimit) * 100, 100) : 0;
  const hasPendingReviews = reviewsTotal > 0;
  const formattedDate = date ? formatApiDate(format, date) : null;
  const formattedReviewsTotal = format.number(reviewsTotal);
  const formattedReleasedToday = format.number(releasedToday);
  const formattedNewLimit = format.number(newLimit);

  return (
    <section
      aria-label={text.eyebrow}
      className={cn(
        "rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5",
        disabled && "opacity-60",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <p className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest text-muted-foreground">
              {text.eyebrow}
            </p>
            {formattedDate ? (
              <time
                dateTime={date}
                data-testid="daily-progress-date"
                className="text-xs text-muted-foreground"
              >
                {formattedDate}
              </time>
            ) : null}
          </div>
          {level ? (
            <LevelBadge
              level={level}
              language={language}
              levelPrefix={text.levelPrefix}
              disabled={disabled}
            />
          ) : null}
        </div>

        {disabled ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-border bg-secondary/40 px-3 py-2">
            <Avatar size="md" ring={hasPendingReviews ? "unseen" : "seen"}>
              <AvatarFallback className="font-mono text-xs font-bold tabular-nums">
                {formattedReviewsTotal}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 text-left">
              <p className="text-xs font-semibold text-foreground">
                {text.reviewsLabel}
              </p>
              <p className="text-xs text-muted-foreground">
                {hasPendingReviews ? text.startReviews : text.reviewsEmpty}
              </p>
            </div>
          </div>
        ) : (
          <Link
            href={reviewHref}
            data-testid="daily-reviews-link"
            className="group flex items-center gap-2.5 rounded-xl border border-border bg-secondary/50 px-3 py-2 transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Avatar size="md" ring={hasPendingReviews ? "unseen" : "seen"}>
              <AvatarFallback
                data-testid="daily-reviews-count"
                className={cn(
                  "font-mono text-xs font-bold tabular-nums",
                  hasPendingReviews
                    ? "bg-accent text-accent-foreground"
                    : "bg-secondary text-muted-foreground",
                )}
              >
                {formattedReviewsTotal}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 text-left">
              <p className="text-xs font-semibold text-foreground">
                {text.reviewsLabel}
              </p>
              <p className="flex items-center gap-1 text-xs text-primary">
                <span>
                  {hasPendingReviews ? text.startReviews : text.reviewsEmpty}
                </span>
                {hasPendingReviews ? (
                  <ArrowRight
                    className="size-3 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                ) : null}
              </p>
            </div>
          </Link>
        )}
      </div>

      <div className="mt-4 space-y-2 border-t border-border pt-3.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-1.5 font-medium text-foreground">
            <Layers className="size-3.5 text-primary" aria-hidden="true" />
            <span>{text.newCardsLabel}</span>
          </span>
          <span
            data-testid="daily-new-count"
            className="font-mono font-semibold text-foreground tabular-nums"
          >
            {formattedReleasedToday}/{formattedNewLimit}
          </span>
        </div>
        <Progress
          value={progressPercent}
          aria-label={text.newCardsLabel}
          className="h-2"
        />
      </div>
    </section>
  );
}
