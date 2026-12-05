"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Flag,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  RotateCcw,
  Volume2,
} from "lucide-react";
import { AudioPlayer } from "@/components/ui/AudioPlayer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HighlightedSentence } from "@/components/ui/HighlightedSentence";
import { LevelBadge } from "@/components/ui/LevelBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { TextReveal } from "@/components/ui/TextReveal";
import {
  getCardCatalogAudioAssetId,
  type CatalogAudioState,
} from "@/lib/catalog-audio";
import { cn } from "@/lib/utils";
import type { Language } from "@/schema/curriculum";
import type { DeckRegister } from "@/schema/decks";
import type { ReviewGrade, StudyCardOut } from "@/schema/srs";
import { useAudioPlayerStore } from "@/stores/audio-player";

const DEFAULT_LABELS = {
  newCardBadge: "Novo card",
  personalTag: "Pessoal",
  levelPrefix: "Nível",
  showTranslation: "Mostrar tradução",
  hideTranslation: "Ocultar tradução",
  usageNoteLabel: "Nota de uso",
  loadingContent: "Carregando card...",
  audioCaption: "Áudio de catálogo",
  playAudio: "Ouvir áudio",
  retryAudio: "Tentar novamente",
  moreActions: "Mais",
  moreActionsAria: "Mais ações do card",
  gradeAgain: "De novo",
  gradeGood: "Entendi",
  submitting: "Salvando...",
  tutorAction: "Perguntar ao tutor",
  reportAction: "Reportar problema",
  reportedAction: "Problema reportado",
  reportingAction: "Reportando...",
  registers: {
    formal: "Formal",
    neutral: "Neutro",
    informal: "Informal",
    slang: "Gíria",
    vulgar: "Vulgar",
  } satisfies Record<DeckRegister, string>,
  audio: {
    play: "Reproduzir áudio",
    pause: "Pausar áudio",
    loading: "Carregando áudio...",
    unavailable: "Áudio indisponível",
    playbackError: "Não foi possível reproduzir este áudio.",
    progress: "Progresso do áudio",
  },
};

