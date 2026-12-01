"use client";

import { useState } from "react";
import { messages } from "@/lib/i18n";
import styles from "./Avatar.module.css";

export type AvatarSize = "sm" | "md" | "lg" | "xl";
export type AvatarStoryState = "none" | "unseen" | "seen" | "active";

export interface AvatarProps {
  name: string;
  src?: string | null;
  size?: AvatarSize;
  storyState?: AvatarStoryState;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return `${first}${second}`.toUpperCase();
}

const storyClassMap: Record<AvatarStoryState, string> = {
  none: styles.storyNone ?? "",
  unseen: styles.storyUnseen ?? "",
  seen: styles.storySeen ?? "",
  active: styles.storyActive ?? "",
};

export function Avatar({
  name,
  src,
  size = "md",
  storyState = "none",
  loading = false,
  disabled = false,
  className,
}: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(src) && src !== failedSrc && !loading;

  const wrapperClasses = [
    styles.wrapper,
    styles[size],
    loading ? styles.storyNone : storyClassMap[storyState],
    disabled ? styles.disabled : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  if (loading) {
    return (
      <span
        className={wrapperClasses}
        role="img"
        aria-label={messages.ui.loading}
        aria-busy="true"
      >
        <span className={`${styles.inner} ${styles.loading}`} />
      </span>
    );
  }

  return (
    <span
      className={wrapperClasses}
      role={showImage ? undefined : "img"}
      aria-label={showImage ? undefined : name}
    >
      <span className={styles.inner}>
        {showImage && src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={name}
            className={styles.image}
            onError={() => setFailedSrc(src)}
          />
        ) : (
          <span aria-hidden="true">{getInitials(name)}</span>
        )}
      </span>
    </span>
  );
}
