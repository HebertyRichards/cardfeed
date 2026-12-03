"use client";

import { AlertCircle, Copy, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { HighlightedSentence } from "@/components/ui/HighlightedSentence";
import { Skeleton } from "@/components/ui/skeleton";
import type { PublicCardsOut, PublicDeckOut } from "@/schema/decks";

export function PublicDeckPreviewDialog({
  open,
  deck = null,
  data = null,
  loading = false,
  error = null,
  copying = false,
  copyError = null,
  disabled = false,
  onOpenChange,
  onRetry,
  onCopy,
}: {
  open: boolean;
  deck?: PublicDeckOut | null;
  data?: PublicCardsOut | null;
  loading?: boolean;
  error?: string | null;
  copying?: boolean;
  copyError?: string | null;
  disabled?: boolean;
  onOpenChange: (open: boolean) => void;
  onRetry?: () => void;
  onCopy?: (deck: PublicDeckOut) => void;
}) {
  const tDecks = useTranslations("decks");
  const t = useTranslations("decks.public");
  const tEditor = useTranslations("decks.editor");
  const tUi = useTranslations("ui");

  const activeDeck = data?.deck ?? deck;
  const cards = data?.cards ?? [];

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (copying) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        data-testid="public-deck-preview-dialog"
        closeLabel={tUi("close")}
        showCloseButton={!copying}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl"
      >
        <DialogHeader>
          <DialogTitle>{activeDeck?.title ?? t("previewTitle")}</DialogTitle>
          {activeDeck?.description ? (
            <DialogDescription>{activeDeck.description}</DialogDescription>
          ) : null}
        </DialogHeader>

        {loading ? (
          <div
            aria-label={t("previewLoading")}
            aria-busy="true"
            className="space-y-3"
          >
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-xl border border-destructive/40 bg-danger-soft p-4 text-center text-sm text-danger-text"
          >
            <p className="font-semibold">{t("previewErrorTitle")}</p>
            <p className="mt-1 text-xs">{error}</p>
            {onRetry ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRetry}
                className="mt-3 min-h-11 bg-background text-foreground"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                <span>{t("retry")}</span>
              </Button>
            ) : null}
          </div>
        ) : cards.length === 0 ? (
          <p className="rounded-xl border border-border bg-secondary/40 p-5 text-center text-sm text-muted-foreground">
            {t("previewEmpty")}
          </p>
        ) : (
          <ul
            className="space-y-3"
            data-testid="public-deck-preview-cards"
          >
            {cards.map((card, index) => (
              <li
                key={`${card.front}-${index}`}
                className="space-y-2 rounded-xl border border-border bg-card p-4"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline">
                    {tDecks(`registers.${card.register}`)}
                  </Badge>
                  {card.variety ? (
                    <Badge
                      variant="secondary"
                      className="font-mono text-[0.7rem]"
                    >
                      {card.variety}
                    </Badge>
                  ) : null}
                </div>
                <HighlightedSentence
                  sentence={card.example}
                  word={card.front}
                  sentenceClassName="text-base"
                />
                <p className="text-xs text-muted-foreground break-words">
                  {card.example_back}
                </p>
                <p className="text-xs text-foreground break-words">
                  <span className="font-semibold">{card.front}:</span>{" "}
                  {card.back}
                </p>
                {card.usage_note ? (
                  <p className="text-xs text-muted-foreground break-words">
                    <span className="font-semibold text-foreground">
                      {tEditor("usageNoteLabel")}:
                    </span>{" "}
                    {card.usage_note}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {copyError ? (
          <div
            role="alert"
            data-testid="public-deck-preview-copy-error"
            className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{copyError}</span>
          </div>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            disabled={copying}
            onClick={() => onOpenChange(false)}
            className="min-h-12"
          >
            {tUi("close")}
          </Button>
          {activeDeck && onCopy ? (
            <Button
              type="button"
              loading={copying}
              disabled={disabled || copying}
              onClick={() => onCopy(activeDeck)}
              data-testid="public-deck-preview-copy"
              className="min-h-12"
            >
              <Copy className="size-4" aria-hidden="true" />
              <span>{copying ? t("copying") : t("copyDeck")}</span>
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
