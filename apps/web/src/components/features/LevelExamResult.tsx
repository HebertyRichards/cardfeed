"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  Clock,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { useFormatter, useTimeZone } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LevelBadge } from "@/components/ui/LevelBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatApiDateTime } from "@/i18n/format";
import { cn } from "@/lib/utils";
import type { Language } from "@/schema/curriculum";
import type { ResultOut } from "@/schema/exams";

const DEFAULT_LABELS = {
  levelPrefix: "Nível",
  scoreLabel: "Pontuação",
  passedBadge: "Aprovado",
  passedTitle: "Você passou no exame!",
  passedDescription:
    "Seu nível foi promovido. Os novos cards do próximo nível já estão disponíveis no feed.",
  newLevelLabel: "Novo nível",
  failedBadge: "Não aprovado",
  failedTitle: "Ainda não foi desta vez",
  failedDescription:
    "É necessário atingir 75% ou mais para avançar. Revise os cards abaixo antes da próxima tentativa.",
  currentLevelLabel: "Nível mantido",
  cardsToReviewTitle: "Cards para revisar",
  cardsToReviewDescription: "Foque nestes cards antes de tentar novamente:",
  retryAtLabel: "Nova tentativa libera em",
  goToFeed: "Ir para o feed",
  goToReviews: "Ir para revisões",
  backToExam: "Voltar ao exame",
  loadingTitle: "Carregando resultado...",
  errorTitle: "Não foi possível exibir o resultado",
  retry: "Tentar novamente",
};

