"use client";

import { AlertCircle, Copy, Eye } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { PublicDeckOut } from "@/schema/decks";

export function PublicDeckCard({
  deck,
  loading = false,
  error = null,
  disabled = false,
  copying = false,
  onViewCards,
  onCopy,
  className,
}: {
  deck?: PublicDeckOut;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  copying?: boolean;
  onViewCards?: (deck: PublicDeckOut) => void;
  onCopy?: (deck: PublicDeckOut) => void;
  className?: string;
}) {
  const tDecks = useTranslations("decks");
  const t = useTranslations("decks.public");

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
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
        <Skeleton className="mt-2 h-4 w-3/4" />
        <div className="mt-4 flex gap-2">
          <Skeleton className="h-10 w-24 rounded-md" />
          <Skeleton className="h-10 w-36 rounded-md" />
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

  return (
    <article
      data-testid={`public-deck-card-${deck.deck_id}`}
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-xs",
        disabled && "opacity-60",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-semibold text-card-foreground break-words">
              {deck.title}
            </h2>
            <Badge variant="outline" className="font-mono text-[0.7rem]">
              {deck.language}
            </Badge>
          </div>
          {deck.description ? (
            <p className="text-sm text-muted-foreground break-words">
              {deck.description}
            </p>
          ) : null}
        </div>
        <span className="shrink-0 font-mono text-xs font-medium text-muted-foreground tabular-nums">
          {tDecks("cardsCount", { count: deck.card_count })}
        </span>
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
        {onViewCards ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || copying}
            onClick={() => onViewCards(deck)}
            data-testid={`public-deck-view-${deck.deck_id}`}
            className="min-h-11"
          >
            <Eye className="size-4" aria-hidden="true" />
            <span>{t("viewCards")}</span>
          </Button>
        ) : null}
        {onCopy ? (
          <Button
            type="button"
            size="sm"
            loading={copying}
            disabled={disabled || copying}
            onClick={() => onCopy(deck)}
            data-testid={`public-deck-copy-${deck.deck_id}`}
            className="min-h-11"
          >
            <Copy className="size-4" aria-hidden="true" />
            <span>{copying ? t("copying") : t("copyDeck")}</span>
          </Button>
        ) : null}
      </footer>
    </article>
  );
}
