"use client";

import { AlertCircle, AudioWaveform, Clock, Sparkles } from "lucide-react";
import { useFormatter } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import { formatApiDateTime, formatApiTime } from "@/i18n/format";
import { useLocalTimeZone } from "@/lib/use-local-time-zone";
import { cn } from "@/lib/utils";
import type { AudioQuotaOut } from "@/schema/quota";

const DEFAULT_LABELS = {
  label: "Cota de áudio dinâmico",
  loading: "Carregando cota de áudio...",
  unavailable: "Cota de áudio indisponível agora",
  paused: "Áudio pausado",
  formatLeftDay: (remaining: string, limit: string) =>
    `${remaining} de ${limit} áudios hoje`,
  formatLeftWeek: (remaining: string, limit: string) =>
    `${remaining} de ${limit} áudios na semana`,
  formatResetsAtTime: (time: string) => `Renova às ${time}`,
  formatResetsAtDate: (date: string) => `Renova em ${date}`,
  formatPromoCredits: (credits: string) => `+${credits} créditos`,
  formatPromoExpires: (date: string) => `expira em ${date}`,
};

function resolveTone(
  remaining: number,
  limit: number,
  promoCredits: number,
): "normal" | "low" | "exhausted" | "paused" {
  if (limit === 0) return "paused";
  if (remaining <= 0) return promoCredits > 0 ? "low" : "exhausted";
  if (remaining <= 1 || remaining / limit <= 0.2) return "low";
  return "normal";
}

const PILL_TONES = {
  normal: "border-border bg-card text-foreground",
  low: "border-warning/40 bg-warning-soft text-warning-text",
  exhausted: "border-destructive/40 bg-danger-soft text-danger-text",
  paused: "border-border bg-secondary text-muted-foreground",
} as const;

export function AudioQuotaBadge({
  quota = null,
  timeZone,
  loading = false,
  unavailable = false,
  disabled = false,
  labels,
  className,
}: {
  quota?: AudioQuotaOut | null;
  timeZone?: string | null;
  loading?: boolean;
  unavailable?: boolean;
  disabled?: boolean;
  labels?: Partial<typeof DEFAULT_LABELS>;
  className?: string;
}) {
  const format = useFormatter();
  const localTimeZone = useLocalTimeZone(timeZone);
  const text = { ...DEFAULT_LABELS, ...labels };

  if (loading) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={text.loading}
        data-testid="audio-quota-loading"
        className={cn(
          "flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card/80 px-3.5 py-2.5",
          className,
        )}
      >
        <Skeleton className="h-5 w-36 rounded-full" />
        <Skeleton className="h-4 w-28" />
      </div>
    );
  }

  const hasValidQuota =
    quota !== null &&
    typeof quota.limit === "number" &&
    typeof quota.used === "number" &&
    typeof quota.resets_at === "string";

  if (unavailable || !hasValidQuota) {
    return (
      <div
        role="status"
        data-testid="audio-quota-unavailable"
        className={cn(
          "flex items-center gap-2 rounded-xl border border-warning/35 bg-warning-soft px-3.5 py-2.5 text-xs font-medium text-warning-text",
          disabled && "opacity-50",
          className,
        )}
      >
        <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{text.unavailable}</span>
      </div>
    );
  }

  const remaining = Math.max(0, quota.limit - quota.used);
  const tone = resolveTone(remaining, quota.limit, quota.promo_credits);

  const formattedReset =
    quota.period === "day"
      ? formatApiTime(format, quota.resets_at, localTimeZone)
      : formatApiDateTime(format, quota.resets_at, localTimeZone);
  const resetText = formattedReset
    ? quota.period === "day"
      ? text.formatResetsAtTime(formattedReset)
      : text.formatResetsAtDate(formattedReset)
    : null;

  const formattedPromoExpiry = quota.promo_expires_at
    ? formatApiDateTime(format, quota.promo_expires_at, localTimeZone)
    : null;

  const remainingLabel =
    tone === "paused"
      ? text.paused
      : quota.period === "day"
        ? text.formatLeftDay(
            format.number(remaining),
            format.number(quota.limit),
          )
        : text.formatLeftWeek(
            format.number(remaining),
            format.number(quota.limit),
          );

  return (
    <section
      aria-label={text.label}
      data-testid="audio-quota-badge"
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card/80 px-3.5 py-2.5 text-xs",
        disabled && "opacity-50",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          data-testid="audio-quota-remaining"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium tabular-nums",
            PILL_TONES[tone],
          )}
        >
          <AudioWaveform className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{remainingLabel}</span>
        </span>

        {quota.promo_credits > 0 ? (
          <span
            data-testid="audio-quota-promo"
            className="inline-flex flex-wrap items-center gap-1 rounded-full bg-accent px-2.5 py-1 font-medium text-accent-foreground tabular-nums"
          >
            <Sparkles className="size-3 shrink-0" aria-hidden="true" />
            <span>
              {text.formatPromoCredits(format.number(quota.promo_credits))}
            </span>
            {formattedPromoExpiry ? (
              <span className="opacity-85">
                · {text.formatPromoExpires(formattedPromoExpiry)}
              </span>
            ) : null}
          </span>
        ) : null}
      </div>

      {resetText && tone !== "paused" ? (
        <span
          data-testid="audio-quota-reset"
          className="inline-flex items-center gap-1 text-muted-foreground tabular-nums"
        >
          <Clock className="size-3.5 shrink-0" aria-hidden="true" />
          <time dateTime={quota.resets_at}>{resetText}</time>
        </span>
      ) : null}
    </section>
  );
}
