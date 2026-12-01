"use client";

import { AlertCircle, BookmarkPlus, Clock, MessageCircle } from "lucide-react";
import { useFormatter } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import { formatApiTime } from "@/i18n/format";
import { useLocalTimeZone } from "@/lib/use-local-time-zone";
import { cn } from "@/lib/utils";
import type { UsagesOut } from "@/schema/feed";

const DEFAULT_LABELS = {
  label: "Uso de IA hoje",
  loading: "Carregando limite de IA...",
  unavailable: "Tutor de IA indisponível agora",
  formatChatLeft: (remaining: string, limit: string) =>
    `${remaining} de ${limit} mensagens`,
  formatWordsLeft: (remaining: string, limit: string) =>
    `${remaining} de ${limit} palavras`,
  formatResetsAt: (time: string) => `Renova às ${time}`,
};

function resolveTone(
  remaining: number,
  limit: number,
): "normal" | "low" | "exhausted" {
  if (limit === 0 || remaining <= 0) return "exhausted";
  if (remaining <= 1 || remaining / limit <= 0.2) return "low";
  return "normal";
}

const PILL_TONES = {
  normal: "border-border bg-card text-foreground",
  low: "border-warning/40 bg-warning-soft text-warning-text",
  exhausted: "border-destructive/40 bg-danger-soft text-danger-text",
} as const;

export function AiUsageBadge({
  usage = null,
  timeZone,
  loading = false,
  unavailable = false,
  disabled = false,
  labels,
  className,
}: {
  usage?: UsagesOut | null;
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
        data-testid="ai-usage-loading"
        className={cn(
          "flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card/80 px-3.5 py-2.5",
          className,
        )}
      >
        <Skeleton className="h-5 w-32 rounded-full" />
        <Skeleton className="h-5 w-28 rounded-full" />
        <Skeleton className="h-4 w-24" />
      </div>
    );
  }

  if (unavailable || !usage) {
    return (
      <div
        role="status"
        data-testid="ai-usage-unavailable"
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

  const chatRemaining = Math.max(0, usage.chat.limit - usage.chat.used);
  const wordsRemaining = Math.max(0, usage.words.limit - usage.words.used);
  const chatTone = resolveTone(chatRemaining, usage.chat.limit);
  const wordsTone = resolveTone(wordsRemaining, usage.words.limit);
  const formattedResetTime = formatApiTime(
    format,
    usage.chat.resets_at,
    localTimeZone,
  );

  return (
    <section
      aria-label={text.label}
      data-testid="ai-usage-badge"
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card/80 px-3.5 py-2.5 text-xs",
        disabled && "opacity-50",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          data-testid="ai-usage-chat"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium tabular-nums",
            PILL_TONES[chatTone],
          )}
        >
          <MessageCircle className="size-3.5 shrink-0" aria-hidden="true" />
          <span>
            {text.formatChatLeft(
              format.number(chatRemaining),
              format.number(usage.chat.limit),
            )}
          </span>
        </span>

        <span
          data-testid="ai-usage-words"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium tabular-nums",
            PILL_TONES[wordsTone],
          )}
        >
          <BookmarkPlus className="size-3.5 shrink-0" aria-hidden="true" />
          <span>
            {text.formatWordsLeft(
              format.number(wordsRemaining),
              format.number(usage.words.limit),
            )}
          </span>
        </span>
      </div>

      {formattedResetTime ? (
        <span
          data-testid="ai-usage-reset"
          className="inline-flex items-center gap-1 text-muted-foreground tabular-nums"
        >
          <Clock className="size-3.5 shrink-0" aria-hidden="true" />
          <time dateTime={usage.chat.resets_at}>
            {text.formatResetsAt(formattedResetTime)}
          </time>
        </span>
      ) : null}
    </section>
  );
}
