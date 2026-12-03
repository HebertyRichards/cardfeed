"use client";

import {
  AlertCircle,
  Ban,
  Check,
  Flag,
  Pencil,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { useFormatter, useTimeZone, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HighlightedSentence } from "@/components/ui/HighlightedSentence";
import { Skeleton } from "@/components/ui/skeleton";
import { formatApiDateTime } from "@/i18n/format";
import { cn } from "@/lib/utils";
import type { AdminQueueItemOut, AdminQueueReason } from "@/schema/admin";
import { ModerationCategorySchema, type DeckVerdict } from "@/schema/decks";

function reasonVariant(
  reason: AdminQueueReason,
): "warning" | "secondary" | "destructive" {
  switch (reason) {
    case "review":
      return "warning";
    case "sample":
      return "secondary";
    case "appeal":
      return "destructive";
  }
}

function verdictVariant(
  verdict: DeckVerdict,
): "success" | "warning" | "secondary" {
  switch (verdict) {
    case "ok":
      return "success";
    case "likely_error":
      return "warning";
    case "unsure":
      return "secondary";
  }
}

export function AdminDeckQueueItemCard({
  item,
  loading = false,
  error = null,
  disabled = false,
  onApprove,
  onEditApprove,
  onBlock,
  className,
}: {
  item?: AdminQueueItemOut;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  onApprove?: (item: AdminQueueItemOut) => void;
  onEditApprove?: (item: AdminQueueItemOut) => void;
  onBlock?: (item: AdminQueueItemOut) => void;
  className?: string;
}) {
  const format = useFormatter();
  const timeZone = useTimeZone();
  const t = useTranslations("admin.queue");
  const tDecks = useTranslations("decks");

  if (loading) {
    return (
      <article
        aria-label={t("loading")}
        aria-busy="true"
        className={cn(
          "rounded-xl border border-border bg-card p-5 shadow-xs",
          className,
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-2">
            <Skeleton className="h-5 w-16 rounded-full" />
            <Skeleton className="h-5 w-24 rounded-full" />
          </div>
          <Skeleton className="h-4 w-28" />
        </div>
        <Skeleton className="mt-4 h-6 w-3/4" />
        <Skeleton className="mt-2 h-4 w-1/2" />
      </article>
    );
  }

  if (error || !item) {
    return (
      <article
        role="alert"
        className={cn(
          "flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-danger-soft p-4 text-sm text-danger-text",
          className,
        )}
      >
        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{error ?? t("errorTitle")}</span>
      </article>
    );
  }

  const parsedCategory = item.block_category
    ? ModerationCategorySchema.safeParse(item.block_category)
    : null;
  const categoryLabel =
    parsedCategory && parsedCategory.success
      ? tDecks(`categories.${parsedCategory.data}`)
      : item.block_category;
  const timestamp = formatApiDateTime(format, item.version, timeZone);

  return (
    <article
      data-testid={`admin-queue-item-${item.id}`}
      className={cn(
        "flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-xs",
        disabled && "opacity-60",
        className,
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">{t(`kinds.${item.kind}`)}</Badge>
          <Badge variant={reasonVariant(item.reason)}>
            {t(`reasons.${item.reason}`)}
          </Badge>
          <Badge variant="secondary" className="font-mono text-[0.7rem]">
            {item.language}
          </Badge>
          {item.register ? (
            <Badge variant="outline">
              {tDecks(`registers.${item.register}`)}
            </Badge>
          ) : null}
          {item.variety ? (
            <Badge variant="secondary" className="font-mono text-[0.7rem]">
              {item.variety}
            </Badge>
          ) : null}
          {item.review_disputed ? (
            <Badge
              variant="warning"
              data-testid={`admin-queue-disputed-${item.id}`}
            >
              <Flag className="size-3" aria-hidden="true" />
              <span>{t("disagreedBadge")}</span>
            </Badge>
          ) : null}
        </div>

        {timestamp ? (
          <time
            dateTime={item.version}
            className="font-mono text-xs text-muted-foreground"
          >
            {timestamp}
          </time>
        ) : null}
      </header>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>
          <strong className="font-semibold text-foreground">
            {t("deckTitleLabel")}:
          </strong>{" "}
          {item.deck_title}
        </span>
        <span className="font-mono break-all">
          <strong className="font-sans font-semibold text-foreground">
            {t("authorLabel")}:
          </strong>{" "}
          {item.author_id}
        </span>
      </div>

      {item.kind === "card" ? (
        <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3.5">
          {item.example && item.front ? (
            <HighlightedSentence
              sentence={item.example}
              word={item.front}
              sentenceClassName="text-base sm:text-lg"
            />
          ) : null}
          {item.example_back ? (
            <p className="text-sm text-muted-foreground break-words">
              {item.example_back}
            </p>
          ) : null}
          {item.front || item.back ? (
            <p className="text-sm text-foreground break-words">
              <span className="font-semibold">{item.front}:</span>{" "}
              <span className="text-muted-foreground">{item.back}</span>
            </p>
          ) : null}
          {item.usage_note ? (
            <p className="text-xs text-muted-foreground break-words">
              <span className="font-semibold text-foreground">
                {t("usageNoteLabel")}:
              </span>{" "}
              {item.usage_note}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="space-y-1.5 rounded-lg border border-border bg-background/60 p-3.5">
          <h2 className="font-display text-lg font-semibold text-foreground break-words">
            {item.deck_title}
          </h2>
          <p className="text-sm text-muted-foreground break-words">
            {item.description ?? t("noDescription")}
          </p>
        </div>
      )}

      {categoryLabel ? (
        <div
          data-testid={`admin-queue-block-category-${item.id}`}
          className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-danger-soft px-3.5 py-2 text-xs text-danger-text"
        >
          <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
          <span>
            <strong className="font-semibold">{t("blockCategoryLabel")}:</strong>{" "}
            {categoryLabel}
          </span>
        </div>
      ) : null}

      {item.review_verdict ? (
        <section
          aria-label={t("aiReviewTitle")}
          data-testid={`admin-queue-review-${item.id}`}
          className="space-y-1.5 rounded-lg border border-border bg-secondary/40 p-3.5 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
            <Badge variant={verdictVariant(item.review_verdict)}>
              {tDecks(`verdicts.${item.review_verdict}`)}
            </Badge>
            {item.review_register ? (
              <span className="text-muted-foreground">
                {t("detectedRegister", {
                  register: tDecks(`registers.${item.review_register}`),
                })}
              </span>
            ) : null}
          </div>
          {item.review_reason ? (
            <p className="whitespace-pre-wrap break-words text-foreground">
              <strong className="font-semibold">
                {t("reviewReasonLabel")}:
              </strong>{" "}
              {item.review_reason}
            </p>
          ) : null}
          {item.review_suggestion ? (
            <p
              data-testid={`admin-queue-suggestion-${item.id}`}
              className="whitespace-pre-wrap break-words text-foreground"
            >
              <strong className="font-semibold">
                {t("reviewSuggestionLabel")}:
              </strong>{" "}
              {item.review_suggestion}
            </p>
          ) : null}
        </section>
      ) : null}

      <footer className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        {onApprove ? (
          <Button
            type="button"
            size="sm"
            disabled={disabled}
            onClick={() => onApprove(item)}
            data-testid={`admin-queue-approve-${item.id}`}
            className="min-h-11"
          >
            <Check className="size-4" aria-hidden="true" />
            <span>{t("actions.approve")}</span>
          </Button>
        ) : null}
        {item.kind === "card" && onEditApprove ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => onEditApprove(item)}
            data-testid={`admin-queue-edit-approve-${item.id}`}
            className="min-h-11"
          >
            <Pencil className="size-3.5" aria-hidden="true" />
            <span>{t("actions.editApprove")}</span>
          </Button>
        ) : null}
        {onBlock ? (
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={disabled}
            onClick={() => onBlock(item)}
            data-testid={`admin-queue-block-${item.id}`}
            className="min-h-11"
          >
            <Ban className="size-3.5" aria-hidden="true" />
            <span>{t("actions.block")}</span>
          </Button>
        ) : null}
      </footer>
    </article>
  );
}
