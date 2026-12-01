"use client";

import { type ReactNode, useEffect, useId } from "react";
import { messages } from "@/lib/i18n";
import { AlertIcon, CloseIcon } from "./Icons";
import styles from "./Modal.module.css";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  loading?: boolean;
  error?: string | null;
  dismissible?: boolean;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  loading = false,
  error = null,
  dismissible = true,
}: ModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const canClose = dismissible && !loading;

  useEffect(() => {
    if (!open || !canClose) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, canClose, onClose]);

  if (!open) return null;

  return (
    <div
      className={styles.backdrop}
      onClick={(event) => {
        if (canClose && event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        aria-busy={loading || undefined}
        className={styles.dialog}
      >
        <div className={styles.header}>
          <div className={styles.titleGroup}>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className={styles.description}>
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            className={styles.closeButton}
            onClick={onClose}
            disabled={!canClose}
            aria-label={messages.ui.close}
          >
            <CloseIcon className={styles.closeIcon} />
          </button>
        </div>

        {loading ? <div className={styles.loadingBar} aria-hidden="true" /> : null}

        {error ? (
          <div className={styles.errorBox} role="alert">
            <AlertIcon className={styles.errorIcon} />
            <span>{error}</span>
          </div>
        ) : null}

        {children ? <div className={styles.body}>{children}</div> : null}

        {footer ? <div className={styles.footer}>{footer}</div> : null}
      </div>
    </div>
  );
}
