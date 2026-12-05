"use client";

import { useId, useState } from "react";
import { AlertCircle, ChevronDown, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "./skeleton";

export function TextReveal({
  text,
  exampleText,
  usageNote,
  showLabel = "Mostrar tradução",
  hideLabel = "Ocultar tradução",
  loadingLabel = "Carregando conteúdo...",
  exampleLabel = "Exemplo",
  usageNoteLabel = "Nota de uso",
  defaultRevealed = false,
  revealed,
  onToggle,
  loading = false,
  error = null,
  disabled = false,
  className,
}: {
  text: string;
  exampleText?: string;
  usageNote?: string | null;
  showLabel?: string;
  hideLabel?: string;
  loadingLabel?: string;
  exampleLabel?: string;
  usageNoteLabel?: string;
  defaultRevealed?: boolean;
  revealed?: boolean;
  onToggle?: (nextRevealed: boolean) => void;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  className?: string;
}) {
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
    <div className={cn("flex flex-col gap-2", className)}>
      <button
        type="button"
        onClick={handleToggle}
        disabled={isDisabled}
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-busy={loading || undefined}
        className="flex w-full items-center justify-between gap-3 rounded-lg border border-border bg-secondary/60 px-3.5 py-2.5 text-left text-sm font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
      >
        <span>
          {loading ? loadingLabel : isOpen ? hideLabel : showLabel}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
            isOpen && "rotate-180",
          )}
        />
      </button>

      {loading ? (
        <div className="space-y-2 rounded-lg border border-border bg-card p-3.5" aria-hidden="true">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3.5 w-1/2" />
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {isOpen && !loading && !error ? (
        <div
          id={panelId}
          className="space-y-2.5 rounded-lg border border-border bg-card px-3.5 py-3 text-sm"
        >
          <p className="font-medium text-card-foreground">{text}</p>
          {exampleText ? (
            <p className="border-t border-border pt-2 text-muted-foreground">
              <span className="mr-1.5 font-semibold text-foreground">
                {exampleLabel}:
              </span>
              {exampleText}
            </p>
          ) : null}
          {usageNote ? (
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
                  {usageNoteLabel}
                </p>
                <p>{usageNote}</p>
              </div>
            </aside>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
