"use client";

import { messages } from "@/lib/i18n";
import styles from "./ProgressBar.module.css";

export type ProgressTone = "accent" | "success" | "warning" | "danger";

export interface ProgressBarProps {
  value: number;
  max: number;
  label: string;
  valueText?: string;
  tone?: ProgressTone;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  className?: string;
}

export function ProgressBar({
  value,
  max,
  label,
  valueText,
  tone = "accent",
  loading = false,
  error = null,
  disabled = false,
  className,
}: ProgressBarProps) {
  const safeMax = max > 0 ? max : 1;
  const clamped = Math.min(Math.max(value, 0), safeMax);
  const percent = (clamped / safeMax) * 100;

  const containerClasses = [
    styles.container,
    disabled ? styles.disabled : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  const activeTone: ProgressTone = error ? "danger" : tone;

  return (
    <div className={containerClasses}>
      <div className={styles.header}>
        <span className={styles.label}>{label}</span>
        {loading ? (
          <span className={styles.valueText}>{messages.ui.loading}...</span>
        ) : valueText ? (
          <span className={styles.valueText}>{valueText}</span>
        ) : null}
      </div>

      <div
        className={styles.track}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={loading ? undefined : clamped}
        aria-valuetext={loading ? messages.ui.loading : valueText}
        aria-busy={loading || undefined}
      >
        {loading ? (
          <div className={`${styles.fill} ${styles.loading}`} />
        ) : (
          <div
            className={`${styles.fill} ${styles[activeTone]}`}
            style={{ width: `${percent}%` }}
          />
        )}
      </div>

      {error ? (
        <p className={styles.errorText} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
