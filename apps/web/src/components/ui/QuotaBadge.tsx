"use client";

import { messages } from "@/lib/i18n";
import { AlertIcon, WaveformIcon } from "./Icons";
import styles from "./QuotaBadge.module.css";

export type QuotaTone = "normal" | "low" | "exhausted" | "paused";

export interface QuotaBadgeProps {
  remaining: number;
  limit: number;
  resetLabel?: string;
  promoCredits?: number;
  tone?: QuotaTone;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  className?: string;
}

export function QuotaBadge({
  remaining,
  limit,
  resetLabel,
  promoCredits,
  tone = "normal",
  loading = false,
  error = null,
  disabled = false,
  className,
}: QuotaBadgeProps) {
  if (loading) {
    return (
      <span
        className={[styles.badge, styles.loading, className ?? ""]
          .filter(Boolean)
          .join(" ")}
        role="status"
        aria-busy="true"
      >
        <WaveformIcon className={styles.icon} />
        <span>{messages.ui.quota.loading}</span>
      </span>
    );
  }

  if (error) {
    return (
      <span
        className={[styles.badge, styles.error, className ?? ""]
          .filter(Boolean)
          .join(" ")}
        role="alert"
      >
        <AlertIcon className={styles.icon} />
        <span>{error}</span>
      </span>
    );
  }

  const classes = [
    styles.badge,
    styles[tone],
    disabled ? styles.disabled : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={classes} aria-label={messages.ui.quota.label}>
      <WaveformIcon className={styles.icon} />
      {tone === "paused" ? (
        <span className={styles.count}>{messages.ui.quota.paused}</span>
      ) : (
        <span className={styles.count}>
          {remaining}/{limit}
        </span>
      )}
      {promoCredits && promoCredits > 0 ? (
        <span className={styles.promo}>
          +{promoCredits} {messages.ui.quota.promoPrefix}
        </span>
      ) : null}
      {tone === "exhausted" ? (
        <span className={styles.meta}>{messages.ui.quota.exhausted}</span>
      ) : resetLabel ? (
        <span className={styles.meta}>{resetLabel}</span>
      ) : null}
    </span>
  );
}
