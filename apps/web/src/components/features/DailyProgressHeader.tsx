"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  AudioWaveform,
  BookmarkPlus,
  Clock,
  Layers,
  MessageCircle,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useFormatter } from "next-intl";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { LevelBadge } from "@/components/ui/LevelBadge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatApiDate,
  formatApiDateTime,
  formatApiTime,
} from "@/i18n/format";
import { useLocalTimeZone } from "@/lib/use-local-time-zone";
import { cn } from "@/lib/utils";
import type { Language, Level } from "@/schema/curriculum";
import type { UsagesOut } from "@/schema/feed";
import type { AudioQuotaOut } from "@/schema/quota";

const DEFAULT_LABELS = {
  eyebrow: "Hoje",
  newCardsLabel: "Novos cards",
  reviewsLabel: "Revisões pendentes",
  reviewsEmpty: "Em dia",
  startReviews: "Abrir stories",
  loading: "Carregando progresso diário...",
  retry: "Tentar novamente",
  levelPrefix: "Nível",
  usageUnavailable: "Tutor de IA indisponível agora",
  audioUnavailable: "Cota de áudio indisponível agora",
  audioPaused: "Áudio pausado",
  formatChatLeft: (remaining: string, limit: string) =>
    `${remaining} de ${limit} mensagens`,
  formatWordsLeft: (remaining: string, limit: string) =>
    `${remaining} de ${limit} palavras`,
  formatAudioLeftDay: (remaining: string, limit: string) =>
    `${remaining} de ${limit} áudios hoje`,
  formatAudioLeftWeek: (remaining: string, limit: string) =>
    `${remaining} de ${limit} áudios na semana`,
  formatResetsAtTime: (time: string) => `Renova às ${time}`,
  formatResetsAtDate: (date: string) => `Renova em ${date}`,
  formatAudioResetsAtDate: (date: string) => `áudios em ${date}`,
  formatPromoCredits: (credits: string) => `+${credits} créditos`,
  formatPromoExpires: (date: string) => `expira em ${date}`,
};

function resolveUsageTone(
  remaining: number,
  limit: number,
): "normal" | "low" | "exhausted" {
  if (limit === 0 || remaining <= 0) return "exhausted";
  if (remaining <= 1 || remaining / limit <= 0.2) return "low";
  return "normal";
}

function resolveAudioTone(
  remaining: number,
  limit: number,
  promoCredits: number,
): "normal" | "low" | "exhausted" | "paused" {
  if (limit === 0) return "paused";
  if (remaining <= 0) return promoCredits > 0 ? "low" : "exhausted";
  if (remaining <= 1 || remaining / limit <= 0.2) return "low";
  return "normal";
}

const PILL_TONES = {
  normal: "border-border bg-secondary/45 text-foreground",
  low: "border-warning/40 bg-warning-soft text-warning-text",
  exhausted: "border-destructive/40 bg-danger-soft text-danger-text",
  paused: "border-border bg-secondary text-muted-foreground",
} as const;

export interface DailyProgressQuotas {
  usage?: UsagesOut | null;
  usageLoading?: boolean;
  usageUnavailable?: boolean;
  audioQuota?: AudioQuotaOut | null;
  audioLoading?: boolean;
  audioUnavailable?: boolean;
  timeZone?: string | null;
}

