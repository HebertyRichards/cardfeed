"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, BookmarkPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const MAX_WORD_LENGTH = 40;

const DEFAULT_LABELS = {
  title: "Adicionar palavra",
  description:
    "A palavra entra nos novos cards de hoje sem usar os 5 cards diários do currículo.",
  inputLabel: "Palavra em inglês",
  inputPlaceholder: "Ex.: serendipity",
  submit: "Salvar palavra",
  submitting: "Salvando...",
  wordRequired: "Digite uma palavra para salvar.",
  wordTooLong: "Use no máximo 40 caracteres.",
  viewAllLink: "Ver minhas palavras",
  verifyEmailLink: "Verificar e-mail",
};

export function AddWordForm({
  submitting = false,
  error = null,
  showVerifyEmailLink = false,
  verifyEmailHref = "/account",
  viewAllHref = null,
  disabled = false,
  initialWord = "",
  onAdd,
  onClearError,
  labels,
  className,
}: {
  submitting?: boolean;
  error?: string | null;
  showVerifyEmailLink?: boolean;
  verifyEmailHref?: string;
  viewAllHref?: string | null;
  disabled?: boolean;
  initialWord?: string;
  /** Returns true when saved and input should clear; false keeps the word in the input. */
  onAdd?: (word: string) => Promise<boolean>;
  onClearError?: () => void;
  labels?: Partial<typeof DEFAULT_LABELS>;
  className?: string;
}) {
  const text = { ...DEFAULT_LABELS, ...labels };
  const [word, setWord] = useState(initialWord);
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onAdd || disabled || submitting) return;

    const trimmed = word.trim();
    if (trimmed.length === 0) {
      setLocalError(text.wordRequired);
      return;
    }
    if (trimmed.length > MAX_WORD_LENGTH) {
      setLocalError(text.wordTooLong);
      return;
    }

    setLocalError(null);
    const saved = await onAdd(trimmed);
    if (saved) {
      setWord("");
    }
  }

  const displayedError = localError ?? error;

  return (
    <section
      aria-label={text.title}
      data-testid="add-word-form"
      className={cn(
        "rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5",
        disabled && "opacity-60",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookmarkPlus
            className="size-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <h2 className="text-sm font-semibold text-card-foreground">
            {text.title}
          </h2>
        </div>

        {viewAllHref ? (
          <Link
            href={viewAllHref}
            data-testid="add-word-view-all"
            className="inline-flex min-h-12 items-center gap-1 rounded-md px-2 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>{text.viewAllLink}</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        {text.description}
      </p>

      <form
        noValidate
        onSubmit={(event) => {
          void handleSubmit(event);
        }}
        className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start"
      >
        <div className="min-w-0 flex-1">
          <label htmlFor="add-personal-word-input" className="sr-only">
            {text.inputLabel}
          </label>
          <Input
            id="add-personal-word-input"
            data-testid="add-word-input"
            type="text"
            autoComplete="off"
            maxLength={MAX_WORD_LENGTH}
            disabled={disabled || submitting}
            value={word}
            placeholder={text.inputPlaceholder}
            aria-invalid={displayedError ? true : undefined}
            onChange={(event) => {
              setWord(event.target.value);
              if (localError) setLocalError(null);
              if (error && onClearError) onClearError();
            }}
            className="h-12 text-base md:text-base"
          />
        </div>

        <Button
          type="submit"
          data-testid="add-word-submit"
          loading={submitting}
          disabled={disabled || submitting}
          className="min-h-12 w-full sm:w-auto sm:px-5"
        >
          <span>{submitting ? text.submitting : text.submit}</span>
        </Button>
      </form>

      {displayedError ? (
        <div
          role="alert"
          data-testid="add-word-error"
          className="mt-3 flex flex-col gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger-text"
        >
          <div className="flex items-start gap-2">
            <AlertCircle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span>{displayedError}</span>
          </div>
          {!localError && showVerifyEmailLink ? (
            <Link
              href={verifyEmailHref}
              data-testid="add-word-verify-email-link"
              className="inline-flex min-h-12 items-center self-start rounded-md border border-destructive/30 bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {text.verifyEmailLink}
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
