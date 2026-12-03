"use client";

import { AlertCircle, MessageCircle, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { HighlightedSentence } from "@/components/ui/HighlightedSentence";
import { LevelBadge } from "@/components/ui/LevelBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { TextReveal } from "@/components/ui/TextReveal";
import { cn } from "@/lib/utils";
import type { Language } from "@/schema/curriculum";
import type { DeckRegister } from "@/schema/decks";
import type { StudyCardOut } from "@/schema/srs";

const DEFAULT_LABELS = {
  personalTag: "Pessoal",
  levelPrefix: "Nível",
  showTranslation: "Mostrar tradução",
  hideTranslation: "Ocultar tradução",
  usageNoteLabel: "Nota de uso",
  loadingContent: "Carregando palavra...",
  tutorAction: "Perguntar ao tutor",
  deleteAction: "Remover",
  registers: {
    formal: "Formal",
    neutral: "Neutro",
    informal: "Informal",
    slang: "Gíria",
    vulgar: "Vulgar",
  } satisfies Record<DeckRegister, string>,
};

export function PersonalWordCard({
  card,
  language = "en-US",
  loading = false,
  error = null,
  disabled = false,
  deleting = false,
  onOpenTutor,
  onDelete,
  labels,
  className,
}: {
  card?: StudyCardOut;
  language?: Language;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  deleting?: boolean;
  onOpenTutor?: (cardId: string) => void;
  onDelete?: (card: StudyCardOut) => void;
  labels?: Partial<Omit<typeof DEFAULT_LABELS, "registers">> & {
    registers?: Partial<Record<DeckRegister, string>>;
  };
  className?: string;
}) {
  const text = {
    ...DEFAULT_LABELS,
    ...labels,
    registers: { ...DEFAULT_LABELS.registers, ...labels?.registers },
  };

  if (loading) {
    return (
      <article
        aria-label={text.loadingContent}
        aria-busy="true"
        className={cn(
          "rounded-xl border border-border bg-card p-5 shadow-xs",
          className,
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Skeleton className="h-6 w-16 rounded-full" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <Skeleton className="h-8 w-20 rounded-md" />
        </div>
        <div className="mt-4 space-y-2">
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-5 w-1/2" />
        </div>
        <Skeleton className="mt-4 h-10 w-full rounded-lg" />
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
        <span>{error ?? text.loadingContent}</span>
      </article>
    );
  }

  return (
    <article
      data-testid="personal-word-card"
      data-card-id={card.card_id}
      className={cn(
        "flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-xs transition-colors",
        (disabled || deleting) && "opacity-60",
        className,
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <LevelBadge
            level={card.level}
            language={language}
            size="sm"
            levelPrefix={text.levelPrefix}
            disabled={disabled || deleting}
          />
          <Badge variant="outline" data-testid="word-personal-tag">
            {text.personalTag}
          </Badge>
          {card.register ? (
            <Badge
              variant="secondary"
              data-testid="word-register-tag"
              className="text-[0.7rem]"
            >
              {text.registers[card.register]}
            </Badge>
          ) : null}
        </div>
        <span className="font-mono text-xs font-semibold text-primary">
          {card.front}
        </span>
      </header>

      <HighlightedSentence
        sentence={card.example}
        word={card.front}
        sentenceTestId="word-card-sentence"
        fallbackWordTestId="word-card-fallback-word"
      />

      <TextReveal
        text={card.example_back}
        exampleLabel={card.front}
        exampleText={card.back}
        usageNote={card.usage_note}
        usageNoteLabel={text.usageNoteLabel}
        showLabel={text.showTranslation}
        hideLabel={text.hideTranslation}
        disabled={disabled || deleting}
      />

      {onOpenTutor || onDelete ? (
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          {onOpenTutor ? (
            <button
              type="button"
              data-testid="word-tutor-button"
              disabled={disabled || deleting}
              onClick={() => onOpenTutor(card.card_id)}
              className="inline-flex min-h-12 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              <span>{text.tutorAction}</span>
            </button>
          ) : (
            <span />
          )}

          {onDelete ? (
            <button
              type="button"
              data-testid="word-delete-button"
              disabled={disabled || deleting}
              onClick={() => onDelete(card)}
              className="inline-flex min-h-12 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-danger-text transition-colors hover:bg-danger-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              <span>{text.deleteAction}</span>
            </button>
          ) : null}
        </footer>
      ) : null}
    </article>
  );
}
