"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "./skeleton";

const DEFAULT_LABELS = {
  play: "Reproduzir áudio",
  pause: "Pausar áudio",
  loading: "Carregando áudio...",
  unavailable: "Áudio indisponível",
  playbackError: "Não foi possível reproduzir este áudio.",
  progress: "Progresso do áudio",
};

function formatSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function AudioPlayer({
  src,
  label,
  caption,
  durationLabel,
  loading = false,
  error = null,
  disabled = false,
  isPlaying,
  onPlayStateChange,
  labels,
  className,
}: {
  /** Audio URL already resolved by the server. */
  src: string | null;
  label: string;
  caption?: string;
  durationLabel?: string;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  isPlaying?: boolean;
  onPlayStateChange?: (playing: boolean) => void;
  labels?: Partial<typeof DEFAULT_LABELS>;
  className?: string;
}) {
  const text = { ...DEFAULT_LABELS, ...labels };
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [internalPlaying, setInternalPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const isControlled = isPlaying !== undefined;
  const playing = isControlled ? isPlaying : internalPlaying;
  const activeError = error ?? playbackError;
  const isDisabled = disabled || loading || !src;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !isControlled) return;

    if (isPlaying && audio.paused && src) {
      audio.play().catch(() => {
        setPlaybackError(text.playbackError);
        onPlayStateChange?.(false);
      });
    } else if (!isPlaying && !audio.paused) {
      audio.pause();
    }
  }, [isControlled, isPlaying, onPlayStateChange, src, text.playbackError]);

  function setPlayingState(next: boolean) {
    if (!isControlled) {
      setInternalPlaying(next);
    }
    onPlayStateChange?.(next);
  }

  async function handleToggle() {
    const audio = audioRef.current;
    if (isDisabled || !audio) return;

    setPlaybackError(null);

    if (playing) {
      audio.pause();
      setPlayingState(false);
      return;
    }

    try {
      await audio.play();
      setPlayingState(true);
    } catch {
      setPlaybackError(text.playbackError);
      setPlayingState(false);
    }
  }

  const progressPercent =
    duration > 0 ? Math.min((currentTime / duration) * 100, 100) : 0;

  const timeText = loading
    ? text.loading
    : duration > 0
      ? `${formatSeconds(currentTime)} / ${formatSeconds(duration)}`
      : (durationLabel ?? (src ? "0:00" : text.unavailable));

  return (
    <div
      className={cn(
        "flex flex-col gap-2.5 rounded-xl border border-border bg-card p-3",
        disabled && "opacity-60",
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleToggle}
          disabled={isDisabled}
          aria-label={
            playing ? `${text.pause}: ${label}` : `${text.play}: ${label}`
          }
          aria-busy={loading || undefined}
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
        >
          {loading ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : playing ? (
            <Pause className="size-4" aria-hidden="true" />
          ) : (
            <Play className="size-4 translate-x-0.5" aria-hidden="true" />
          )}
        </button>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="truncate font-medium text-foreground">
              {caption ?? label}
            </span>
            <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
              {timeText}
            </span>
          </div>

          {loading ? (
            <Skeleton className="h-2 w-full rounded-full" />
          ) : (
            <div
              role="progressbar"
              aria-label={text.progress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progressPercent)}
              className="h-2 w-full overflow-hidden rounded-full bg-secondary"
            >
              <div
                className="h-full rounded-full bg-primary transition-all duration-150"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          )}
        </div>
      </div>

      {activeError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3 py-2 text-xs text-danger-text"
        >
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>{activeError}</span>
        </div>
      ) : null}

      {src ? (
        <audio
          ref={audioRef}
          src={src}
          preload="none"
          onLoadedMetadata={(event) => {
            setDuration(event.currentTarget.duration);
          }}
          onTimeUpdate={(event) => {
            setCurrentTime(event.currentTarget.currentTime);
          }}
          onEnded={() => {
            setCurrentTime(0);
            setPlayingState(false);
          }}
          onError={() => {
            setPlaybackError(text.playbackError);
            setPlayingState(false);
          }}
        />
      ) : null}
    </div>
  );
}
