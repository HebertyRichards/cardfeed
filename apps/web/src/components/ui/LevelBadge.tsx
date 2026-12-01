"use client";

import { messages } from "@/lib/i18n";
import styles from "./LevelBadge.module.css";

export type CefrLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export type LevelBadgeSize = "sm" | "md";

export interface LevelBadgeProps {
  level: CefrLevel;
  language?: string;
  size?: LevelBadgeSize;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
}

export function LevelBadge({
  level,
  language,
  size = "md",
  loading = false,
  disabled = false,
  className,
}: LevelBadgeProps) {
  if (loading) {
    return (
      <span
        className={[styles.badge, styles[size], styles.loading, className ?? ""]
          .filter(Boolean)
          .join(" ")}
        role="status"
        aria-label={messages.ui.loading}
        aria-busy="true"
      >
        {level}
      </span>
    );
  }

  const classes = [
    styles.badge,
    styles[size],
    styles[level],
    disabled ? styles.disabled : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span
      className={classes}
      aria-label={`${messages.ui.levelPrefix} ${level}${language ? ` (${language})` : ""}`}
    >
      <span>{level}</span>
      {language ? <span className={styles.language}>{language}</span> : null}
    </span>
  );
}
