"use client";

import { useEffect } from "react";
import {
  AlertCircle,
  Check,
  Flag,
  MessageCircle,
  RotateCcw,
} from "lucide-react";
import { AudioPlayer } from "@/components/ui/AudioPlayer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HighlightedSentence } from "@/components/ui/HighlightedSentence";
import { LevelBadge } from "@/components/ui/LevelBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { TextReveal } from "@/components/ui/TextReveal";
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
  /** Resolved catalog audio URL. Omit or pass null to hide the audio player. */
  audioUrl?: string | null;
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
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
          <Skeleton className="h-4 w-10" />
        </div>
        <div className="mt-5 space-y-2.5">
          <Skeleton className="h-7 w-4/5" />
          <Skeleton className="h-7 w-2/3" />
        </div>
        <Skeleton className="mt-5 h-10 w-full rounded-lg" />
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
      data-testid="card-post"
      data-card-id={card.card_id}
      className={cn(
        "flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-xs transition-colors",
        disabled && "opacity-60",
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
        {positionLabel ? (
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {positionLabel}
          </span>
        ) : null}
      </header>

      <HighlightedSentence
        sentence={card.example}
        word={card.front}
        sentenceTestId="card-post-sentence"
        fallbackWordTestId="card-post-fallback-word"
        sentenceClassName="sm:text-[1.65rem]"
      />

      {audioUrl && audioId ? (
        <AudioPlayer
          src={audioUrl}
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

      {onOpenTutor || (onReport && card.source === "official") ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {onOpenTutor ? (
            <button
              type="button"
              data-testid="card-tutor-button"
              disabled={disabled}
              onClick={() => onOpenTutor(card.card_id)}
              className="inline-flex min-h-12 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
            >
              <MessageCircle
                className="size-4 text-primary"
                aria-hidden="true"
              />
              <span>{text.tutorAction}</span>
            </button>
          ) : (
            <span />
          )}

          {onReport && card.source === "official" ? (
            <button
              type="button"
              data-testid="card-report-button"
              disabled={disabled || reported || reporting}
              onClick={() => onReport(card.card_id)}
              className="inline-flex min-h-12 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
            >
              {reported ? (
                <Check className="size-3.5" aria-hidden="true" />
              ) : (
                <Flag className="size-3.5" aria-hidden="true" />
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
        <footer className="flex items-center gap-2 border-t border-border pt-3.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="flex-1"
            disabled={disabled || submitting}
            onClick={() => onGrade(card.card_id, "again")}
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>{submitting ? text.submitting : text.gradeAgain}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            className="flex-1"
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
