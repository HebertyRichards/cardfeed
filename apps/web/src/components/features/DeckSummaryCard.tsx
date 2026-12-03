"use client";

import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  Globe,
  Lock,
  Pencil,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  ModerationCategorySchema,
  type DeckOut,
  type DeckPublicState,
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

export function DeckSummaryCard({
  deck,
  loading = false,
  error = null,
  disabled = false,
  togglingActive = false,
  onToggleActive,
  onEdit,
  onDelete,
  className,
}: {
  deck?: DeckOut;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  togglingActive?: boolean;
  onToggleActive?: (deck: DeckOut, active: boolean) => void;
  onEdit?: (deck: DeckOut) => void;
  onDelete?: (deck: DeckOut) => void;
  className?: string;
}) {
  const t = useTranslations("decks");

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
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
        <Skeleton className="mt-2 h-4 w-3/4" />
        <div className="mt-4 flex gap-2">
          <Skeleton className="h-10 w-28 rounded-md" />
          <Skeleton className="h-10 w-20 rounded-md" />
        </div>
      </article>
    );
  }

  if (error || !deck) {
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

  const isWordsDeck = deck.kind === "words";
  const parsedCategory = deck.block_category
    ? ModerationCategorySchema.safeParse(deck.block_category)
    : null;
  const categoryLabel =
    parsedCategory && parsedCategory.success
      ? t(`categories.${parsedCategory.data}`)
      : deck.block_category;

  return (
    <article
      data-testid={`deck-summary-card-${deck.deck_id}`}
      className={cn(
        "flex flex-col gap-3.5 rounded-xl border border-border bg-card p-5 shadow-xs transition-colors",
        disabled && "opacity-60",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-semibold text-card-foreground break-words">
              {isWordsDeck ? t("savedWordsBadge") : deck.title}
            </h2>
            {isWordsDeck ? (
              <Badge variant="outline">{t("savedWordsBadge")}</Badge>
            ) : (
              <Badge
                variant={deck.visibility === "public" ? "default" : "secondary"}
              >
                {deck.visibility === "public" ? (
                  <Globe className="size-3" aria-hidden="true" />
                ) : (
                  <Lock className="size-3" aria-hidden="true" />
                )}
                <span>{t(`visibility.${deck.visibility}`)}</span>
              </Badge>
            )}
            {!isWordsDeck && deck.visibility === "public" && deck.public_state ? (
              <Badge variant={publicStateVariant(deck.public_state)}>
                {deck.public_state === "blocked" && categoryLabel
                  ? t("blockedWithCategory", { category: categoryLabel })
                  : t(`publicState.${deck.public_state}`)}
              </Badge>
            ) : null}
          </div>

          {isWordsDeck ? (
            <p className="text-sm text-muted-foreground">
              {t("savedWordsHint")}
            </p>
          ) : deck.description ? (
            <p className="text-sm text-muted-foreground break-words">
              {deck.description}
            </p>
          ) : null}
        </div>

        <span className="shrink-0 font-mono text-xs font-medium text-muted-foreground tabular-nums">
          {t("cardsCount", { count: deck.card_count })}
        </span>
      </div>

      {onToggleActive ? (
        <label className="inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-xs font-medium text-muted-foreground">
          <Checkbox
            checked={deck.active}
            disabled={disabled || togglingActive}
            onCheckedChange={(checked) => {
              onToggleActive(deck, checked === true);
            }}
            data-testid={`deck-active-toggle-${deck.deck_id}`}
          />
          <span>
            {deck.active ? t("activeInStudy") : t("pausedInStudy")}
          </span>
        </label>
      ) : null}

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        {isWordsDeck ? (
          <Button asChild variant="outline" size="sm" className="min-h-11">
            <Link href="/words">
              <BookOpen className="size-4" aria-hidden="true" />
              <span>{t("manageWords")}</span>
            </Link>
          </Button>
        ) : (
          <>
            {disabled ? (
              <Button
                type="button"
                size="sm"
                className="min-h-11"
                disabled
                data-testid={`deck-open-${deck.deck_id}`}
              >
                <BookOpen className="size-4" aria-hidden="true" />
                <span>{t("openEditor")}</span>
              </Button>
            ) : (
              <Button asChild size="sm" className="min-h-11">
                <Link
                  href={`/decks/${deck.deck_id}`}
                  data-testid={`deck-open-${deck.deck_id}`}
                >
                  <BookOpen className="size-4" aria-hidden="true" />
                  <span>{t("openEditor")}</span>
                </Link>
              </Button>
            )}

            <div className="flex items-center gap-1.5">
              {onEdit ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  onClick={() => onEdit(deck)}
                  data-testid={`deck-edit-${deck.deck_id}`}
                  className="min-h-11"
                >
                  <Pencil className="size-3.5" aria-hidden="true" />
                  <span>{t("editDeck")}</span>
                </Button>
              ) : null}
              {onDelete ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  onClick={() => onDelete(deck)}
                  data-testid={`deck-delete-${deck.deck_id}`}
                  className="min-h-11 text-danger-text hover:bg-danger-soft hover:text-danger-text"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  <span>{t("deleteDeck")}</span>
                </Button>
              ) : null}
            </div>
          </>
        )}
      </footer>
    </article>
  );
}
