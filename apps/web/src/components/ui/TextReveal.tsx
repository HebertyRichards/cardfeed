"use client";

import { useId, useState } from "react";
import { messages } from "@/lib/i18n";
import { AlertIcon, ChevronDownIcon } from "./Icons";
import styles from "./TextReveal.module.css";

export interface TextRevealProps {
  text: string;
  exampleText?: string;
  showLabel?: string;
  hideLabel?: string;
  defaultRevealed?: boolean;
  revealed?: boolean;
  onToggle?: (nextRevealed: boolean) => void;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  className?: string;
}

export function TextReveal({
  text,
  exampleText,
  showLabel = messages.ui.textReveal.show,
  hideLabel = messages.ui.textReveal.hide,
  defaultRevealed = false,
  revealed,
  onToggle,
  loading = false,
  error = null,
  disabled = false,
  className,
}: TextRevealProps) {
  const [internalRevealed, setInternalRevealed] = useState(defaultRevealed);
  const panelId = useId();

  const isControlled = revealed !== undefined;
  const isOpen = isControlled ? revealed : internalRevealed;
  const isDisabled = disabled || loading;

  function handleToggle() {
    if (isDisabled) return;
    const next = !isOpen;
    if (!isControlled) {
      setInternalRevealed(next);
    }
    onToggle?.(next);
  }

  return (
    <div className={[styles.container, className ?? ""].filter(Boolean).join(" ")}>
      <button
        type="button"
        className={styles.trigger}
        onClick={handleToggle}
        disabled={isDisabled}
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-busy={loading || undefined}
      >
        <span>
          {loading
            ? messages.ui.textReveal.loading
            : isOpen
              ? hideLabel
              : showLabel}
        </span>
        <ChevronDownIcon
          className={`${styles.chevron} ${isOpen ? styles.chevronOpen : ""}`}
        />
      </button>

      {error ? (
        <div className={styles.errorBox} role="alert">
          <AlertIcon className={styles.errorIcon} />
          <span>{error}</span>
        </div>
      ) : null}

      {isOpen && !error ? (
        <div id={panelId} className={styles.panel}>
          {loading ? (
            <div className={styles.loadingBlock} aria-hidden="true" />
          ) : (
            <>
              <p className={styles.text}>{text}</p>
              {exampleText ? (
                <p className={styles.example}>
                  <span className={styles.exampleLabel}>
                    {messages.ui.textReveal.exampleLabel}:
                  </span>
                  {exampleText}
                </p>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