export function DailyProgressHeader({
  date,
  level,
  language = "en-US",
  releasedToday,
  newLimit,
  reviewsTotal,
  reviewHref = "/review",
  quotas,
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
  quotas?: DailyProgressQuotas;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  onRetry?: () => void;
  labels?: Partial<typeof DEFAULT_LABELS>;
  className?: string;
}) {
  const format = useFormatter();
  const localTimeZone = useLocalTimeZone(quotas?.timeZone);
  const text = { ...DEFAULT_LABELS, ...labels };

  if (loading) {
    return (
      <section
        aria-label={text.loading}
        aria-busy="true"
        className={cn(
          "rounded-xl border border-border bg-card p-4 shadow-xs",
          className,
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <Skeleton className="h-11 w-32 rounded-xl" />
        </div>
        <div className="mt-3 space-y-1.5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-3.5 w-10" />
          </div>
          <Skeleton className="h-2 w-full rounded-full" />
        </div>
        {quotas ? (
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-2.5">
            <Skeleton className="h-6 w-28 rounded-full" />
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-6 w-28 rounded-full" />
          </div>
        ) : null}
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

  const usage = quotas?.usage ?? null;
  const audioQuota = quotas?.audioQuota ?? null;
  const hasValidAudioQuota =
    audioQuota !== null &&
    typeof audioQuota.limit === "number" &&
    typeof audioQuota.used === "number" &&
    typeof audioQuota.resets_at === "string";

  const chatRemaining = usage
    ? Math.max(0, usage.chat.limit - usage.chat.used)
    : 0;
  const wordsRemaining = usage
    ? Math.max(0, usage.words.limit - usage.words.used)
    : 0;
  const chatTone = usage
    ? resolveUsageTone(chatRemaining, usage.chat.limit)
    : "normal";
  const wordsTone = usage
    ? resolveUsageTone(wordsRemaining, usage.words.limit)
    : "normal";
  const usageResetTime = usage
    ? formatApiTime(format, usage.chat.resets_at, localTimeZone)
    : null;

  const audioRemaining = hasValidAudioQuota
    ? Math.max(0, audioQuota.limit - audioQuota.used)
    : 0;
  const audioTone = hasValidAudioQuota
    ? resolveAudioTone(audioRemaining, audioQuota.limit, audioQuota.promo_credits)
    : "normal";
  const audioRemainingLabel = hasValidAudioQuota
    ? audioTone === "paused"
      ? text.audioPaused
      : audioQuota.period === "day"
        ? text.formatAudioLeftDay(
            format.number(audioRemaining),
            format.number(audioQuota.limit),
          )
        : text.formatAudioLeftWeek(
            format.number(audioRemaining),
            format.number(audioQuota.limit),
          )
    : null;
  const audioPromoExpiry =
    hasValidAudioQuota && audioQuota.promo_expires_at
      ? formatApiDateTime(format, audioQuota.promo_expires_at, localTimeZone)
      : null;

  const audioResetFormatted =
    hasValidAudioQuota && audioTone !== "paused"
      ? audioQuota.period === "day"
        ? formatApiTime(format, audioQuota.resets_at, localTimeZone)
        : formatApiDateTime(format, audioQuota.resets_at, localTimeZone)
      : null;

  const sameDailyReset =
    Boolean(usageResetTime) &&
    Boolean(audioResetFormatted) &&
    audioQuota?.period === "day" &&
    usageResetTime === audioResetFormatted;

  return (
    <section
      aria-label={text.eyebrow}
      data-testid="daily-today-summary"
      className={cn(
        "rounded-xl border border-border bg-card p-3.5 shadow-xs sm:p-4",
        disabled && "opacity-60",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2.5">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <p className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest text-primary">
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
              size="sm"
              levelPrefix={text.levelPrefix}
              disabled={disabled}
            />
          ) : null}
        </div>

        {disabled ? (
          <div className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-secondary/40 px-2.5 py-1.5">
            <Avatar size="sm" ring={hasPendingReviews ? "unseen" : "seen"}>
              <AvatarFallback className="font-mono text-xs font-bold tabular-nums">
                {formattedReviewsTotal}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 text-left">
              <p className="text-xs font-semibold leading-tight text-foreground">
                {text.reviewsLabel}
              </p>
              <p className="text-[0.7rem] leading-tight text-muted-foreground">
                {hasPendingReviews ? text.startReviews : text.reviewsEmpty}
              </p>
            </div>
          </div>
        ) : (
          <Link
            href={reviewHref}
            data-testid="daily-reviews-link"
            className="group flex min-h-11 items-center gap-2 rounded-xl border border-border bg-secondary/50 px-2.5 py-1.5 transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Avatar size="sm" ring={hasPendingReviews ? "unseen" : "seen"}>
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
              <p className="text-xs font-semibold leading-tight text-foreground">
                {text.reviewsLabel}
              </p>
              <p className="flex items-center gap-1 text-[0.7rem] leading-tight text-primary">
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

      <div className="mt-3 space-y-1.5">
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
          className="h-1.5"
        />
      </div>

      {quotas ? (
        <div className="mt-3 space-y-2 border-t border-border pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5 text-[0.72rem] leading-tight">
            {quotas.usageLoading ? (
              <>
                <Skeleton className="h-6 w-28 rounded-full" />
                <Skeleton className="h-6 w-24 rounded-full" />
              </>
            ) : quotas.usageUnavailable || !usage ? (
              <span
                role="status"
                data-testid="ai-usage-unavailable"
                className="inline-flex items-center gap-1 rounded-full border border-warning/35 bg-warning-soft px-2.5 py-1 font-medium text-warning-text"
              >
                <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
                <span>{text.usageUnavailable}</span>
              </span>
            ) : (
              <>
                <span
                  data-testid="ai-usage-chat"
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium tabular-nums",
                    PILL_TONES[chatTone],
                  )}
                >
                  <MessageCircle
                    className="size-3 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {text.formatChatLeft(
                      format.number(chatRemaining),
                      format.number(usage.chat.limit),
                    )}
                  </span>
                </span>
                <span
                  data-testid="ai-usage-words"
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium tabular-nums",
                    PILL_TONES[wordsTone],
                  )}
                >
                  <BookmarkPlus
                    className="size-3 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {text.formatWordsLeft(
                      format.number(wordsRemaining),
                      format.number(usage.words.limit),
                    )}
                  </span>
                </span>
              </>
            )}

            {quotas.audioLoading ? (
              <Skeleton className="h-6 w-28 rounded-full" />
            ) : quotas.audioUnavailable || !hasValidAudioQuota ? (
              <span
                role="status"
                data-testid="audio-quota-unavailable"
                className="inline-flex items-center gap-1 rounded-full border border-warning/35 bg-warning-soft px-2.5 py-1 font-medium text-warning-text"
              >
                <AlertCircle className="size-3 shrink-0" aria-hidden="true" />
                <span>{text.audioUnavailable}</span>
              </span>
            ) : (
              <>
                <span
                  data-testid="audio-quota-remaining"
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium tabular-nums",
                    PILL_TONES[audioTone],
                  )}
                >
                  <AudioWaveform
                    className="size-3 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{audioRemainingLabel}</span>
                </span>
                {audioQuota.promo_credits > 0 ? (
                  <span
                    data-testid="audio-quota-promo"
                    className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 font-medium text-accent-foreground tabular-nums"
                  >
                    <Sparkles className="size-3 shrink-0" aria-hidden="true" />
                    <span>
                      {text.formatPromoCredits(
                        format.number(audioQuota.promo_credits),
                      )}
                    </span>
                    {audioPromoExpiry ? (
                      <span className="opacity-85">
                        · {text.formatPromoExpires(audioPromoExpiry)}
                      </span>
                    ) : null}
                  </span>
                ) : null}
              </>
            )}
          </div>

          {usageResetTime || audioResetFormatted ? (
            <p
              data-testid="daily-quota-reset"
              className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[0.72rem] text-muted-foreground tabular-nums"
            >
              <Clock className="size-3 shrink-0" aria-hidden="true" />
              {sameDailyReset && usage && usageResetTime ? (
                <span data-testid="ai-usage-reset">
                  <time
                    dateTime={usage.chat.resets_at}
                    data-testid="audio-quota-reset"
                  >
                    {text.formatResetsAtTime(usageResetTime)}
                  </time>
                </span>
              ) : (
                <>
                  {usage && usageResetTime ? (
                    <span data-testid="ai-usage-reset">
                      <time dateTime={usage.chat.resets_at}>
                        {text.formatResetsAtTime(usageResetTime)}
                      </time>
                    </span>
                  ) : null}
                  {usage &&
                  usageResetTime &&
                  hasValidAudioQuota &&
                  audioResetFormatted ? (
                    <span aria-hidden="true">·</span>
                  ) : null}
                  {hasValidAudioQuota && audioResetFormatted ? (
                    <span data-testid="audio-quota-reset">
                      <time dateTime={audioQuota.resets_at}>
                        {usage && usageResetTime
                          ? audioQuota.period === "day"
                            ? text.formatResetsAtTime(audioResetFormatted)
                            : text.formatAudioResetsAtDate(audioResetFormatted)
                          : audioQuota.period === "day"
                            ? text.formatResetsAtTime(audioResetFormatted)
                            : text.formatResetsAtDate(audioResetFormatted)}
                      </time>
                    </span>
                  ) : null}
                </>
              )}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
