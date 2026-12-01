import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "./skeleton";

export type CefrLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

const LEVEL_STYLES: Record<CefrLevel, string> = {
  A1: "bg-level-a1-bg text-level-a1-text",
  A2: "bg-level-a2-bg text-level-a2-text",
  B1: "bg-level-b1-bg text-level-b1-text",
  B2: "bg-level-b2-bg text-level-b2-text",
  C1: "bg-level-c1-bg text-level-c1-text",
  C2: "bg-level-c2-bg text-level-c2-text",
};

const SIZE_STYLES = {
  sm: "h-6 px-2 text-xs gap-1",
  md: "h-7 px-2.5 text-xs gap-1.5",
} as const;

export function LevelBadge({
  level,
  language,
  size = "md",
  loading = false,
  error = null,
  disabled = false,
  levelPrefix = "Nível",
  loadingLabel = "Carregando",
  className,
}: {
  level: CefrLevel;
  language?: string;
  size?: keyof typeof SIZE_STYLES;
  loading?: boolean;
  error?: string | null;
  disabled?: boolean;
  levelPrefix?: string;
  loadingLabel?: string;
  className?: string;
}) {
  if (loading) {
    return (
      <Skeleton
        role="status"
        aria-label={loadingLabel}
        aria-busy="true"
        className={cn(
          "inline-block rounded-full align-middle",
          size === "sm" ? "h-6 w-12" : "h-7 w-16",
          className,
        )}
      />
    );
  }

  if (error) {
    return (
      <span
        role="alert"
        className={cn(
          "inline-flex items-center rounded-full bg-danger-soft font-semibold text-danger-text",
          SIZE_STYLES[size],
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
      className={cn(
        "inline-flex items-center rounded-full font-bold tracking-wide",
        SIZE_STYLES[size],
        LEVEL_STYLES[level],
        disabled && "opacity-50 grayscale",
        className,
      )}
      aria-label={`${levelPrefix} ${level}${language ? ` (${language})` : ""}`}
    >
      <span>{level}</span>
      {language ? (
        <span className="font-mono text-[0.7rem] font-medium opacity-85">
          {language}
        </span>
      ) : null}
    </span>
  );
}
