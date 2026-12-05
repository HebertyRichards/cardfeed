"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  Flag,
  Info,
  Loader2,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Volume2,
  X,
} from "lucide-react";
import { useFormatter } from "next-intl";
import { AudioPlayer } from "@/components/ui/AudioPlayer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HighlightedSentence } from "@/components/ui/HighlightedSentence";
import { LevelBadge } from "@/components/ui/LevelBadge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getCardCatalogAudioAssetId,
  type CatalogAudioState,
} from "@/lib/catalog-audio";
import { cn } from "@/lib/utils";
import type { Language } from "@/schema/curriculum";
import type { DeckRegister } from "@/schema/decks";
import type { ReviewGrade, StudyCardOut } from "@/schema/srs";
import { useAudioPlayerStore } from "@/stores/audio-player";

const SWIPE_THRESHOLD_PX = 72;
const SWIPE_PREVIEW_PX = 28;

const DEFAULT_LABELS = {
  closeLabel: "Voltar ao feed",
  levelPrefix: "Nível",
  personalTag: "Pessoal",
  progressLabel: "Progresso da revisão",
  tapToReveal: "Toque para revelar a tradução",
  translationLabel: "Tradução",
  usageNoteLabel: "Nota de uso",
  gradeAgain: "De novo",
  gradeGood: "Entendi",
  againHint: "←",
  goodHint: "→",
  swipeHint: "Deslize para a esquerda (De novo) ou direita (Entendi), ou use as setas.",
  submitting: "Registrando resposta...",
  loadingTitle: "Carregando revisões...",
  emptyTitle: "Tudo em dia por agora",
  emptyDescription: "Nenhuma revisão pendente agora.",
  backToFeed: "Voltar ao feed",
  errorTitle: "Não foi possível carregar suas revisões",
  retry: "Tentar novamente",
  audioCaption: "Áudio de catálogo",
  playAudio: "Ouvir áudio",
  retryAudio: "Tentar novamente",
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

export type StoryGradeResult =
  | { status: "ok"; message?: string }
  | { status: "quiet"; message: string }
  | { status: "error"; message: string };

export function StoryReviewDeck({
  cards,
  language = "en-US",
  audioUrls,
  audioStates,
  onRequestAudio,
  loading = false,
  error = null,
  disabled = false,
  shortcutsDisabled = false,
  quietNotice = null,
  statusNotice = null,
  reportedCardIds,
  reportingCardId = null,
  closeHref = "/feed",
  onGrade,
  onOpenTutor,
  onReport,
  onComplete,
  onRetry,
  labels,
  className,
}: {
  cards: readonly StudyCardOut[];
  language?: Language;
  /** Optional map of card_id -> resolved audio URL. Missing entries fall back to lazy audioStates. */
  audioUrls?: Readonly<Record<string, string | null | undefined>>;
  /** Lazy catalog audio state map keyed by audio_asset_id (BR-007). */
  audioStates?: Readonly<Record<string, CatalogAudioState>>;
  /** Triggered when the learner presses play on a card with a catalog audio asset id. */
  onRequestAudio?: (assetId: string, playerId: string) => void;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  shortcutsDisabled?: boolean;
  quietNotice?: string | null;
  statusNotice?: string | null;
  reportedCardIds?: ReadonlySet<string>;
  reportingCardId?: string | null;
  closeHref?: string;
  onGrade?: (cardId: string, grade: ReviewGrade) => Promise<StoryGradeResult>;
  onOpenTutor?: (cardId: string) => void;
  onReport?: (cardId: string) => void;
  onComplete?: () => void;
  onRetry?: () => void;
  labels?: Partial<Omit<typeof DEFAULT_LABELS, "audio" | "registers">> & {
    audio?: Partial<typeof DEFAULT_LABELS.audio>;
    registers?: Partial<Record<DeckRegister, string>>;
  };
  className?: string;
}) {
  const format = useFormatter();
  const text = {
    ...DEFAULT_LABELS,
    ...labels,
    registers: { ...DEFAULT_LABELS.registers, ...labels?.registers },
    audio: { ...DEFAULT_LABELS.audio, ...labels?.audio },
  };

  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "ok" | "quiet" | "error";
    text: string;
  } | null>(null);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const pointerStartRef = useRef<{ x: number; y: number; id: number } | null>(
    null,
  );
  const draggedRef = useRef(false);
  const submittingRef = useRef(false);

  const currentCard = cards[currentIndex] ?? null;
  const audioId = currentCard ? `story-review:${currentCard.card_id}` : null;
  const catalogAudioAssetId = currentCard
    ? getCardCatalogAudioAssetId(currentCard)
    : null;
  const currentAudioState = catalogAudioAssetId
    ? audioStates?.[catalogAudioAssetId]
    : undefined;
  const audioUrl = currentCard
    ? (audioUrls?.[currentCard.card_id] ??
      (currentAudioState?.status === "ready" ? currentAudioState.url : null))
    : null;
  const isAudioLoading = currentAudioState?.status === "loading";
  const audioError =
    currentAudioState?.status === "error" ? currentAudioState.error : null;
  const isCurrentReported = currentCard
    ? (reportedCardIds?.has(currentCard.card_id) ?? false)
    : false;
  const isCurrentReporting = currentCard
    ? reportingCardId === currentCard.card_id
    : false;

  const isPlaying = useAudioPlayerStore((state) =>
    audioId !== null ? state.activeId === audioId : false,
  );
  const playAudio = useAudioPlayerStore((state) => state.play);
  const pauseAudio = useAudioPlayerStore((state) => state.pause);
  const stopAll = useAudioPlayerStore((state) => state.stopAll);

  useEffect(() => {
    stopAll();
    return () => {
      stopAll();
    };
  }, [currentIndex, stopAll]);

  const submitGrade = useCallback(
    async (grade: ReviewGrade) => {
      if (!currentCard || !onGrade || disabled || submittingRef.current) return;

      submittingRef.current = true;
      setSubmitting(true);
      stopAll();

      try {
        const result = await onGrade(currentCard.card_id, grade);

        if (result.status === "error") {
          setFeedback({ kind: "error", text: result.message });
          return;
        }

        if (result.status === "quiet") {
          setFeedback({ kind: "quiet", text: result.message });
        } else if (result.message) {
          setFeedback({ kind: "ok", text: result.message });
        } else {
          setFeedback(null);
        }

        const nextIndex = currentIndex + 1;
        setRevealed(false);
        setDragX(0);
        setCurrentIndex(nextIndex);

        if (nextIndex >= cards.length) {
          onComplete?.();
        }
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [cards.length, currentCard, currentIndex, disabled, onComplete, onGrade, stopAll],
  );

  useEffect(() => {
    if (loading || error || !currentCard || disabled || shortcutsDisabled) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        void submitGrade("good");
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        void submitGrade("again");
      } else if (
        event.key === " " &&
        target?.tagName !== "BUTTON" &&
        target?.tagName !== "A"
      ) {
        event.preventDefault();
        setRevealed((prev) => !prev);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentCard, disabled, error, loading, shortcutsDisabled, submitGrade]);

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (disabled || submitting || !currentCard) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, audio")) return;

    pointerStartRef.current = {
      x: event.clientX,
      y: event.clientY,
      id: event.pointerId,
    };
    draggedRef.current = false;
    setIsDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const start = pointerStartRef.current;
    if (!start || start.id !== event.pointerId) return;

    const deltaX = event.clientX - start.x;
    const deltaY = event.clientY - start.y;

    if (Math.abs(deltaX) > 10 && Math.abs(deltaX) > Math.abs(deltaY)) {
      draggedRef.current = true;
      setDragX(Math.max(-160, Math.min(160, deltaX)));
    }
  }

  function finishPointer(event: React.PointerEvent<HTMLDivElement>) {
    const start = pointerStartRef.current;
    if (!start || start.id !== event.pointerId) return;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    const finalDeltaX = event.clientX - start.x;
    const wasDragged = draggedRef.current;

    pointerStartRef.current = null;
    setIsDragging(false);
    setDragX(0);

    if (wasDragged && finalDeltaX >= SWIPE_THRESHOLD_PX) {
      void submitGrade("good");
    } else if (wasDragged && finalDeltaX <= -SWIPE_THRESHOLD_PX) {
      void submitGrade("again");
    } else if (!wasDragged && !revealed) {
      setRevealed(true);
    }
  }

  if (loading) {
    return (
      <section
        aria-label={text.loadingTitle}
        aria-busy="true"
        className={cn(
          "mx-auto flex min-h-dvh w-full max-w-md flex-col justify-between px-4 py-5",
          className,
        )}
      >
        <div className="space-y-4">
          <div className="flex gap-1.5">
            <Skeleton className="h-1 flex-1 rounded-full" />
            <Skeleton className="h-1 flex-1 rounded-full" />
            <Skeleton className="h-1 flex-1 rounded-full" />
          </div>
          <div className="flex items-center justify-between">
            <Skeleton className="h-6 w-20 rounded-full" />
            <Skeleton className="size-9 rounded-full" />
          </div>
        </div>
        <div className="my-6 flex flex-1 flex-col justify-center rounded-2xl border border-border bg-card p-6 shadow-xs">
          <Skeleton className="mx-auto h-8 w-3/4" />
          <Skeleton className="mx-auto mt-3 h-5 w-1/2" />
          <Skeleton className="mt-8 h-11 w-full rounded-xl" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section
        role="alert"
        className={cn(
          "mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-8",
          className,
        )}
      >
        <div className="rounded-2xl border border-destructive/40 bg-card p-6 text-center shadow-xs">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-danger-soft text-danger-text">
            <AlertCircle className="size-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-xl font-semibold text-card-foreground">
            {text.errorTitle}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">{error}</p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            {onRetry ? (
              <Button type="button" onClick={onRetry}>
                <RefreshCw className="size-4" aria-hidden="true" />
                <span>{text.retry}</span>
              </Button>
            ) : null}
            <Button asChild variant="outline">
              <Link href={closeHref}>{text.backToFeed}</Link>
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const activeFeedback =
    feedback ??
    (quietNotice
      ? { kind: "quiet" as const, text: quietNotice }
      : statusNotice
        ? { kind: "ok" as const, text: statusNotice }
        : null);

  if (!currentCard) {
    return (
      <section
        data-testid="story-review-empty"
        className={cn(
          "mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-4 px-4 py-8",
          className,
        )}
      >
        {activeFeedback ? (
          <p
            role={activeFeedback.kind === "error" ? "alert" : "status"}
            data-testid="story-feedback"
            className={cn(
              "rounded-xl border px-3.5 py-2.5 text-center text-xs font-medium",
              activeFeedback.kind === "error"
                ? "border-destructive/30 bg-danger-soft text-danger-text"
                : "border-border bg-secondary text-foreground",
            )}
          >
            {activeFeedback.text}
          </p>
        ) : null}
        <div className="rounded-2xl border border-border bg-card p-6 text-center shadow-xs sm:p-8">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-success-soft text-success-text">
            <CheckCircle2 className="size-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-semibold text-card-foreground">
            {text.emptyTitle}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {text.emptyDescription}
          </p>
          <div className="mt-6">
            <Button asChild className="w-full sm:w-auto">
              <Link href={closeHref}>{text.backToFeed}</Link>
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const swipeDirection =
    dragX >= SWIPE_PREVIEW_PX
      ? "good"
      : dragX <= -SWIPE_PREVIEW_PX
        ? "again"
        : null;

  return (
    <section
      data-testid="story-review-deck"
      className={cn(
        "mx-auto flex min-h-dvh w-full max-w-md flex-col justify-between px-4 py-4 sm:py-6",
        disabled && "opacity-60",
        className,
      )}
    >
      <header className="space-y-3">
        <div
          role="progressbar"
          aria-label={text.progressLabel}
          aria-valuemin={1}
          aria-valuemax={cards.length}
          aria-valuenow={currentIndex + 1}
          className="flex gap-1"
        >
          {cards.map((card, index) => (
            <span
              key={card.card_id}
              className={cn(
                "h-1 flex-1 rounded-full transition-colors duration-200",
                index < currentIndex
                  ? "bg-primary"
                  : index === currentIndex
                    ? "bg-story-ring-secondary"
                    : "bg-secondary",
              )}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <LevelBadge
              level={currentCard.level}
              language={language}
              size="sm"
              levelPrefix={text.levelPrefix}
              disabled={disabled}
            />
            {currentCard.source === "personal" ? (
              <Badge variant="outline" data-testid="story-personal-tag">
                {text.personalTag}
              </Badge>
            ) : null}
            {currentCard.register ? (
              <Badge
                variant="secondary"
                data-testid="story-register-tag"
                className="text-[0.7rem]"
              >
                {text.registers[currentCard.register]}
              </Badge>
            ) : null}
            <span
              data-testid="story-progress-counter"
              className="font-mono text-xs font-medium text-muted-foreground tabular-nums"
            >
              {format.number(currentIndex + 1)} / {format.number(cards.length)}
            </span>
          </div>

          <Button asChild variant="ghost" size="icon">
            <Link href={closeHref} aria-label={text.closeLabel}>
              <X className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </header>

      <div className="my-4 flex flex-1 flex-col justify-center gap-3">
        {feedback ? (
          <p
            role={feedback.kind === "error" ? "alert" : "status"}
            data-testid="story-feedback"
            className={cn(
              "rounded-xl border px-3.5 py-2.5 text-center text-xs font-medium",
              feedback.kind === "error"
                ? "border-destructive/30 bg-danger-soft text-danger-text"
                : "border-border bg-secondary text-foreground",
            )}
          >
            {feedback.text}
          </p>
        ) : null}

        <div
          data-testid="story-card-surface"
          data-card-id={currentCard.card_id}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointer}
          onPointerCancel={finishPointer}
          style={{
            transform: `translateX(${dragX}px) rotate(${dragX * 0.03}deg)`,
          }}
          className={cn(
            "relative flex min-h-[22rem] touch-pan-y flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-sm select-none",
            !isDragging && "transition-transform duration-200",
            swipeDirection === "good" && "border-success/60",
            swipeDirection === "again" && "border-warning/60",
          )}
        >
          {swipeDirection ? (
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute top-4 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider",
                swipeDirection === "good"
                  ? "left-4 bg-success-soft text-success-text"
                  : "right-4 bg-warning-soft text-warning-text",
              )}
            >
              {swipeDirection === "good" ? text.gradeGood : text.gradeAgain}
            </div>
          ) : null}

          <div className="flex flex-1 flex-col items-center justify-center gap-5 py-6 text-center">
            <HighlightedSentence
              sentence={currentCard.example}
              word={currentCard.front}
              as="h1"
              align="center"
              sentenceTestId="story-card-front"
              fallbackWordTestId="story-card-fallback-word"
              sentenceClassName="text-2xl sm:text-3xl"
            />

            {audioUrl && audioId ? (
              <AudioPlayer
                src={audioUrl}
                label={currentCard.example}
                caption={`${text.audioCaption} · ${language}`}
                disabled={disabled || submitting}
                isPlaying={isPlaying}
                onPlayStateChange={(next) => {
                  if (next) {
                    playAudio(audioId);
                  } else {
                    pauseAudio(audioId);
                  }
                }}
                labels={text.audio}
                className="w-full text-left"
              />
            ) : catalogAudioAssetId && onRequestAudio && audioId ? (
              <div className="flex w-full flex-col items-center gap-2">
                <button
                  type="button"
                  data-testid="story-audio-button"
                  disabled={disabled || submitting || isAudioLoading}
                  aria-busy={isAudioLoading || undefined}
                  onClick={() => onRequestAudio(catalogAudioAssetId, audioId)}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border bg-secondary/50 px-4 text-xs font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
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
                    data-testid="story-audio-error"
                    className="flex items-start gap-1.5 rounded-lg bg-danger-soft px-3 py-1.5 text-left text-xs font-medium text-danger-text"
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
          </div>

          <div className="space-y-3 border-t border-border pt-4">
            {revealed ? (
              <div
                data-testid="story-card-revealed"
                className="space-y-3 text-left"
              >
                <div>
                  <p className="font-mono text-[0.7rem] font-semibold uppercase tracking-wider text-muted-foreground">
                    {text.translationLabel}
                  </p>
                  <p className="mt-1 text-base leading-snug font-semibold text-card-foreground sm:text-lg">
                    {currentCard.example_back}
                  </p>
                </div>
                <div className="rounded-lg bg-secondary/60 px-3.5 py-2.5 text-sm text-foreground">
                  <span className="mr-1.5 font-semibold text-foreground">
                    {currentCard.front}:
                  </span>
                  <span className="text-muted-foreground">
                    {currentCard.back}
                  </span>
                </div>
                {currentCard.usage_note ? (
                  <aside
                    data-testid="usage-note"
                    className="flex items-start gap-2.5 rounded-lg bg-warning-soft px-3 py-2.5 text-xs leading-relaxed text-warning-text"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning-text"
                    >
                      <Info className="size-3.5" />
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-mono text-[0.65rem] font-semibold uppercase tracking-wider">
                        {text.usageNoteLabel}
                      </p>
                      <p>{currentCard.usage_note}</p>
                    </div>
                  </aside>
                ) : null}
              </div>
            ) : (
              <button
                type="button"
                data-testid="story-reveal-button"
                disabled={disabled || submitting}
                aria-expanded={revealed}
                onClick={() => setRevealed(true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-secondary/40 px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
              >
                <Eye className="size-4 text-primary" aria-hidden="true" />
                <span>{text.tapToReveal}</span>
              </button>
            )}

            {onOpenTutor || (onReport && currentCard.source === "official") ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                {onOpenTutor ? (
                  <button
                    type="button"
                    data-testid="story-tutor-button"
                    disabled={disabled || submitting}
                    onClick={() => onOpenTutor(currentCard.card_id)}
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

                {onReport && currentCard.source === "official" ? (
                  <button
                    type="button"
                    data-testid="story-report-button"
                    disabled={
                      disabled ||
                      submitting ||
                      isCurrentReported ||
                      isCurrentReporting
                    }
                    onClick={() => onReport(currentCard.card_id)}
                    className="inline-flex min-h-12 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
                  >
                    {isCurrentReported ? (
                      <Check className="size-3.5" aria-hidden="true" />
                    ) : (
                      <Flag className="size-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {isCurrentReporting
                        ? text.reportingAction
                        : isCurrentReported
                          ? text.reportedAction
                          : text.reportAction}
                    </span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <footer className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="outline"
            size="lg"
            data-testid="story-grade-again"
            disabled={disabled || submitting}
            onClick={() => void submitGrade("again")}
            className="h-12 justify-between px-4"
          >
            <span className="flex items-center gap-2">
              <RotateCcw className="size-4 text-warning" aria-hidden="true" />
              <span>{text.gradeAgain}</span>
            </span>
            <kbd className="hidden rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[0.7rem] text-muted-foreground sm:inline-block">
              {text.againHint}
            </kbd>
          </Button>

          <Button
            type="button"
            size="lg"
            data-testid="story-grade-good"
            disabled={disabled || submitting}
            onClick={() => void submitGrade("good")}
            className="h-12 justify-between px-4"
          >
            <span className="flex items-center gap-2">
              <Check className="size-4" aria-hidden="true" />
              <span>{text.gradeGood}</span>
            </span>
            <kbd className="hidden rounded border border-primary-foreground/30 bg-primary-foreground/15 px-1.5 py-0.5 font-mono text-[0.7rem] text-primary-foreground sm:inline-block">
              {text.goodHint}
            </kbd>
          </Button>
        </div>

        <p className="text-center text-xs text-muted-foreground">
          {submitting ? text.submitting : text.swipeHint}
        </p>
      </footer>
    </section>
  );
}