export function CardPost({
  card,
  language = "en-US",
  positionLabel,
  audioUrl = null,
  audioState,
  onRequestAudio,
  loading = false,
  error = null,
  disabled = false,
  submitting = false,
  reported = false,
  reporting = false,
  notice = null,
  onGrade,
  onOpenTutor,
  onReport,
  labels,
  className,
}: {
  card?: StudyCardOut;
  language?: Language;
  positionLabel?: string;
  /** Resolved catalog audio URL. Omit or pass null to rely on lazy audioState or hide audio. */
  audioUrl?: string | null;
  /** Lazy catalog audio fetch state keyed by the card's audio asset id (BR-007). */
  audioState?: CatalogAudioState;
  /** Triggered when the learner presses play on a card with a catalog audio asset id. */
  onRequestAudio?: (assetId: string, playerId: string) => void;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  submitting?: boolean;
  reported?: boolean;
  reporting?: boolean;
  notice?: { kind: "info" | "error"; text: string } | null;
  onGrade?: (cardId: string, grade: ReviewGrade) => void;
  onOpenTutor?: (cardId: string) => void;
  onReport?: (cardId: string) => void;
  labels?: Partial<Omit<typeof DEFAULT_LABELS, "audio" | "registers">> & {
    audio?: Partial<typeof DEFAULT_LABELS.audio>;
    registers?: Partial<Record<DeckRegister, string>>;
  };
  className?: string;
}) {
  const text = {
    ...DEFAULT_LABELS,
    ...labels,
    registers: { ...DEFAULT_LABELS.registers, ...labels?.registers },
    audio: { ...DEFAULT_LABELS.audio, ...labels?.audio },
  };

  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const audioId = card ? `card-post:${card.card_id}` : null;
  const isPlaying = useAudioPlayerStore((state) =>
    audioId !== null ? state.activeId === audioId : false,
  );
  const playAudio = useAudioPlayerStore((state) => state.play);
  const pauseAudio = useAudioPlayerStore((state) => state.pause);

  useEffect(() => {
    return () => {
      if (audioId !== null) {
        pauseAudio(audioId);
      }
    };
  }, [audioId, pauseAudio]);

  useEffect(() => {
    if (!menuOpen) return;

    function handlePointerDown(event: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  if (loading) {
    return (
      <article
        aria-label={text.loadingContent}
        aria-busy="true"
        className={cn(
          "rounded-xl border border-border bg-card p-4 shadow-xs",
          className,
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Skeleton className="h-6 w-16 rounded-full" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
          <Skeleton className="h-4 w-10" />
        </div>
        <div className="mt-4 space-y-2">
          <Skeleton className="h-6 w-4/5" />
          <Skeleton className="h-6 w-2/3" />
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

  const catalogAudioAssetId = getCardCatalogAudioAssetId(card);
  const resolvedAudioUrl =
    audioUrl ?? (audioState?.status === "ready" ? audioState.url : null);
  const isAudioLoading = audioState?.status === "loading";
  const audioError = audioState?.status === "error" ? audioState.error : null;

  const canOpenTutor = Boolean(onOpenTutor);
  const canReport = Boolean(onReport && card.source === "official");
  const hasSecondaryActions = canOpenTutor || canReport;

  return (
    <article
      data-testid="card-post"
      data-card-id={card.card_id}
      className={cn(
        "flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs transition-colors",
        disabled && "opacity-60",
        className,
      )}
    >
      <header className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <LevelBadge
            level={card.level}
            language={language}
            size="sm"
            levelPrefix={text.levelPrefix}
            disabled={disabled}
          />
          <Badge variant="secondary">{text.newCardBadge}</Badge>
          {card.source === "personal" ? (
            <Badge variant="outline" data-testid="card-personal-tag">
              {text.personalTag}
            </Badge>
          ) : null}
          {card.register ? (
            <Badge
              variant="secondary"
              data-testid="card-register-tag"
              className="text-[0.7rem]"
            >
              {text.registers[card.register]}
            </Badge>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {positionLabel ? (
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {positionLabel}
            </span>
          ) : null}

          {hasSecondaryActions ? (
            <div ref={menuContainerRef} className="relative">
              <button
                type="button"
                data-testid="card-actions-toggle"
                disabled={disabled}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label={text.moreActionsAria}
                title={text.moreActionsAria}
                onClick={() => setMenuOpen((prev) => !prev)}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
              >
                <MoreHorizontal className="size-4 shrink-0" aria-hidden="true" />
                <span>{text.moreActions}</span>
              </button>

              {menuOpen ? (
                <div
                  role="menu"
                  data-testid="card-actions-menu"
                  className="absolute right-0 z-20 mt-1 w-52 rounded-xl border border-border bg-popover p-1.5 shadow-card"
                >
                  {canOpenTutor && onOpenTutor ? (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="card-tutor-button"
                      disabled={disabled}
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenTutor(card.card_id);
                      }}
                      className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg px-3 text-left text-xs font-medium text-popover-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
                    >
                      <MessageCircle
                        className="size-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>{text.tutorAction}</span>
                    </button>
                  ) : null}

                  {canReport && onReport ? (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="card-report-button"
                      disabled={disabled || reported || reporting}
                      onClick={() => {
                        setMenuOpen(false);
                        onReport(card.card_id);
                      }}
                      className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg px-3 text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
                    >
                      {reported ? (
                        <Check className="size-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <Flag className="size-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {reporting
                          ? text.reportingAction
                          : reported
                            ? text.reportedAction
                            : text.reportAction}
                      </span>
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </header>

      <HighlightedSentence
        sentence={card.example}
        word={card.front}
        sentenceTestId="card-post-sentence"
        fallbackWordTestId="card-post-fallback-word"
        sentenceClassName="sm:text-[1.5rem]"
      />

      {resolvedAudioUrl && audioId ? (
        <AudioPlayer
          src={resolvedAudioUrl}
          label={card.example}
          caption={`${text.audioCaption} · ${language}`}
          disabled={disabled}
          isPlaying={isPlaying}
          onPlayStateChange={(next) => {
            if (next) {
              playAudio(audioId);
            } else {
              pauseAudio(audioId);
            }
          }}
          labels={text.audio}
        />
      ) : catalogAudioAssetId && onRequestAudio && audioId ? (
        <div className="flex flex-col items-start gap-1.5">
          <button
            type="button"
            data-testid="card-audio-button"
            disabled={disabled || isAudioLoading}
            aria-busy={isAudioLoading || undefined}
            onClick={() => onRequestAudio(catalogAudioAssetId, audioId)}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border bg-secondary/50 px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
          >
            {isAudioLoading ? (
              <Loader2
                className="size-4 shrink-0 animate-spin text-primary"
                aria-hidden="true"
              />
            ) : (
              <Volume2
                className="size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
            )}
            <span>
              {isAudioLoading
                ? text.audio.loading
                : audioError
                  ? text.retryAudio
                  : text.playAudio}
            </span>
          </button>

          {audioError ? (
            <p
              role="alert"
              data-testid="card-audio-error"
              className="flex items-start gap-1.5 rounded-lg bg-danger-soft px-3 py-1.5 text-xs font-medium text-danger-text"
            >
              <AlertCircle
                className="mt-0.5 size-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>{audioError}</span>
            </p>
          ) : null}
        </div>
      ) : null}

      <TextReveal
        text={card.example_back}
        exampleLabel={card.front}
        exampleText={card.back}
        usageNote={card.usage_note}
        usageNoteLabel={text.usageNoteLabel}
        showLabel={text.showTranslation}
        hideLabel={text.hideTranslation}
        disabled={disabled}
      />

      {notice ? (
        <p
          role={notice.kind === "error" ? "alert" : "status"}
          className={cn(
            "rounded-lg border px-3 py-2 text-xs font-medium",
            notice.kind === "error"
              ? "border-destructive/30 bg-danger-soft text-danger-text"
              : "border-border bg-secondary/60 text-muted-foreground",
          )}
        >
          {notice.text}
        </p>
      ) : null}

      {onGrade ? (
        <footer className="flex items-center gap-2 border-t border-border pt-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="card-grade-again"
            className="min-h-11 flex-1"
            disabled={disabled || submitting}
            onClick={() => onGrade(card.card_id, "again")}
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>{submitting ? text.submitting : text.gradeAgain}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            data-testid="card-grade-good"
            className="min-h-11 flex-1"
            disabled={disabled || submitting}
            onClick={() => onGrade(card.card_id, "good")}
          >
            <Check className="size-3.5" aria-hidden="true" />
            <span>{submitting ? text.submitting : text.gradeGood}</span>
          </Button>
        </footer>
      ) : null}
    </article>
  );
}