export function LevelExamResult({
  result,
  language = "en-US",
  timeZone,
  feedHref = "/feed",
  reviewHref = "/review",
  loading = false,
  error = null,
  disabled = false,
  onBackToExam,
  onRetry,
  labels,
  className,
}: {
  result?: ResultOut;
  language?: Language;
  timeZone?: string | null;
  feedHref?: string;
  reviewHref?: string;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  onBackToExam?: () => void;
  onRetry?: () => void;
  labels?: Partial<typeof DEFAULT_LABELS>;
  className?: string;
}) {
  const format = useFormatter();
  const intlTimeZone = useTimeZone();
  const text = { ...DEFAULT_LABELS, ...labels };

  if (loading) {
    return (
      <section
        aria-label={text.loadingTitle}
        aria-busy="true"
        data-testid="exam-result-loading"
        className={cn(
          "space-y-4 rounded-xl border border-border bg-card p-6 shadow-xs",
          className,
        )}
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <Skeleton className="size-12 rounded-full" />
          <Skeleton className="h-5 w-24 rounded-full" />
          <Skeleton className="h-7 w-52" />
          <Skeleton className="h-12 w-28" />
        </div>
        <Skeleton className="h-10 w-full rounded-lg" />
      </section>
    );
  }

  if (error || !result) {
    return (
      <section
        role="alert"
        data-testid="exam-result-error"
        className={cn(
          "rounded-xl border border-destructive/40 bg-card p-6 text-center shadow-xs",
          className,
        )}
      >
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger-text">
          <AlertCircle className="size-5" aria-hidden="true" />
        </div>
        <h2 className="mt-3 font-display text-lg font-semibold text-card-foreground">
          {text.errorTitle}
        </h2>
        {error ? (
          <p className="mt-1.5 text-sm text-muted-foreground">{error}</p>
        ) : null}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {onRetry ? (
            <Button type="button" onClick={onRetry} disabled={disabled}>
              <RefreshCw className="size-4" aria-hidden="true" />
              <span>{text.retry}</span>
            </Button>
          ) : null}
          {onBackToExam ? (
            <Button
              type="button"
              variant="outline"
              onClick={onBackToExam}
              disabled={disabled}
            >
              <span>{text.backToExam}</span>
            </Button>
          ) : null}
        </div>
      </section>
    );
  }

  const formattedScore = `${format.number(result.score_percent, {
    maximumFractionDigits: 2,
  })}%`;
  const effectiveTimeZone = timeZone ?? intlTimeZone ?? "UTC";
  const formattedRetryAt = result.retry_at
    ? formatApiDateTime(format, result.retry_at, effectiveTimeZone)
    : null;

  return (
    <section
      data-testid="exam-result"
      data-passed={result.passed ? "true" : "false"}
      className={cn(
        "flex flex-col gap-5 rounded-xl border border-border bg-card p-6 shadow-xs sm:p-7",
        disabled && "opacity-65",
        className,
      )}
    >
      <div className="flex flex-col items-center text-center">
        <div
          className={cn(
            "flex size-12 items-center justify-center rounded-full",
            result.passed
              ? "bg-success-soft text-success-text"
              : "bg-danger-soft text-danger-text",
          )}
        >
          {result.passed ? (
            <Award className="size-6" aria-hidden="true" />
          ) : (
            <RotateCcw className="size-6" aria-hidden="true" />
          )}
        </div>

        <Badge
          variant={result.passed ? "success" : "destructive"}
          data-testid="exam-result-status"
          className="mt-3"
        >
          {result.passed ? text.passedBadge : text.failedBadge}
        </Badge>

        <h2 className="mt-2.5 font-display text-2xl font-semibold tracking-tight text-card-foreground">
          {result.passed ? text.passedTitle : text.failedTitle}
        </h2>
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
          {result.passed ? text.passedDescription : text.failedDescription}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-background/70 p-4 sm:grid-cols-2">
        <div className="flex flex-col items-center justify-center gap-1 rounded-lg bg-card px-4 py-3 text-center">
          <span className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest text-muted-foreground">
            {text.scoreLabel}
          </span>
          <span
            data-testid="exam-result-score"
            className="font-display text-3xl font-semibold tabular-nums text-foreground"
          >
            {formattedScore}
          </span>
        </div>

        <div
          data-testid="exam-result-level"
          className="flex flex-col items-center justify-center gap-2 rounded-lg bg-card px-4 py-3 text-center"
        >
          <span className="font-mono text-[0.7rem] font-semibold uppercase tracking-widest text-muted-foreground">
            {result.passed ? text.newLevelLabel : text.currentLevelLabel}
          </span>
          <LevelBadge
            level={result.level}
            language={language}
            levelPrefix={text.levelPrefix}
            disabled={disabled}
          />
        </div>
      </div>

      {!result.passed && result.retry_at && formattedRetryAt ? (
        <div
          data-testid="exam-result-cooldown"
          className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-soft p-3.5 text-sm text-warning-text"
        >
          <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide opacity-90">
              {text.retryAtLabel}
            </p>
            <time
              dateTime={result.retry_at}
              data-testid="exam-result-retry-at"
              className="mt-0.5 block font-mono text-sm font-semibold tabular-nums"
            >
              {formattedRetryAt}
            </time>
          </div>
        </div>
      ) : null}

      {!result.passed && result.cards_to_review.length > 0 ? (
        <div
          data-testid="exam-result-cards-to-review"
          className="space-y-2.5 border-t border-border pt-4"
        >
          <div className="flex items-center gap-2">
            <BookOpen
              className="size-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <h3 className="text-sm font-semibold text-card-foreground">
              {text.cardsToReviewTitle}
            </h3>
          </div>
          <p className="text-xs text-muted-foreground">
            {text.cardsToReviewDescription}
          </p>
          <ul className="divide-y divide-border rounded-xl border border-border bg-background/60">
            {result.cards_to_review.map((card) => (
              <li
                key={card.card_id}
                data-testid="exam-review-card-item"
                className="px-4 py-2.5 text-sm font-medium text-foreground"
              >
                {card.front}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row">
        {result.passed ? (
          disabled ? (
            <Button type="button" className="flex-1" disabled>
              <span>{text.goToFeed}</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button asChild className="flex-1">
              <Link href={feedHref}>
                <span>{text.goToFeed}</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          )
        ) : disabled ? (
          <>
            <Button type="button" className="flex-1" disabled>
              <span>{text.goToReviews}</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
            <Button type="button" variant="outline" className="flex-1" disabled>
              {text.goToFeed}
            </Button>
          </>
        ) : (
          <>
            <Button asChild className="flex-1">
              <Link href={reviewHref}>
                <span>{text.goToReviews}</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="flex-1">
              <Link href={feedHref}>{text.goToFeed}</Link>
            </Button>
          </>
        )}

        {onBackToExam ? (
          <Button
            type="button"
            variant="ghost"
            onClick={onBackToExam}
            disabled={disabled}
          >
            {text.backToExam}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
