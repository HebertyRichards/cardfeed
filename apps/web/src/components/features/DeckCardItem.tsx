"use client";

import {
  AlertCircle,
  Flag,
  MessageSquareWarning,
  Pencil,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HighlightedSentence } from "@/components/ui/HighlightedSentence";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  ModerationCategorySchema,
  type DeckCardOut,
  type DeckPublicState,
  type DeckVerdict,
} from "@/schema/decks";

function publicStateVariant(
  state: DeckPublicState,
): "secondary" | "success" | "warning" | "destructive" {
  switch (state) {
    case "pending":
      return "secondary";
    case "listed":
      return "success";
    case "flagged":
      return "warning";
    case "blocked":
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

export function DeckCardItem({
  card,
  loading = false,
  error = null,
  disabled = false,
  disputing = false,
  appealing = false,
  appealUnavailable = false,
  onEdit,
  onDelete,
  onDispute,
  onAppeal,
  className,
}: {
  card?: DeckCardOut;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  disputing?: boolean;
  appealing?: boolean;
  appealUnavailable?: boolean;
  onEdit?: (card: DeckCardOut) => void;
  onDelete?: (card: DeckCardOut) => void;
  onDispute?: (card: DeckCardOut) => void;
  onAppeal?: (card: DeckCardOut) => void;
  className?: string;
}) {
  const tDecks = useTranslations("decks");
  const t = useTranslations("decks.editor");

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
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
        <Skeleton className="mt-3 h-6 w-4/5" />
        <Skeleton className="mt-2 h-4 w-3/5" />
      </article>
    );
  }

  if (error || !card) {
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

  const parsedCategory = card.block_category
    ? ModerationCategorySchema.safeParse(card.block_category)
    : null;
  const categoryLabel =
    parsedCategory && parsedCategory.success
      ? tDecks(`categories.${parsedCategory.data}`)
      : card.block_category;

  const canAppeal =
    card.public_state === "blocked" && !card.appealed && !appealUnavailable;

  return (
    <article
      data-testid={`deck-card-item-${card.card_id}`}
      className={cn(
        "flex flex-col gap-3.5 rounded-xl border border-border bg-card p-5 shadow-xs",
        disabled && "opacity-60",
        className,
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline" data-testid="deck-card-register">
            {tDecks(`registers.${card.register}`)}
          </Badge>
          {card.variety ? (
            <Badge
              variant="secondary"
              data-testid="deck-card-variety"
              className="font-mono text-[0.7rem]"
            >
              {card.variety}
            </Badge>
          ) : null}
          {card.public_state ? (
            <Badge
              variant={publicStateVariant(card.public_state)}
              data-testid={`deck-card-state-${card.public_state}`}
            >
              {card.public_state === "blocked" && categoryLabel
                ? tDecks("blockedWithCategory", { category: categoryLabel })
                : tDecks(`publicState.${card.public_state}`)}
            </Badge>
          ) : null}
        </div>

        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          #{card.position}
        </span>
      </header>

      <div className="space-y-2">
        <HighlightedSentence
          sentence={card.example}
          word={card.front}
          sentenceClassName="text-lg sm:text-xl"
        />
        <p className="text-sm text-muted-foreground break-words">
          {card.example_back}
        </p>
        <p className="rounded-lg bg-secondary/60 px-3 py-2 text-sm text-foreground break-words">
          <span className="font-semibold">{card.front}:</span>{" "}
          <span className="text-muted-foreground">{card.back}</span>
        </p>
        {card.usage_note ? (
          <p className="text-xs text-muted-foreground break-words">
            <span className="font-semibold text-foreground">
              {t("usageNoteLabel")}:
            </span>{" "}
            {card.usage_note}
          </p>
        ) : null}
      </div>

      {card.review_verdict ? (
        <section
          aria-label={t("aiReviewTitle")}
          data-testid={`deck-card-review-${card.card_id}`}
          className="space-y-2 rounded-lg border border-border bg-secondary/40 p-3.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Sparkles
                className="size-3.5 text-primary"
                aria-hidden="true"
              />
              <Badge variant={verdictVariant(card.review_verdict)}>
                {tDecks(`verdicts.${card.review_verdict}`)}
              </Badge>
              {card.review_register && card.review_register !== card.register ? (
                <span className="text-muted-foreground">
                  {t("detectedRegister", {
                    register: tDecks(`registers.${card.review_register}`),
                  })}
                </span>
              ) : null}
            </div>

            {card.review_disputed ? (
              <Badge
                variant="outline"
                data-testid={`deck-card-disputed-${card.card_id}`}
              >
                <Flag className="size-3" aria-hidden="true" />
                <span>{t("disagreedBadge")}</span>
              </Badge>
            ) : onDispute ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={disputing}
                disabled={disabled || disputing}
                onClick={() => onDispute(card)}
                data-testid={`deck-card-disagree-${card.card_id}`}
                className="min-h-10 text-xs"
              >
                <MessageSquareWarning className="size-3.5" aria-hidden="true" />
                <span>
                  {disputing ? t("disagreeSubmitting") : t("disagreeAction")}
                </span>
              </Button>
            ) : null}
          </div>

          {card.review_reason ? (
            <p className="whitespace-pre-wrap break-words text-foreground">
              <span className="font-semibold">{t("reasonLabel")}:</span>{" "}
              {card.review_reason}
            </p>
          ) : null}
          {card.review_suggestion ? (
            <p
              data-testid={`deck-card-suggestion-${card.card_id}`}
              className="whitespace-pre-wrap break-words text-foreground"
            >
              <span className="font-semibold">{t("suggestionLabel")}:</span>{" "}
              {card.review_suggestion}
            </p>
          ) : null}
        </section>
      ) : null}

      {card.public_state === "blocked" ? (
        <div
          data-testid={`deck-card-blocked-panel-${card.card_id}`}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-danger-soft px-3.5 py-2.5 text-xs text-danger-text"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
            <span>
              {card.appealed
                ? t("cardAppealedNotice")
                : appealUnavailable
                  ? t("appealUnavailableNotice")
                  : categoryLabel
                    ? tDecks("blockedWithCategory", { category: categoryLabel })
                    : tDecks("publicState.blocked")}
            </span>
          </div>

          {canAppeal && onAppeal ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={appealing}
              disabled={disabled || appealing}
              onClick={() => onAppeal(card)}
              data-testid={`deck-card-appeal-${card.card_id}`}
              className="min-h-10 border-destructive/40 bg-background text-foreground"
            >
              {appealing ? t("appealing") : t("appealCard")}
            </Button>
          ) : null}
        </div>
      ) : null}

      {onEdit || onDelete ? (
        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
          {onEdit ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => onEdit(card)}
              data-testid={`deck-card-edit-${card.card_id}`}
              className="min-h-11"
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              <span>{t("editCard")}</span>
            </Button>
          ) : null}
          {onDelete ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() => onDelete(card)}
              data-testid={`deck-card-delete-${card.card_id}`}
              className="min-h-11 text-danger-text hover:bg-danger-soft hover:text-danger-text"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              <span>{t("deleteCard")}</span>
            </Button>
          ) : null}
        </footer>
      ) : null}
    </article>
  );
}
