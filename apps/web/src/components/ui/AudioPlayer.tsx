"use client";

import { useEffect, useRef, useState } from "react";
import { messages } from "@/lib/i18n";
import { AlertIcon, PauseIcon, PlayIcon } from "./Icons";
import styles from "./AudioPlayer.module.css";

export interface AudioPlayerProps {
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
  className?: string;
}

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
  className,
}: AudioPlayerProps) {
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
        setPlaybackError(messages.ui.audio.playbackError);
        onPlayStateChange?.(false);
      });
    } else if (!isPlaying && !audio.paused) {
      audio.pause();
    }
  }, [isControlled, isPlaying, onPlayStateChange, src]);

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
      setPlaybackError(messages.ui.audio.playbackError);
      setPlayingState(false);
    }
  }

  const progressPercent =
    duration > 0 ? Math.min((currentTime / duration) * 100, 100) : 0;

  const timeText = loading
    ? messages.ui.audio.loading
    : duration > 0
      ? `${formatSeconds(currentTime)} / ${formatSeconds(duration)}`
      : (durationLabel ?? (src ? "0:00" : messages.ui.audio.unavailable));

  return (
    <div
      className={[
        styles.player,
        disabled ? styles.disabled : "",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className={styles.row}>
        <button
          type="button"
          className={styles.playButton}
          onClick={handleToggle}
          disabled={isDisabled}
          aria-label={
            playing
              ? `${messages.ui.audio.pause}: ${label}`
              : `${messages.ui.audio.play}: ${label}`
          }
          aria-busy={loading || undefined}
        >
          {loading ? (
            <span className={styles.spinner} aria-hidden="true" />
          ) : playing ? (
            <PauseIcon className={styles.playIcon} />
          ) : (
            <PlayIcon className={styles.playIcon} />
          )}
        </button>

        <div className={styles.details}>
          <div className={styles.metaRow}>
            <span className={styles.caption}>{caption ?? label}</span>
            <span className={styles.time}>{timeText}</span>
          </div>
          <div
            className={styles.track}
            role="progressbar"
            aria-label={messages.ui.audio.progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={loading ? undefined : Math.round(progressPercent)}
          >
            <div
              className={`${styles.fill} ${loading ? styles.fillLoading : ""}`}
              style={loading ? undefined : { width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {activeError ? (
        <div className={styles.errorBox} role="alert">
          <AlertIcon className={styles.errorIcon} />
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
            setPlaybackError(messages.ui.audio.playbackError);
            setPlayingState(false);
          }}
        />
      ) : null}
    </div>
  );
}
