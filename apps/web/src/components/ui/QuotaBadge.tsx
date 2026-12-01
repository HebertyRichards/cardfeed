"use client";

import { AlertCircle, AudioWaveform } from "lucide-react";
import { useFormatter } from "next-intl";
import { cn } from "@/lib/utils";
import { Skeleton } from "./skeleton";

export type QuotaTone = "normal" | "low" | "exhausted" | "paused";

const TONE_STYLES: Record<QuotaTone, string> = {
  normal: "border-border bg-card text-foreground",
  low: "border-warning/40 bg-warning-soft text-warning-text",
  exhausted: "border-destructive/40 bg-danger-soft text-danger-text",
  paused: "border-border bg-secondary text-muted-foreground",
};

const DEFAULT_LABELS = {
  label: "Cota de áudio dinâmico",
  loading: "Carregando cota",
  paused: "Conta pausada",
  exhausted: "Cota esgotada",
  promoPrefix: "créditos",
};

export function QuotaBadge({
  remaining,
  limit,
  resetLabel,
  promoCredits,
  tone = "normal",
  loading = false,
  error = null,
  disabled = false,
  labels,
  className,
}: {
  remaining: number;
  limit: number;
  resetLabel?: string;
  promoCredits?: number;
  tone?: QuotaTone;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  labels?: Partial<typeof DEFAULT_LABELS>;
  className?: string;
}) {
  const format = useFormatter();
  const text = { ...DEFAULT_LABELS, ...labels };

  if (loading) {
    return (
      <span
        role="status"
        aria-busy="true"
        aria-label={text.loading}
        className={cn(
          "inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground",
          className,
        )}
      >
        <AudioWaveform className="size-3.5 shrink-0 opacity-60" aria-hidden="true" />
        <Skeleton className="h-3.5 w-20" />
      </span>
    );
  }

  if (error) {
    return (
      <span
        role="alert"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-destructive/40 bg-danger-soft px-3 py-1.5 text-xs font-medium text-danger-text",
          className,
        )}
      >
        <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{error}</span>
      </span>
    );
  }

  return (
    <span
      aria-label={text.label}
      className={cn(
        "inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full border px-3 py-1.5 text-xs font-medium",
        TONE_STYLES[tone],
        disabled && "opacity-50",
        className,
      )}
    >
      <AudioWaveform className="size-3.5 shrink-0" aria-hidden="true" />
      {tone === "paused" ? (
        <span className="font-semibold">{text.paused}</span>
      ) : (
        <span className="font-mono font-semibold tabular-nums">
          {format.number(remaining)}/{format.number(limit)}
        </span>
      )}
      {promoCredits && promoCredits > 0 ? (
        <span className="rounded-full bg-accent px-2 py-0.5 text-[0.7rem] font-semibold text-accent-foreground">
          +{format.number(promoCredits)} {text.promoPrefix}
        </span>
      ) : null}
      {tone === "exhausted" ? (
        <span className="font-semibold">{text.exhausted}</span>
      ) : resetLabel ? (
        <span className="opacity-80">{resetLabel}</span>
      ) : null}
    </span>
  );
}
